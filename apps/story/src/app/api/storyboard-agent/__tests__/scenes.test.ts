import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assembleKeyFrames, DRAFT_SCENES, KEY_FRAMES_FIXTURES, KEY_FRAMES_SCENES_FIXTURE, sceneRunRetryNote, type ChatMessage, type Project } from '@visual-flow/story-core';
import { ANSWER_SCHEMAS } from '@/lib/server/storyboard-run';
import { MAX_NOTES, MAX_VERSIONS, newStoryboard, newVersionSchema, type StoryboardDoc, type StoryboardNote, type StoryboardScene, type StoryboardVersion } from '@/lib/storyboard-doc';
import { checkV3Value } from '@/lib/server/v3-story';
import { FREE_METER } from '@/lib/server/usage/usage-meter';
import { POST } from '../route';

const mocks = vi.hoisted(() => ({ createChat: vi.fn(), chat: vi.fn() }));
const store = vi.hoisted(() => ({ readStoryboard: vi.fn(), addVersion: vi.fn(), readVersion: vi.fn() }));
vi.mock('@/lib/server/storyboards', () => ({
  ...store,
  readEdition: async (...asked: unknown[]) => {
    const doc: unknown = await store.readStoryboard(...asked);
    return doc ? { doc, editionId: 'e1', editions: [] } : null;
  },
}));
vi.mock('@/lib/server/models', async () => ({
  ModelError: (await import('@/lib/server/models/types')).ModelError,
  isProviderId: (await import('@/lib/server/models/types')).isProviderId,
  costOf: () => 0.01,
  resolveChoice: () => ({ provider: 'openai', model: 'test-model' }),
  createChat: mocks.createChat,
}));

type Json = Record<string, unknown>;
type Carry = (doc: StoryboardDoc, versionId: string) => Pick<StoryboardDoc, 'notes' | 'approvals'>;
const NOW = new Date('2026-12-22T10:00:00.000Z');
const ID = 'parcel-1a2b3c';
const { parcel } = KEY_FRAMES_FIXTURES;
const TEXTS = parcel.segments.map(({ text }) => text);
const PARCEL = JSON.stringify(parcel.answer);
const { changes, answer: MERGED, segments: NEW } = KEY_FRAMES_SCENES_FIXTURE;
const CHANGES = JSON.stringify(changes);
/** Changes that turn the parcel green, which kept key frames show. */
const GREEN = JSON.stringify({ ...changes, elements: [...(changes.elements as Json[]), { ...(parcel.answer.elements as Json[]).find(({ id }) => id === 'parcel'), tone: 'positive' }] });
const SCENES: StoryboardScene[] = [
  { id: 'scene-a', title: 'In the warehouse', shows: '', speech: `${TEXTS[0]} ${TEXTS[1]}` },
  { id: 'scene-h', title: 'At the sorting hall', shows: '', speech: `${NEW[2]?.text} ${NEW[3]?.text}` },
  { id: 'scene-b', title: 'On the road', shows: '', speech: `${TEXTS[2]} ${TEXTS[3]}` },
];
const versionOf = (over: Partial<StoryboardVersion> = {}): StoryboardVersion => ({
  id: 'v1',
  createdAt: NOW.toISOString(),
  mode: 'storyboard',
  input: { schema: 1, made: 'model', format: 'key-frames', script: { segments: TEXTS } },
  answerFile: 'v1.answer.json',
  projectFile: null,
  promptFile: null,
  costUsd: null,
  seconds: 1,
  scenes: [
    { sceneId: 'scene-a', title: 'In the warehouse', shows: '', first: 1, last: 2, answerSceneId: 'warehouse' },
    { sceneId: 'scene-b', title: 'On the road', shows: '', first: 3, last: 4, answerSceneId: 'delivery' },
  ],
  ...over,
});
const note = (id: string, versionId = 'v1'): StoryboardNote => ({ id, scope: 'frame', target: 'p3', versionId, text: 'Larger', at: NOW.toISOString() });
const docOf = (over: Partial<StoryboardDoc> = {}): StoryboardDoc => ({
  ...newStoryboard(ID, 'Parcel', NOW),
  scenes: SCENES,
  versions: [versionOf()],
  currentVersionId: 'v1',
  notes: [note('n-1')],
  approvals: [{ versionId: 'v1', frameId: 'p1', at: NOW.toISOString() }],
  ...over,
});

const BODY = { mode: 'key-frames', storyboardId: ID, sceneIds: ['scene-h'], basedOn: 'v1' };
const post = (body: unknown) => POST(new NextRequest('http://localhost/api/storyboard-agent', { method: 'POST', body: JSON.stringify(body) }));
const json = async (body: unknown) => {
  const response = await post(body);
  return { status: response.status, data: (await response.json()) as Json };
};

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  mocks.chat.mockReset();
  mocks.createChat.mockReset().mockReturnValue({ chat: mocks.chat, usage: { calls: 1, inputTokens: 1, outputTokens: 1, cachedInputTokens: 0 } });
  Object.values(store).forEach((fn) => fn.mockReset());
  store.readStoryboard.mockResolvedValue(docOf());
  store.readVersion.mockResolvedValue({ version: versionOf(), answer: PARCEL, project: null, prompt: null });
  store.addVersion.mockImplementation(async (_id: string, version: unknown) => {
    newVersionSchema.parse(version);
    return { kind: 'ok', value: { doc: { id: ID }, version: { id: 'v2' } } };
  });
});
afterEach(() => vi.unstubAllEnvs());

describe('the shape of a run of scenes', () => {
  const SHAPE = /^"sceneIds" goes with a create/;
  it.each<[string, Json, RegExp]>([
    ['mode animated without a version', { ...BODY, mode: 'animated', basedOn: null }, SHAPE],
    ['no basedOn', { ...BODY, basedOn: undefined }, SHAPE],
    ['segments in place of a storyboard', { ...BODY, storyboardId: undefined, segments: TEXTS }, SHAPE],
    ['basedOn null without sceneIds', { ...BODY, sceneIds: undefined, basedOn: null }, /Only an update takes "basedOn"/],
    ['a version without sceneIds', { ...BODY, sceneIds: undefined }, /Only an update takes "basedOn"/],
    ['an update of null', { mode: 'update', storyboardId: ID, basedOn: null }, /the version to update/],
    ['an update with sceneIds', { ...BODY, mode: 'update' }, SHAPE],
    ['no scene', { ...BODY, sceneIds: [] }, /Send a mode/],
    ['a scene twice', { ...BODY, sceneIds: ['scene-h', 'scene-h'] }, /Send a mode/],
    ['an id that is none', { ...BODY, sceneIds: ['../x'] }, /Send a mode/],
    ['41 scenes', { ...BODY, sceneIds: Array.from({ length: 41 }, (_, index) => `scene-${index}`) }, /Send a mode/],
  ])('refuses %s', async (_, body, error) => {
    const { status, data } = await json(body);
    expect(status).toBe(400);
    expect(data.error).toMatch(error);
    expect(store.readStoryboard).not.toHaveBeenCalled();
  });
});

describe('a run of scenes on an animated draft', () => {
  const { base, changes: moved } = DRAFT_SCENES;
  const version = versionOf({ mode: 'animated', input: { ...versionOf().input, format: 'v3' }, projectFile: 'v1.project.json' });
  const project = checkV3Value(base.answer, base.segments, 'v3-story', { requirePanelTypes: false }).project;
  const ANIMATED = { ...BODY, mode: 'animated' };
  beforeEach(() => {
    store.readStoryboard.mockResolvedValue(docOf({ versions: [version], notes: [{ ...note('n-1'), target: 'p4' }] }));
    store.readVersion.mockResolvedValue({ version, answer: JSON.stringify(base.answer), project, prompt: null });
  });

  it('asks for moves too, and keeps an animated draft with the marks of the kept scenes', async () => {
    mocks.chat.mockResolvedValueOnce(JSON.stringify(moved));
    const { status, data } = await json(ANIMATED);
    expect(status).toBe(200);
    expect(data).toMatchObject({ ok: true, done: true, mode: 'animated', basedOn: 'v1' });
    expect(mocks.createChat).toHaveBeenCalledWith(expect.anything(), ANSWER_SCHEMAS['draft-scenes'], FREE_METER);
    expect(store.addVersion.mock.calls[0]?.[1]).toMatchObject({ mode: 'scenes', basedOn: 'v1', input: { format: 'v3' }, kept: { scenes: ['warehouse', 'delivery'] } });
    const carry = store.addVersion.mock.calls[0]?.[3] as Carry;
    const { notes, approvals } = carry(docOf({ notes: [{ ...note('n-1'), target: 'p4' }] }), 'v2');
    expect(notes).toMatchObject([{ versionId: 'v2', target: 'p4' }]);
    expect(approvals).toMatchObject([{ versionId: 'v2', frameId: 'p1' }]);
  });

  it('sends the faults back in the words of a draft', async () => {
    const elements = [...(moved.elements as Json[]), { ...(base.answer.elements as Json[]).find(({ id }) => id === 'parcel'), tone: 'positive' }];
    mocks.chat.mockResolvedValueOnce(JSON.stringify({ ...moved, elements })).mockResolvedValueOnce(JSON.stringify(moved));
    const { data } = await json(ANIMATED);
    expect(data).toMatchObject({ ok: true, projectAttempt: 2 });
    const [{ faults }] = data.attempts as [{ faults: string[] }];
    expect((mocks.chat.mock.calls[1]?.[0] as ChatMessage[]).at(-1)?.content).toBe(sceneRunRetryNote(faults, true));
  });

  it('refuses the other mode, on a storyboard too, and pays nothing', async () => {
    expect(await json(BODY)).toMatchObject({ status: 400, data: { error: expect.stringMatching(/another kind/) } });
    store.readStoryboard.mockResolvedValue(docOf());
    store.readVersion.mockResolvedValue({ version: versionOf(), answer: PARCEL, project: null, prompt: null });
    expect(await json(ANIMATED)).toMatchObject({ status: 400, data: { error: expect.stringMatching(/another kind/) } });
    expect(mocks.chat).not.toHaveBeenCalled();
  });
});

describe('a run of scenes', () => {
  it('keeps the layouts of kept scenes and gives a made one that of the script', async () => {
    const below = { kind: 'stacked', speaker: 'bottom' } as const;
    const content = { kind: 'content' } as const;
    const doc = docOf();
    const layout = { shape: '9:16' as const, scenes: [{ first: 1, last: 2, staging: below }, { first: 3, last: 4, staging: content }] };
    const version = versionOf({ input: { ...versionOf().input, layout } });
    store.readStoryboard.mockResolvedValue({ ...doc, versions: [version], settings: { ...doc.settings, format: { shape: '9:16', staging: below } } });
    store.readVersion.mockResolvedValue({ version, answer: PARCEL, project: null, prompt: null });
    // Three things side by side are too low for half of a tall picture.
    const tall = JSON.stringify({ ...changes, snapshots: (changes.snapshots as Json[]).map((frame) => (frame.id === 'h2' ? { ...frame, contents: { main: { arrange: 'column', ids: ['sorting-hall', 'parcel', 'van'] } } } : frame)) });
    const { status, data } = await json({ ...BODY, run: 'answers', answers: [tall], source: 'claude-opus-5-6' });
    expect(status).toBe(200);
    expect(data.attempts).toMatchObject([{ faults: [] }]);
    const [, saved] = store.addVersion.mock.calls[0] as [string, { input: Json; project: Project }];
    expect(saved.input.layout).toEqual({ shape: '9:16', scenes: [{ first: 1, last: 2, staging: below }, { first: 3, last: 4, staging: below }, { first: 5, last: 6, staging: content }] });
    expect(saved.project.frame.designHeight).toBe(1920);
  });

  it('asks with the kept scenes as the own turn of the model, and keeps the whole storyboard', async () => {
    mocks.chat.mockResolvedValueOnce(CHANGES);
    const { status, data } = await json(BODY);
    expect(status).toBe(200);
    expect(data).toMatchObject({ ok: true, done: true, mode: 'key-frames', basedOn: 'v1', answer: CHANGES, saved: { doc: { id: ID }, version: { id: 'v2' } } });
    expect(JSON.parse(String(data.projectAnswer))).toEqual(MERGED);
    expect(mocks.createChat).toHaveBeenCalledWith(expect.anything(), ANSWER_SCHEMAS.scenes, FREE_METER);
    const messages = mocks.chat.mock.calls[0]?.[0] as ChatMessage[];
    expect(messages.map(({ role }) => role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(messages[3]?.content).toContain('Scene 2 "At the sorting hall"');
    const [id, version] = store.addVersion.mock.calls[0] as [string, Json];
    expect(id).toBe(ID);
    expect(version).toMatchObject({ mode: 'scenes', basedOn: 'v1', answer: data.projectAnswer, kept: { scenes: ['warehouse', 'delivery'] } });
  });

  it('gives the version the marks of the base as they are when it is kept', async () => {
    mocks.chat.mockResolvedValueOnce(CHANGES);
    await json(BODY);
    const carry = store.addVersion.mock.calls[0]?.[3] as Carry;
    const { notes, approvals } = carry(docOf({ notes: [note('n-1'), note('n-late'), note('n-other', 'v0')] }), 'v2');
    expect(notes.map(({ target, versionId }) => [target, versionId])).toEqual([['p3', 'v2'], ['p3', 'v2']]);
    expect(notes.some(({ id }) => ['n-1', 'n-late'].includes(id))).toBe(false);
    expect(approvals).toMatchObject([{ versionId: 'v2', frameId: 'p1' }]);
  });

  it('copies no approval of a kept key frame that an older engine drew otherwise', async () => {
    const now = assembleKeyFrames(parcel.answer, parcel.segments, 'key-frames').project as Project;
    const snapshots = now.story.snapshots.map((still) => (still.id === 'p1' ? { ...still, camera: { x: 0, y: 0, width: 960, height: 540 } } : still));
    store.readVersion.mockResolvedValue({ version: versionOf(), answer: PARCEL, project: { ...now, story: { ...now.story, snapshots } }, prompt: null });
    mocks.chat.mockResolvedValueOnce(CHANGES);
    await json(BODY);
    const carry = store.addVersion.mock.calls[0]?.[3] as Carry;
    const approvals = ['p1', 'p2'].map((frameId) => ({ versionId: 'v1', frameId, at: NOW.toISOString() }));
    const added = carry(docOf({ approvals, notes: [{ ...note('n-1'), target: 'p1' }] }), 'v2');
    expect(added.approvals.map(({ frameId }) => frameId)).toEqual(['p2']);
    expect(added.notes.map(({ target }) => target)).toEqual(['p1']);
  });

  it('checks a second answer against the base, not against the faulty one', async () => {
    mocks.chat.mockResolvedValueOnce(GREEN).mockResolvedValueOnce(CHANGES);
    const { data } = await json(BODY);
    expect(data).toMatchObject({ ok: true, projectAttempt: 2 });
    expect(JSON.parse(String(data.projectAnswer))).toEqual(MERGED);
    const [{ faults }] = data.attempts as [{ faults: string[] }];
    expect(faults.join()).toContain('is fixed');
    expect((mocks.chat.mock.calls[1]?.[0] as ChatMessage[]).at(-1)?.content).toBe(sceneRunRetryNote(faults));
  });

  it('keeps nothing after three answers that change a kept key frame', async () => {
    mocks.chat.mockResolvedValue(GREEN);
    const { status, data } = await json(BODY);
    expect(status).toBe(200);
    expect(data).toMatchObject({ ok: false, done: true, saved: null, project: null, projectAnswer: '' });
    expect(mocks.chat).toHaveBeenCalledTimes(3);
    expect(store.addVersion).not.toHaveBeenCalled();
  });

  it('answers in lines when streamed', async () => {
    mocks.chat.mockResolvedValueOnce(CHANGES);
    const response = await post({ ...BODY, stream: true });
    const lines = (await response.text()).trim().split('\n').map((line) => JSON.parse(line) as Json);
    expect(lines.length).toBeGreaterThan(1);
    expect(JSON.stringify(lines.at(-1))).toContain('"basedOn":"v1"');
    expect(store.addVersion).toHaveBeenCalledTimes(1);
  });

  it('shows the prompt, with the request beside it', async () => {
    const { data } = await json({ ...BODY, run: 'prompt' });
    expect(Object.keys(data).sort()).toEqual(['guideVersion', 'messages', 'mode', 'ok', 'request', 'system', 'user']);
    expect(data.request).toContain('Make key frames for these, and for no others:');
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  it('gives the four turns that the model gets', async () => {
    mocks.chat.mockResolvedValueOnce(CHANGES);
    const { data } = await json({ ...BODY, run: 'prompt' });
    await json(BODY);
    expect(data.messages).toHaveLength(4);
    expect(mocks.chat.mock.calls[0]?.[0]).toEqual(data.messages);
  });

  it('checks the answers of an agent and keeps the version', async () => {
    const { data } = await json({ ...BODY, run: 'answers', answers: [CHANGES], source: 'claude-opus-5-5' });
    expect(data).toMatchObject({ ok: true, saved: { version: { id: 'v2' } } });
    expect(mocks.createChat).not.toHaveBeenCalled();
  });
});

describe('a run of scenes that keeps nothing', () => {
  it('is a storyboard of the ticked scenes, without marks', async () => {
    store.readStoryboard.mockResolvedValue(docOf({ versions: [], currentVersionId: null, notes: [], approvals: [], scenes: [SCENES[0], { ...SCENES[2], id: 'scene-c' }, SCENES[1]] as StoryboardScene[] }));
    mocks.chat.mockResolvedValueOnce(PARCEL);
    const { data } = await json({ ...BODY, sceneIds: ['scene-a', 'scene-c'], basedOn: null });
    expect(data.ok).toBe(true);
    expect('basedOn' in data).toBe(false);
    expect(mocks.createChat).toHaveBeenCalledWith(expect.anything(), ANSWER_SCHEMAS['key-frames'], FREE_METER);
    expect(store.readVersion).not.toHaveBeenCalled();
    expect(store.addVersion.mock.calls[0]?.[3]).toBeUndefined();
    expect(store.addVersion.mock.calls[0]?.[1]).toMatchObject({ mode: 'storyboard', scenes: [{ sceneId: 'scene-a' }, { sceneId: 'scene-c' }] });
  });
});

describe('what is refused before the model is asked', () => {
  const full = Array.from({ length: MAX_VERSIONS }, (_, index) => versionOf({ id: `v${index + 1}` }));
  it.each<[string, Partial<StoryboardDoc>, Json, number, RegExp]>([
    ['200 versions', { versions: full }, BODY, 409, /^This storyboard has 200 versions/],
    ['notes that do not fit', { notes: Array.from({ length: MAX_NOTES }, (_, index) => note(`n-${index}`)) }, BODY, 409, /too many notes to copy/],
    ['a scene that is gone', {}, { ...BODY, sceneIds: ['scene-x'] }, 400, /not in the script any more/],
    ['no base although there is one', {}, { ...BODY, basedOn: null }, 400, /has key frames by now/],
  ])('%s', async (_, over, body, status, error) => {
    store.readStoryboard.mockResolvedValue(docOf(over));
    const answer = await json(body);
    expect(answer.status).toBe(status);
    expect(answer.data.error).toMatch(error);
    expect(mocks.createChat).not.toHaveBeenCalled();
    expect(store.addVersion).not.toHaveBeenCalled();
  });

  it('a version that is not there, and one that cannot be read, without details', async () => {
    store.readVersion.mockResolvedValueOnce(null);
    expect(await json(BODY)).toEqual({ status: 404, data: { error: 'No such version.' } });
    store.readVersion.mockRejectedValueOnce(new Error('EPERM: C:/secret'));
    expect(await json(BODY)).toEqual({ status: 500, data: { error: 'The storyboard could not be read.' } });
    expect(mocks.createChat).not.toHaveBeenCalled();
  });
});
