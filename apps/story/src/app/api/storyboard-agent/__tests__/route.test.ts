import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEY_FRAMES_FIXTURES, VERTICAL_FRAME, stagingOf, type ChatMessage, type Project } from '@visual-flow/story-core';
import { ModelError } from '@/lib/server/models/types';
import { UsageError } from '@/lib/server/usage/usage-meter';
import { retryNote } from '@/lib/server/agent-fields';
import { UNCHECKED_ANSWER } from '@/lib/server/agent-rounds';
import { KEY_FRAMES_REQUEST_LEAD } from '@/lib/server/key-frames-guide';
import { NOTHING_TO_DRAW } from '@/lib/server/storyboard-run';
import { newStoryboard, newVersionSchema, type StoryboardDoc, type StoryboardScene } from '@/lib/storyboard-doc';
import { GET, POST } from '../route';

const mocks = vi.hoisted(() => ({ createChat: vi.fn(), chat: vi.fn(), guideFails: false }));
const store = vi.hoisted(() => ({ readStoryboard: vi.fn(), addVersion: vi.fn() }));
const throws = vi.hoisted(() => ({ check: false, version: false }));
vi.mock('@/lib/server/storyboards', () => ({
  ...store,
  readEdition: async (...asked: unknown[]) => {
    const doc: unknown = await store.readStoryboard(...asked);
    return doc ? { doc, editionId: 'e1', editions: [] } : null;
  },
}));
vi.mock('@/lib/server/storyboard-run', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/server/storyboard-run')>();
  return {
    ...actual,
    checkStoryboardAnswer: (...args: Parameters<typeof actual.checkStoryboardAnswer>) => {
      if (throws.check) throw new Error('EPERM: C:/secret/check');
      return actual.checkStoryboardAnswer(...args);
    },
    newVersionOf: (...args: Parameters<typeof actual.newVersionOf>) => {
      if (throws.version) throw new Error('EPERM: C:/secret/version');
      return actual.newVersionOf(...args);
    },
  };
});
vi.mock('@/lib/server/key-frames-guide', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/server/key-frames-guide')>();
  return {
    ...actual,
    loadKeyFramesGuide: (...args: Parameters<typeof actual.loadKeyFramesGuide>) =>
      mocks.guideFails ? Promise.reject(new Error('ENOENT: C:/secret/path/key-frames.md')) : actual.loadKeyFramesGuide(...args),
  };
});
vi.mock('@/lib/server/models', async () => ({
  ModelError: (await import('@/lib/server/models/types')).ModelError,
  isProviderId: (await import('@/lib/server/models/types')).isProviderId,
  costOf: () => 0.01,
  resolveChoice: () => ({ provider: 'openai', model: 'test-model' }),
  createChat: mocks.createChat,
}));

type Json = Record<string, unknown>;
const usage = { calls: 1, inputTokens: 1, outputTokens: 1, cachedInputTokens: 0 };
const { parcel } = KEY_FRAMES_FIXTURES;
const TEXTS = parcel.segments.map((segment) => segment.text);
const PARCEL = JSON.stringify(parcel.answer);
/** The parcel storyboard with no hint on p2: it builds, with one fault. */
const NO_HINT = JSON.stringify({ ...parcel.answer, snapshots: (parcel.answer.snapshots as Json[]).map((shot) => (shot.id === 'p2' ? { ...shot, hint: undefined } : shot)) });
const ID = 'parcel-1a2b3c';
const SCENES: StoryboardScene[] = [
  { id: 'scene-aaaa1111', title: 'In the warehouse', shows: 'Where an order starts.', speech: `${TEXTS[0]} ${TEXTS[1]}` },
  { id: 'scene-bbbb2222', title: 'On the road', shows: 'The parcel travels.', speech: `${TEXTS[2]} ${TEXTS[3]}` },
];
const docWith = (scenes: StoryboardScene[]): StoryboardDoc => {
  const doc = newStoryboard(ID, 'Parcel', new Date('2026-12-19T10:00:00.000Z'));
  return { ...doc, scenes, settings: { ...doc.settings, style: { presetId: 'data-story' } } };
};
const INLINE = { mode: 'key-frames', segments: TEXTS, scenes: parcel.scenes };
/** The good story of the v3-agent route's test. */
const GOOD_V3 = JSON.stringify({
  title: 'Seats',
  elements: [{ id: 'note', content: { kind: 'text', text: 'Twenty seats', style: 'title', align: 'center' } }],
  snapshots: [{ id: 'p1', title: 'Seats', kind: 'key', areas: { template: 'main' }, contents: { main: { arrange: 'row', ids: ['note'] } } }],
  transitions: [],
  scenes: [{ id: 'seats', title: 'Seats', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
});

const post = (body: unknown) => POST(new NextRequest('http://localhost/api/storyboard-agent', { method: 'POST', body: JSON.stringify(body) }));
const json = async (body: unknown) => {
  const response = await post(body);
  return { status: response.status, data: (await response.json()) as Json };
};
/** What an error response says of the answers paid for before it. */
const PAID = { costUsd: 0.01, seconds: expect.any(Number) as number };
const savedOk = () => store.addVersion.mockResolvedValue({ kind: 'ok', value: { doc: { id: ID }, version: { id: 'v1' } } });

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  mocks.guideFails = false;
  throws.check = false;
  throws.version = false;
  mocks.chat.mockReset();
  mocks.createChat.mockReset().mockReturnValue({ chat: mocks.chat, usage });
  Object.values(store).forEach((fn) => fn.mockReset());
  store.readStoryboard.mockResolvedValue(docWith(SCENES));
});
afterEach(() => vi.unstubAllEnvs());

describe('GET /api/storyboard-agent', () => {
  it('names the modes and the runs', async () => {
    expect(await (await GET()).json()).toEqual({ ok: true, modes: ['key-frames', 'animated', 'update'], runs: ['model', 'prompt', 'answers'] });
  });
});

describe('POST /api/storyboard-agent, inline', () => {
  it.each([
    ['key-frames', '# Drawing a storyboard', KEY_FRAMES_REQUEST_LEAD],
    ['animated', '# Writing an animated story', 'Write the story for this script.'],
  ])('gives the prompt of %s without a model call', async (mode, system, user) => {
    const { status, data } = await json({ ...INLINE, mode, run: 'prompt' });
    expect(status).toBe(200);
    expect(data.mode).toBe(mode);
    expect(String(data.system).startsWith(system)).toBe(true);
    expect(String(data.user).startsWith(user)).toBe(true);
    expect(data.messages).toEqual([
      { role: 'system', content: data.system },
      { role: 'user', content: data.user },
    ]);
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  it('gives the turns that the model gets', async () => {
    mocks.chat.mockResolvedValueOnce(PARCEL);
    const { data } = await json({ ...INLINE, run: 'prompt' });
    await json(INLINE);
    expect(mocks.chat.mock.calls[0]?.[0]).toEqual(data.messages);
  });

  it('asks again after a faulty storyboard, in the same chat, and saves nothing', async () => {
    mocks.chat.mockResolvedValueOnce(NO_HINT).mockResolvedValueOnce(PARCEL);
    const { status, data } = await json(INLINE);
    expect(status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.attempts).toHaveLength(2);
    const turns = mocks.chat.mock.calls[1]?.[0] as ChatMessage[];
    expect(turns.at(-1)?.content).toBe(retryNote((data.attempts as Array<{ faults: string[] }>)[0]?.faults ?? []));
    expect(turns.at(-1)?.content).toContain('Key frame "p2" has no "hint"');
    expect((data.sheet as { rows: unknown[] }).rows).toHaveLength(4);
    expect(data.saved).toBeNull();
    expect(store.readStoryboard).not.toHaveBeenCalled();
    expect(store.addVersion).not.toHaveBeenCalled();
  });

  it('asks again after an element the layout can not measure, instead of failing the run', async () => {
    const figure = { id: 'wait', content: { kind: 'figure', value: 4, suffix: ' h' } };
    const unread = JSON.stringify({ ...parcel.answer, elements: [...(parcel.answer.elements as Json[]), figure] });
    mocks.chat.mockResolvedValueOnce(unread).mockResolvedValueOnce(PARCEL);
    const { status, data } = await json(INLINE);
    expect(status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.attempts).toHaveLength(2);
    expect((mocks.chat.mock.calls[1]?.[0] as ChatMessage[]).at(-1)?.content).toContain('Element "wait": a figure needs a "label"');
  });

  it('draws an animated draft in the theme and font given', async () => {
    mocks.chat.mockResolvedValueOnce(GOOD_V3);
    const { data } = await json({ mode: 'animated', segments: ['The room has twenty seats.'], guide: { theme: 'daylight' }, font: 'lora' });
    const theme = (data.project as { theme: { background: string; font: string } }).theme;
    expect(theme.background).toBe('#f8fafc');
    expect(theme.font).toBe('lora');
    expect(data.sheet).toBeNull();
  });
});

describe('POST /api/storyboard-agent, inline with a layout (RS P4.6)', () => {
  const BELOW = { kind: 'stacked', speaker: 'bottom' };
  const CONTENT = { kind: 'content' };
  const [first, second] = parcel.scenes.map(({ first: from, last }) => ({ first: from, last })) as [{ first: number; last: number }, { first: number; last: number }];
  const layout = { shape: '9:16', scenes: [{ ...first, staging: BELOW }, { ...second, staging: CONTENT }] };

  it.each(['key-frames', 'animated'])('ends the request of %s with the layouts and writes the guide for them', async (mode) => {
    const plain = await json({ ...INLINE, mode, run: 'prompt' });
    const { status, data } = await json({ ...INLINE, mode, run: 'prompt', layout });
    expect(status).toBe(200);
    expect(String(data.user).startsWith(`${String(plain.data.user)}\n\n## Layouts\n\nThe output of this story is 9:16, 1080 × 1920.`)).toBe(true);
    for (const heading of ['### Above or below a speaker', '### A whole tall picture', '### When the layout changes']) expect(String(data.system)).toContain(heading);
  });

  it('gives a plain layout the request of a run without one', async () => {
    const plain = await json({ ...INLINE, run: 'prompt' });
    expect(await json({ ...INLINE, run: 'prompt', layout: { shape: '16:9', scenes: [] } })).toEqual(plain);
    expect(await json({ ...INLINE, run: 'prompt', layout: { shape: '16:9', scenes: [{ first: 1, last: TEXTS.length, staging: CONTENT }] } })).toEqual(plain);
  });

  it('takes a scene in two ranges of the same layout', async () => {
    const scenes = [{ first: 1, last: 1, staging: BELOW }, { first: 2, last: first.last, staging: BELOW }, { ...second, staging: CONTENT }];
    expect(await json({ ...INLINE, run: 'prompt', layout: { shape: '9:16', scenes } })).toEqual(await json({ ...INLINE, run: 'prompt', layout }));
  });

  it('builds the 9:16 story of an answer with its layouts', async () => {
    const { data } = await json({ ...INLINE, run: 'answers', answers: [PARCEL], source: 'x', layout });
    const project = data.project as Project;
    expect(project.frame).toEqual(VERTICAL_FRAME);
    expect(project.story.snapshots.map((snapshot) => stagingOf(snapshot).kind)).toEqual(['stacked', 'stacked', 'content', 'content']);
  });

  it.each([
    ['a layout that ends early', { ...INLINE, layout: { shape: '9:16', scenes: [{ ...first, staging: BELOW }] } }, 'The layouts must take the segments in order, from the first to the last.'],
    ['a speaker everywhere', { ...INLINE, layout: { shape: '9:16', scenes: [{ first: 1, last: TEXTS.length, staging: { kind: 'speaker' } }] } }, NOTHING_TO_DRAW],
    ['a scene with two layouts', { ...INLINE, layout: { shape: '9:16', scenes: [{ first: 1, last: 1, staging: BELOW }, { first: 2, last: TEXTS.length, staging: CONTENT }] } }, 'A scene has one layout: give all its segments the same one.'],
    ['a layout of the other shape', { ...INLINE, layout: { shape: '16:9', scenes: [{ first: 1, last: TEXTS.length, staging: BELOW }] } }, 'Wrong "layout": The layout "stacked" does not fit a story in 16:9.'],
    ['a layout beside a storyboard', { mode: 'key-frames', storyboardId: ID, layout }, 'With a storyboardId, the settings and scenes come from the storyboard: send no scenes, style, guide, font or layout.'],
  ])('refuses %s before any model call', async (_name, request, error) => {
    expect(await json(request)).toEqual({ status: 400, data: { error } });
    expect(mocks.createChat).not.toHaveBeenCalled();
  });
});

describe('POST /api/storyboard-agent, with a storyboard', () => {
  it('reads its settings and keeps the run as a version', async () => {
    savedOk();
    mocks.chat.mockResolvedValueOnce(PARCEL);
    const { status, data } = await json({ mode: 'key-frames', storyboardId: ID });
    expect(status).toBe(200);
    const system = (mocks.chat.mock.calls[0]?.[0] as ChatMessage[])[0]?.content;
    expect(system).toContain('## Style: a data story');
    expect(store.addVersion).toHaveBeenCalledTimes(1);
    const [id, version] = store.addVersion.mock.calls[0] as [string, Json & { input: Json; prompt: Json }];
    expect(id).toBe(ID);
    expect(version).toMatchObject({ mode: 'storyboard', answer: PARCEL, input: { format: 'key-frames', made: 'model' } });
    expect(version.project).not.toBeNull();
    expect(data).toMatchObject({ projectAnswer: PARCEL, answer: PARCEL });
    expect(version.prompt.system).toBe(system);
    expect(data.saved).toEqual({ doc: { id: ID }, version: { id: 'v1' } });
  });

  it.each([
    ['full', 409, 'This storyboard has the most versions it can keep.'],
    ['missing', 404, 'No such storyboard.'],
  ])('answers the store saying %s', async (kind, status, error) => {
    store.addVersion.mockResolvedValue({ kind });
    mocks.chat.mockResolvedValueOnce(PARCEL);
    expect(await json({ mode: 'key-frames', storyboardId: ID })).toEqual({ status, data: { error, ...PAID } });
  });

  it('answers 500 with a fixed sentence when the store throws', async () => {
    store.addVersion.mockRejectedValue(new Error('EPERM: C:/secret'));
    mocks.chat.mockResolvedValueOnce(PARCEL);
    expect(await json({ mode: 'key-frames', storyboardId: ID })).toEqual({ status: 500, data: { error: 'The storyboard version could not be saved.', ...PAID } });
  });

  it('answers 500 with a fixed sentence when the version cannot be made', async () => {
    savedOk();
    throws.version = true;
    mocks.chat.mockResolvedValueOnce(PARCEL);
    expect(await json({ mode: 'key-frames', storyboardId: ID })).toEqual({ status: 500, data: { error: 'The storyboard version could not be saved.', ...PAID } });
    expect(store.addVersion).not.toHaveBeenCalled();
  });

  it('saves nothing for a prompt, a run that built nothing, or answers not done', async () => {
    savedOk();
    expect((await json({ mode: 'key-frames', storyboardId: ID, run: 'prompt' })).status).toBe(200);
    mocks.chat.mockResolvedValue('not json');
    const nothing = await json({ mode: 'key-frames', storyboardId: ID });
    expect(nothing.data.saved).toBeNull();
    expect(nothing.data.project).toBeNull();
    const paused = await json({ mode: 'key-frames', storyboardId: ID, run: 'answers', answers: [NO_HINT], source: 'claude-opus-5-5' });
    expect(paused.data.done).toBe(false);
    expect(paused.data.next).toBe(retryNote((paused.data.attempts as Array<{ faults: string[] }>)[0]?.faults ?? []));
    expect(paused.data.saved).toBeNull();
    expect(store.addVersion).not.toHaveBeenCalled();
  });

  it('saves answers of an agent when done', async () => {
    savedOk();
    const { data } = await json({ mode: 'key-frames', storyboardId: ID, run: 'answers', answers: [NO_HINT, PARCEL], source: 'claude-opus-5-5' });
    expect(data.done).toBe(true);
    expect(data.provider).toBe('agent');
    expect((store.addVersion.mock.calls[0]?.[1] as { input: Json }).input.made).toBe('agent');
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  describe('in 9:16 with a speaker', () => {
    const tall = (): StoryboardDoc => {
      const doc = docWith(SCENES);
      return { ...doc, settings: { ...doc.settings, format: { shape: '9:16', staging: { kind: 'stacked', speaker: 'bottom' } } } };
    };

    it('says the layouts to the model', async () => {
      store.readStoryboard.mockResolvedValue(tall());
      const { data } = await json({ mode: 'key-frames', storyboardId: ID, run: 'prompt' });
      expect(data.user).toContain('## Layouts\n\nThe output of this story is 9:16, 1080 × 1920.');
      expect(data.user).toContain('- Scene 2, segments 3 to 4: the speaker is below.');
    });

    it('keeps the answers of an agent as a version with its layouts', async () => {
      savedOk();
      store.readStoryboard.mockResolvedValue(tall());
      const { status, data } = await json({ mode: 'key-frames', storyboardId: ID, run: 'answers', answers: [PARCEL], source: 'claude-opus-5-6' });
      expect(status).toBe(200);
      expect(data.attempts).toMatchObject([{ faults: [] }]);
      const version = store.addVersion.mock.calls[0]?.[1] as { answer: string; input: Json; project: { frame: Json } };
      expect(version.answer).toBe(PARCEL);
      expect(version.project.frame).toMatchObject({ designWidth: 1080, designHeight: 1920 });
      const staging = { kind: 'stacked', speaker: 'bottom' };
      expect(version.input.layout).toEqual({ shape: '9:16', scenes: [{ first: 1, last: 2, staging }, { first: 3, last: 4, staging }] });
    });
  });

  it('keeps a storyboard whose scenes show nothing, its record without scene notes', async () => {
    store.readStoryboard.mockResolvedValue(docWith(SCENES.map((scene) => ({ ...scene, shows: '' }))));
    store.addVersion.mockImplementation(async (_id: string, version: unknown) => {
      newVersionSchema.parse(version);
      return { kind: 'ok', value: { doc: { id: ID }, version: { id: 'v1' } } };
    });
    const { status, data } = await json({ mode: 'key-frames', storyboardId: ID, run: 'answers', answers: [PARCEL], source: 'claude-opus-5-5' });
    expect(status).toBeLessThan(300);
    expect((data.saved as { version: Json }).version.id).toBe('v1');
    const notes = ((store.addVersion.mock.calls[0]?.[1] as { input: Json }).input.guide as { notes: Json[] }).notes;
    expect(notes.filter((note) => note.scope === 'scene')).toEqual([]);
  });

  it('answers 404 for an unknown storyboard and 500 when it cannot be read, before any model call', async () => {
    store.readStoryboard.mockResolvedValueOnce(null);
    expect(await json({ mode: 'key-frames', storyboardId: 'nobody-123abc' })).toEqual({ status: 404, data: { error: 'No such storyboard.' } });
    store.readStoryboard.mockRejectedValueOnce(new Error('bad'));
    expect(await json({ mode: 'key-frames', storyboardId: ID })).toEqual({ status: 500, data: { error: 'The storyboard could not be read.' } });
    expect(mocks.createChat).not.toHaveBeenCalled();
  });
});

describe('POST /api/storyboard-agent, errors', () => {
  const error = async (body: unknown) => (await json(body)).data.error;

  it('refuses bad bodies with 400', async () => {
    expect(await json({ segments: TEXTS })).toEqual({ status: 400, data: { error: 'Send a mode, and a storyboardId or 1 to 80 segments.' } });
    expect(await error({ mode: 'key-frames', storyboardId: ID, segments: TEXTS })).toBe('Send a storyboardId or segments, one of the two.');
    expect(await error({ mode: 'key-frames' })).toBe('Send a storyboardId or segments, one of the two.');
    expect(await error({ mode: 'key-frames', storyboardId: ID, guide: { pace: 'calm' } })).toMatch(/^With a storyboardId, the settings and scenes come from the storyboard/);
    expect(await error({ ...INLINE, run: 'answers', answers: [PARCEL] })).toBe('Run "answers" takes "answers" and "source"; the other runs take neither.');
    expect(await error({ ...INLINE, scenes: [{ title: 'Late', description: '', first: 2, last: 4 }] })).toBe('The scenes must take the segments in order, from the first to the last.');
    store.readStoryboard.mockResolvedValueOnce(docWith([]));
    expect(await json({ mode: 'key-frames', storyboardId: ID })).toEqual({ status: 400, data: { error: 'The storyboard has no words yet.' } });
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  it('counts a check that throws as a faulty answer, asks again and reports the cost, without the reason', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    throws.check = true;
    mocks.chat.mockResolvedValue(PARCEL);
    const { status, data } = await json(INLINE);
    expect(status).toBe(200);
    expect(data).toMatchObject({ ok: false, done: true, project: null, saved: null, costUsd: 0.01 });
    expect((data.attempts as Json[]).map(({ faults }) => faults)).toEqual([[UNCHECKED_ANSWER], [UNCHECKED_ANSWER], [UNCHECKED_ANSWER]]);
    expect(JSON.stringify(data)).not.toContain('secret');
    log.mockRestore();
  });

  it('counts a check of an agent answer that throws as a faulty answer', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    throws.check = true;
    const { status, data } = await json({ ...INLINE, run: 'answers', answers: [PARCEL], source: 'claude-opus-5-5' });
    expect([status, data.done, data.next]).toEqual([200, false, retryNote([UNCHECKED_ANSWER])]);
    expect(mocks.createChat).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it('answers 500 without details when the guide fails to load', async () => {
    mocks.guideFails = true;
    expect(await json(INLINE)).toEqual({ status: 500, data: { error: 'The guide could not be loaded.' } });
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  it('answers a model error with its status and kind', async () => {
    mocks.chat.mockRejectedValueOnce(new ModelError('rate-limit', 'The model is busy.'));
    expect(await json(INLINE)).toEqual({ status: 429, data: { error: 'The model is busy.', kind: 'rate-limit', ...PAID } });
  });

  it('answers with the cost of the first answer when the credits do not allow a second one', async () => {
    mocks.chat.mockResolvedValueOnce(NO_HINT).mockRejectedValueOnce(new UsageError('limit', 'You have 5 left.'));
    expect(await json(INLINE)).toEqual({ status: 402, data: { error: 'You have 5 left.', kind: 'limit', ...PAID } });
  });

  it('needs an account in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await post({ ...INLINE, run: 'prompt' })).status).toBe(401);
    expect((await GET()).status).toBe(401);
  });
});
