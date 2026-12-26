import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEY_FRAMES_FIXTURES, KEY_FRAMES_SCENES_FIXTURE, type ChatMessage, type Transcript } from '@visual-flow/story-core';
import { transcriptOf } from '@/components/create/__tests__/voiced-parcel';
import { EMPTY_VOICE, type VoiceView } from '@/lib/story-voice';
import { newStoryboard, newVersionSchema, type StoryboardDoc, type StoryboardScene, type StoryboardVersion } from '@/lib/storyboard-doc';
import { withNote } from '@/lib/storyboard-notes';
import { POST } from '../route';

const mocks = vi.hoisted(() => ({ createChat: vi.fn(), chat: vi.fn(), readVoiceView: vi.fn() }));
const store = vi.hoisted(() => ({ readStoryboard: vi.fn(), addVersion: vi.fn(), readVersion: vi.fn() }));
vi.mock('@/lib/server/story-voices', () => ({ readVoiceView: mocks.readVoiceView }));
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
const NOW = new Date('2026-12-22T10:00:00.000Z');
const ID = 'parcel-1a2b3c';
const { parcel } = KEY_FRAMES_FIXTURES;
const TEXTS = parcel.segments.map(({ text }) => text);
const HALL = KEY_FRAMES_SCENES_FIXTURE.segments.slice(2, 4).map(({ text }) => text);
const PARCEL = JSON.stringify(parcel.answer);

const scene = (id: string, title: string, lines: readonly string[]): StoryboardScene => ({ id, title, shows: '', speech: lines.join(' ') });
const [WAREHOUSE, ROAD] = [scene('scene-a', 'In the warehouse', TEXTS.slice(0, 2)), scene('scene-b', 'On the road', TEXTS.slice(2))];
const VERSION: StoryboardVersion = {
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
};
const docOf = (over: Partial<StoryboardDoc> = {}): StoryboardDoc => ({ ...newStoryboard(ID, 'Parcel', NOW), scenes: [WAREHOUSE, ROAD], ...over });
const madeDoc = (over: Partial<StoryboardDoc> = {}): StoryboardDoc => docOf({ versions: [VERSION], currentVersionId: 'v1', ...over });

/** A voice in which each of these scenes has a recording of its own that says these lines: 0.4 s for each word, and 1 s after each line. */
function viewOf(lines: Readonly<Record<string, readonly string[]>>): VoiceView {
  const said = Object.entries(lines).map(([sceneId, texts], index) => ({ sceneId, id: `r${index + 1}`, transcript: transcriptOf(texts) }));
  const scenes = Object.fromEntries(said.map(({ sceneId, id, transcript }) => [sceneId, { own: [{ recordingId: id, fromSeconds: 0, toSeconds: transcript.durationSeconds }], use: 'own' as const }]));
  const transcripts: Record<string, Transcript> = Object.fromEntries(said.map(({ id, transcript }) => [id, transcript]));
  return { voice: { ...EMPTY_VOICE, scenes }, transcripts };
}
const ALL = viewOf({ 'scene-a': TEXTS.slice(0, 2), 'scene-b': TEXTS.slice(2) });
const NO_VOICE: VoiceView = { voice: EMPTY_VOICE, transcripts: {} };

const post = (body: unknown) => POST(new NextRequest('http://localhost/api/storyboard-agent', { method: 'POST', body: JSON.stringify(body) }));
const json = async (body: unknown) => {
  const response = await post(body);
  return { status: response.status, data: (await response.json()) as Json };
};
/** The rows of the script in a request, without their words: `s1 (3.4 s)`. */
const timesIn = (user: unknown): string[] => [...String(user).matchAll(/^s\d+ \([^)]*\)/gm)].map(([row]) => row);
const ABOUT = (number: number) => expect.stringMatching(new RegExp(`^s${number} \\(about \\d+\\.\\d s\\)$`)) as string;

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  mocks.chat.mockReset();
  mocks.readVoiceView.mockReset().mockResolvedValue(ALL);
  mocks.createChat.mockReset().mockReturnValue({ chat: mocks.chat, usage: { calls: 1, inputTokens: 1, outputTokens: 1, cachedInputTokens: 0 } });
  Object.values(store).forEach((fn) => fn.mockReset());
  store.readStoryboard.mockResolvedValue(docOf());
  store.readVersion.mockResolvedValue({ version: VERSION, answer: PARCEL, project: null, prompt: null });
  store.addVersion.mockImplementation(async (_id: string, version: unknown) => {
    newVersionSchema.parse(version);
    return { kind: 'ok', value: { doc: { id: ID }, version: { id: 'v2' } } };
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

interface Asked {
  doc: StoryboardDoc;
  body: Json;
  view: VoiceView;
  times: string[];
}

const HALL_DOC = madeDoc({ scenes: [WAREHOUSE, scene('scene-h', 'At the sorting hall', HALL), ROAD] });
/** The script has other words by now; the version keeps its own. */
const NOTED = madeDoc({
  scenes: [scene('scene-a', 'In the warehouse', ['Quite other words are here by now.']), ROAD],
  notes: withNote([], 'v1', { scope: 'frame', target: 'p3' }, 'Show a truck.', NOW),
});
const secondsOf = (line: string): string => (line.split(/\s+/).length * 0.4 + 1).toFixed(1);
const MEASURED = TEXTS.map((text, index) => `s${index + 1} (${secondsOf(text)} s)`);

const RUNS: [string, Asked][] = [
  ['a storyboard of all scenes', { doc: docOf(), body: { mode: 'key-frames', storyboardId: ID }, view: ALL, times: MEASURED }],
  [
    'a storyboard of one ticked scene',
    { doc: docOf(), body: { mode: 'key-frames', storyboardId: ID, sceneIds: ['scene-b'], basedOn: null }, view: ALL, times: TEXTS.slice(2).map((text, index) => `s${index + 1} (${secondsOf(text)} s)`) },
  ],
  ['an animated draft', { doc: docOf(), body: { mode: 'animated', storyboardId: ID }, view: ALL, times: MEASURED }],
  [
    'a run of scenes that keeps two without a voice',
    {
      doc: HALL_DOC,
      body: { mode: 'key-frames', storyboardId: ID, sceneIds: ['scene-h'], basedOn: 'v1' },
      view: viewOf({ 'scene-h': HALL }),
      times: [ABOUT(1), ABOUT(2), `s3 (${secondsOf(HALL[0] ?? '')} s)`, `s4 (${secondsOf(HALL[1] ?? '')} s)`, ABOUT(5), ABOUT(6)],
    },
  ],
  ['an update', { doc: NOTED, body: { mode: 'update', storyboardId: ID, basedOn: 'v1' }, view: ALL, times: MEASURED }],
];

describe('the times in a request', () => {
  it.each(RUNS)('are those of the voice in %s', async (_, { doc, body, view, times }) => {
    store.readStoryboard.mockResolvedValue(doc);
    mocks.readVoiceView.mockResolvedValue(view);
    const { status, data } = await json({ ...body, run: 'prompt' });
    expect(status).toBe(200);
    expect(timesIn(data.user)).toEqual(times);
    expect(mocks.readVoiceView).toHaveBeenCalledWith(ID);
  });

  it.each(RUNS)('change nothing without a voice in %s', async (_, { doc, body }) => {
    store.readStoryboard.mockResolvedValue(doc);
    // A storyboard that has no voice at all.
    mocks.readVoiceView.mockResolvedValueOnce(null);
    const plain = await json({ ...body, run: 'prompt' });
    expect(plain.status).toBe(200);
    expect(timesIn(plain.data.user).every((row) => row.includes('(about '))).toBe(true);
    mocks.readVoiceView.mockResolvedValueOnce(NO_VOICE);
    expect(await json({ ...body, run: 'prompt' })).toEqual(plain);
    mocks.readVoiceView.mockRejectedValueOnce(new Error('damaged'));
    expect(await json({ ...body, run: 'prompt' })).toEqual(plain);
  });
});

describe('an update of a version that lost the ids of its scenes', () => {
  it('has the times of the voice of the scenes it finds again', async () => {
    const lost = { ...VERSION, scenes: VERSION.scenes?.map((one) => ({ ...one, sceneId: null })) };
    store.readStoryboard.mockResolvedValue({ ...NOTED, versions: [lost] });
    store.readVersion.mockResolvedValue({ version: lost, answer: PARCEL, project: null, prompt: null });
    const { status, data } = await json({ mode: 'update', storyboardId: ID, basedOn: 'v1', run: 'prompt' });
    expect(status).toBe(200);
    expect(timesIn(data.user)).toEqual(MEASURED);
  });
});

describe('a run of the model', () => {
  it('sends the times and keeps them only with the request of the version', async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    mocks.chat.mockResolvedValue(PARCEL);
    const body = { mode: 'key-frames', storyboardId: ID };
    expect((await json(body)).data).toMatchObject({ ok: true, saved: { version: { id: 'v2' } } });
    mocks.readVoiceView.mockResolvedValue(NO_VOICE);
    expect((await json(body)).data).toMatchObject({ ok: true });

    const messages = mocks.chat.mock.calls[0]?.[0] as ChatMessage[];
    expect(timesIn(messages[1]?.content)).toEqual(MEASURED);
    const [voiced, silent] = store.addVersion.mock.calls.map(([, version]) => version as Json & { prompt: { user: string } });
    expect(voiced?.prompt.user).toBe(messages[1]?.content);
    expect(voiced?.input).toEqual(silent?.input);
    expect({ ...voiced, prompt: null }).toEqual({ ...silent, prompt: null });
  });
});

describe('a run given inline', () => {
  it('reads no voice', async () => {
    const { status, data } = await json({ mode: 'key-frames', segments: TEXTS, run: 'prompt' });
    expect(status).toBe(200);
    expect(timesIn(data.user)).toEqual([ABOUT(1), ABOUT(2), ABOUT(3), ABOUT(4)]);
    expect(mocks.readVoiceView).not.toHaveBeenCalled();
  });
});
