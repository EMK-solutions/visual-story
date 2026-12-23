import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VERTICAL_FRAME, stagingOf, type ChatMessage, type Project } from '@visual-flow/story-core';
import { NOTHING_TO_DRAW } from '@/lib/server/storyboard-run';
import { GET, POST } from '../route';

const mocks = vi.hoisted(() => ({ createChat: vi.fn(), chat: vi.fn(), guideFails: false }));
vi.mock('@/lib/server/v3-guide', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/server/v3-guide')>();
  return {
    ...actual,
    loadV3Guide: (...args: Parameters<typeof actual.loadV3Guide>) =>
      mocks.guideFails ? Promise.reject(new Error('ENOENT: C:/secret/path/core.md')) : actual.loadV3Guide(...args),
  };
});
vi.mock('@/lib/server/models', async () => ({
  ModelError: (await import('@/lib/server/models/types')).ModelError,
  costOf: () => 0.01,
  resolveChoice: () => ({ provider: 'openai', model: 'test-model' }),
  createChat: mocks.createChat,
}));

const usage = { calls: 1, inputTokens: 1, outputTokens: 1, cachedInputTokens: 0 };
const SEGMENTS = ['The room has twenty seats.'];

const story = (elements: unknown[] = [], ids: string[] = []) =>
  JSON.stringify({
    title: 'Seats',
    elements: [{ id: 'note', content: { kind: 'text', text: 'Twenty seats', style: 'title', align: 'center' } }, ...elements],
    snapshots: [{ id: 'p1', title: 'Seats', kind: 'key', areas: { template: 'main' }, contents: { main: { arrange: 'row', ids: ['note', ...ids] } } }],
    transitions: [],
    scenes: [{ id: 'seats', title: 'Seats', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
  });
const GOOD = story();
/** Builds a project, with one fault: an icon the player does not know. */
const UNKNOWN_ICON = story([{ id: 'odd', content: { kind: 'icon', icon: 'lucide:not-an-icon' } }], ['odd']);
/** Builds nothing. */
const NO_SCENES = JSON.stringify({ elements: [], snapshots: [], scenes: [] });

const post = (body: unknown) => POST(new NextRequest('http://localhost/api/v3-agent', { method: 'POST', body: JSON.stringify(body) }));
const json = async (body: unknown) => {
  const response = await post(body);
  return { status: response.status, data: (await response.json()) as Record<string, unknown> };
};

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  mocks.guideFails = false;
  mocks.chat.mockReset();
  mocks.createChat.mockReset().mockReturnValue({ chat: mocks.chat, usage });
});
afterEach(() => vi.unstubAllEnvs());

describe('POST /api/v3-agent, mode prompt', () => {
  it('returns the guide and the user message without a model call', async () => {
    const { status, data } = await json({ segments: SEGMENTS, mode: 'prompt' });
    expect(status).toBe(200);
    expect(String(data.system)).not.toContain('{{STYLE}}');
    expect(String(data.system)).toContain('# Writing an animated story');
    expect(String(data.user).startsWith('Write the story for this script.')).toBe(true);
    expect(String(data.user)).toContain('s1 (about');
    expect(mocks.createChat).not.toHaveBeenCalled();
    mocks.chat.mockResolvedValueOnce(GOOD);
    const run = await json({ segments: SEGMENTS });
    expect(run.data.guideVersion).toBe(data.guideVersion);
  });
});

describe('POST /api/v3-agent, mode prompt with the studio settings', () => {
  it('puts the own text, the theme and the goal in the system prompt', async () => {
    const guide = { theme: 'daylight', styleText: '## Style: ours\n\nOur own words.', goal: { audience: 'Board', takeaway: 'Payments first', purpose: '' } };
    const { status, data } = await json({ segments: SEGMENTS, mode: 'prompt', guide });
    expect(status).toBe(200);
    const system = String(data.system);
    expect(system).toContain('Our own words.');
    expect(system).toContain('a light stage');
    expect(system).toContain('Audience: Board');
    expect(system).not.toContain('## Style: a business presentation');
  });

  it('refuses the model-choice word as a theme', async () => {
    expect((await json({ segments: SEGMENTS, mode: 'prompt', guide: { theme: 'model' } })).status).toBe(400);
  });
});

describe('POST /api/v3-agent, mode model', () => {
  it('retries in the same chat with the note on the faults', async () => {
    mocks.chat.mockResolvedValueOnce(NO_SCENES).mockResolvedValueOnce(GOOD);
    const { data } = await json({ segments: SEGMENTS, mode: 'model' });
    expect(data.ok).toBe(true);
    expect(data.done).toBe(true);
    expect(data.attempts).toHaveLength(2);
    const turns = mocks.chat.mock.calls[1]?.[0] as ChatMessage[];
    expect(turns.at(-1)?.content).toContain('## Faults of your last answer');
    expect(data.provider).toBe('openai');
  });

  it('stops after three faulty answers and returns the last project that existed', async () => {
    mocks.chat.mockResolvedValueOnce(UNKNOWN_ICON).mockResolvedValueOnce(NO_SCENES).mockResolvedValueOnce(NO_SCENES);
    const { data } = await json({ segments: SEGMENTS });
    expect(data.ok).toBe(false);
    expect(data.attempts).toHaveLength(3);
    expect(mocks.chat).toHaveBeenCalledTimes(3);
    expect(data.project).not.toBeNull();
  });
});

describe('POST /api/v3-agent, mode answers', () => {
  const answers = (list: string[]) => json({ segments: SEGMENTS, mode: 'answers', answers: list, source: 'claude-opus-5-5' });

  it('checks a faulty answer and returns the note for the next round', async () => {
    const { data } = await answers([NO_SCENES]);
    expect(data.done).toBe(false);
    expect(data.ok).toBe(false);
    expect(String(data.next)).toContain('## Faults of your last answer');
    expect(data.provider).toBe('agent');
    expect(data.model).toBe('claude-opus-5-5');
    expect(data.costUsd).toBeNull();
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  it('is done when the last answer has no faults', async () => {
    const { data } = await answers([NO_SCENES, GOOD]);
    expect(data.ok).toBe(true);
    expect(data.done).toBe(true);
    expect(data.next).toBeUndefined();
    expect(data.attempts).toHaveLength(2);
  });

  it('is done after three answers, faults or not', async () => {
    const { data } = await answers([NO_SCENES, NO_SCENES, NO_SCENES]);
    expect(data.done).toBe(true);
    expect(data.ok).toBe(false);
    expect(data.next).toBeUndefined();
  });

  it('takes at most three answers', async () => {
    expect((await answers([GOOD, GOOD, GOOD, GOOD])).status).toBe(400);
  });
});

describe('POST /api/v3-agent, the project of the last round that built one', () => {
  it('names the round and its answer when a later round is invalid', async () => {
    mocks.chat.mockResolvedValueOnce(NO_SCENES).mockResolvedValueOnce(UNKNOWN_ICON).mockResolvedValueOnce('not json');
    const { data } = await json({ segments: SEGMENTS });
    expect(data.projectAttempt).toBe(2);
    expect(data.projectAnswer).toBe(UNKNOWN_ICON);
    expect(data.project).not.toBeNull();
    expect((data.attempts as Array<{ faults: string[] }>)[1]?.faults.length).toBeGreaterThan(0);
  });

  it('is null in mode answers when no round built a project', async () => {
    const { data } = await json({ segments: SEGMENTS, mode: 'answers', answers: [NO_SCENES], source: 'x' });
    expect(data.project).toBeNull();
    expect(data.projectAttempt).toBeNull();
  });
});

describe('POST /api/v3-agent, with a layout (RS P4.6)', () => {
  const BESIDE = { kind: 'beside', side: 'left' };
  const range = (staging: unknown, last = 1) => ({ first: 1, last, staging });

  it('ends the request with the layouts and writes the guide for them', async () => {
    const plain = await json({ segments: SEGMENTS, mode: 'prompt' });
    const { status, data } = await json({ segments: SEGMENTS, mode: 'prompt', layout: { shape: '16:9', scenes: [range(BESIDE)] } });
    expect(status).toBe(200);
    expect(String(data.user).startsWith(`${String(plain.data.user)}\n\n## Layouts\n\n`)).toBe(true);
    expect(String(data.user)).toContain('- Segment 1: the speaker is on the left. Your picture is 1152 × 1080');
    expect(String(data.system)).toContain('### Beside a speaker');
    expect(data.guideVersion).not.toBe(plain.data.guideVersion);
  });

  it('gives a plain layout the request of a run without one', async () => {
    const plain = await json({ segments: SEGMENTS, mode: 'prompt' });
    for (const scenes of [[], [range({ kind: 'content' })]]) expect(await json({ segments: SEGMENTS, mode: 'prompt', layout: { shape: '16:9', scenes } })).toEqual(plain);
  });

  it('builds a 9:16 story with its layouts, without scenes one whole picture', async () => {
    const run = async (layout: unknown) => (await json({ segments: SEGMENTS, mode: 'answers', answers: [GOOD], source: 'x', layout })).data.project as Project;
    const stacked = await run({ shape: '9:16', scenes: [range({ kind: 'stacked', speaker: 'bottom' })] });
    expect(stacked.frame).toEqual(VERTICAL_FRAME);
    expect(stacked.story.snapshots.map(stagingOf)).toEqual([{ kind: 'stacked', speaker: 'bottom' }]);
    const whole = await run({ shape: '9:16', scenes: [] });
    expect(whole.frame).toEqual(VERTICAL_FRAME);
    expect(whole.story.snapshots.map(stagingOf)).toEqual([{ kind: 'content' }]);
  });

  it.each([
    ['a range past the script', { shape: '16:9', scenes: [range(BESIDE, 2)] }, 'The layouts must take the segments in order, from the first to the last.'],
    ['a speaker everywhere', { shape: '16:9', scenes: [range({ kind: 'speaker' })] }, NOTHING_TO_DRAW],
    ['a layout of the other shape', { shape: '9:16', scenes: [range(BESIDE)] }, 'Wrong "layout": The layout "beside" does not fit a story in 9:16.'],
  ])('refuses %s before any model call', async (_name, layout, error) => {
    expect(await json({ segments: SEGMENTS, layout })).toEqual({ status: 400, data: { error } });
    expect(mocks.createChat).not.toHaveBeenCalled();
  });
});

describe('POST /api/v3-agent, the guide fails to load', () => {
  it.each([{ mode: 'prompt' }, { mode: 'model' }, { mode: 'answers', answers: [GOOD], source: 'x' }])('answers 500 without details in mode $mode', async (extra) => {
    mocks.guideFails = true;
    const { status, data } = await json({ segments: SEGMENTS, ...extra });
    expect(status).toBe(500);
    expect(data).toEqual({ error: 'The guide could not be loaded.' });
    expect(mocks.createChat).not.toHaveBeenCalled();
  });
});

describe('POST /api/v3-agent, bad requests', () => {
  const MODE_TEXT = 'Mode "answers" takes "answers" and "source"; the other modes take neither.';

  it('refuses answers without a source, and answers in another mode', async () => {
    expect(await json({ segments: SEGMENTS, mode: 'answers', answers: [GOOD] })).toEqual({ status: 400, data: { error: MODE_TEXT } });
    expect(await json({ segments: SEGMENTS, mode: 'model', answers: [GOOD], source: 'x' })).toEqual({ status: 400, data: { error: MODE_TEXT } });
  });

  it('refuses scenes out of order and a body without segments', async () => {
    const scenes = [{ title: 'Late', description: '', first: 2, last: 2 }];
    expect(await json({ segments: SEGMENTS, scenes })).toEqual({ status: 400, data: { error: 'The scenes must take the segments in order, from the first to the last.' } });
    expect(await json({ segments: [] })).toEqual({ status: 400, data: { error: 'Send 1 to 80 segments of words' } });
  });

  it('is not there in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await post({ segments: SEGMENTS, mode: 'prompt' })).status).toBe(404);
    expect((await GET()).status).toBe(404);
  });
});
