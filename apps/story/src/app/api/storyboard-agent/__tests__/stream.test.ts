import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEY_FRAMES_FIXTURES, KEY_FRAMES_UPDATE_FIXTURE } from '@visual-flow/story-core';
import { ModelError } from '@/lib/server/models/types';
import { UsageError } from '@/lib/server/usage/usage-meter';
import { runLineSchema, type RunLine } from '@/lib/run-lines';
import { MAX_VERSIONS, newStoryboard, type StoryboardDoc, type StoryboardScene, type StoryboardVersion } from '@/lib/storyboard-doc';
import { noteId, withNote } from '@/lib/storyboard-notes';
import { POST } from '../route';

const mocks = vi.hoisted(() => ({ createChat: vi.fn(), chat: vi.fn(), resolveChoice: vi.fn(), guideFails: false }));
const store = vi.hoisted(() => ({ readStoryboard: vi.fn(), addVersion: vi.fn(), readVersion: vi.fn() }));
vi.mock('@/lib/server/storyboards', () => ({
  ...store,
  readEdition: async (...asked: unknown[]) => {
    const doc: unknown = await store.readStoryboard(...asked);
    return doc ? { doc, editionId: 'e1', editions: [] } : null;
  },
}));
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
  resolveChoice: mocks.resolveChoice,
  createChat: mocks.createChat,
}));

type Json = Record<string, unknown>;
const NOW = new Date('2026-12-19T10:00:00.000Z');
const usage = { calls: 1, inputTokens: 1, outputTokens: 1, cachedInputTokens: 0 };
const { parcel } = KEY_FRAMES_FIXTURES;
const TEXTS = parcel.segments.map((segment) => segment.text);
const PARCEL = JSON.stringify(parcel.answer);
/** The parcel storyboard with no hint on p2: it builds, with one fault. */
const NO_HINT = JSON.stringify({ ...parcel.answer, snapshots: (parcel.answer.snapshots as Json[]).map((shot) => (shot.id === 'p2' ? { ...shot, hint: undefined } : shot)) });
const CHANGES = JSON.stringify(KEY_FRAMES_UPDATE_FIXTURE.changes);
const ID = 'parcel-1a2b3c';
const N1 = { scope: 'frame', target: 'p3' } as const;
const N2 = { scope: 'key-visual', target: 'parcel' } as const;
const SCENES: StoryboardScene[] = [
  { id: 'scene-aaaa1111', title: 'In the warehouse', shows: 'Where an order starts.', speech: `${TEXTS[0]} ${TEXTS[1]}` },
  { id: 'scene-bbbb2222', title: 'On the road', shows: 'The parcel travels.', speech: `${TEXTS[2]} ${TEXTS[3]}` },
];
const versionOf = (id = 'v1'): StoryboardVersion => ({
  id,
  createdAt: NOW.toISOString(),
  mode: 'storyboard',
  input: { schema: 1, made: 'model', format: 'key-frames', script: { segments: TEXTS } },
  answerFile: `${id}.answer.json`,
  projectFile: `${id}.project.json`,
  promptFile: null,
  costUsd: null,
  seconds: 1,
});
/** v1 = the parcel answer, with a note on p3 and one on the parcel. */
function parcelDoc(over: Partial<StoryboardDoc> = {}): StoryboardDoc {
  const notes = withNote(withNote([], 'v1', N1, 'Show a truck instead of the house.', NOW), 'v1', N2, 'Make the parcel green.', NOW);
  return { ...newStoryboard(ID, 'Parcel', NOW), scenes: SCENES, versions: [versionOf()], currentVersionId: 'v1', notes, ...over };
}

const CREATE_BODY = { mode: 'key-frames', storyboardId: ID, stream: true };
const UPDATE_BODY = { mode: 'update', storyboardId: ID, basedOn: 'v1', stream: true };
const INLINE = { mode: 'key-frames', segments: TEXTS, scenes: parcel.scenes };
const post = (body: unknown) => POST(new NextRequest('http://localhost/api/storyboard-agent', { method: 'POST', body: JSON.stringify(body) }));
const parsed = (text: string): RunLine[] =>
  text
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => runLineSchema.parse(JSON.parse(line)));
const linesOf = async (body: unknown): Promise<RunLine[]> => {
  const response = await post(body);
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toBe('application/x-ndjson; charset=utf-8');
  return parsed(await response.text());
};
const resultOf = (lines: readonly RunLine[]): Json => {
  const last = lines.at(-1);
  if (last?.type !== 'result') throw new Error(`The last line is ${JSON.stringify(last)}`);
  return last.result as Json;
};
/** An answer of the model that the test lets go. */
function heldAnswer(answer: string) {
  let release = (): void => undefined;
  const reply = new Promise<string>((resolve) => {
    release = () => resolve(answer);
  });
  return { reply, release };
}
/** Reads lines until there are `count`. */
async function readLines(reader: ReadableStreamDefaultReader<Uint8Array>, count: number): Promise<RunLine[]> {
  const decoder = new TextDecoder();
  let text = '';
  while (parsed(text).length < count) {
    const { value, done } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
  }
  return parsed(text);
}
const readerOf = (response: Response): ReadableStreamDefaultReader<Uint8Array> => {
  if (response.body === null) throw new Error('The response has no body');
  return response.body.getReader();
};

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  mocks.guideFails = false;
  mocks.chat.mockReset();
  mocks.createChat.mockReset().mockReturnValue({ chat: mocks.chat, usage });
  mocks.resolveChoice.mockReset().mockReturnValue({ provider: 'openai', model: 'test-model' });
  Object.values(store).forEach((fn) => fn.mockReset());
  store.readStoryboard.mockResolvedValue(parcelDoc());
  store.readVersion.mockResolvedValue({ version: versionOf(), answer: PARCEL, project: null, prompt: null });
  store.addVersion.mockResolvedValue({ kind: 'ok', value: { doc: { id: ID }, version: { id: 'v2' } } });
});
afterEach(() => vi.unstubAllEnvs());

describe('POST /api/storyboard-agent, stream', () => {
  it('sends each checked answer before the next one is there, then the result', async () => {
    const second = heldAnswer(PARCEL);
    mocks.chat.mockResolvedValueOnce(NO_HINT).mockReturnValueOnce(second.reply);
    const reader = readerOf(await post(CREATE_BODY));
    expect(await readLines(reader, 2)).toEqual([{ type: 'start' }, { type: 'answer', number: 1, most: 3, faults: 1 }]);
    second.release();
    const rest = await readLines(reader, 2);
    expect(rest[0]).toEqual({ type: 'answer', number: 2, most: 3, faults: 0 });
    expect(resultOf(rest)).toMatchObject({ ok: true, projectAttempt: 2, saved: { version: { id: 'v2' } } });
    expect((await reader.read()).done).toBe(true);
  });

  it('gives the same body as a run without stream', async () => {
    const withoutSeconds = (data: Json): Json => ({ ...data, seconds: 0, attempts: (data.attempts as Json[]).map((attempt) => ({ ...attempt, seconds: 0 })) });
    mocks.chat.mockResolvedValueOnce(NO_HINT).mockResolvedValueOnce(PARCEL);
    const plain = await post({ ...CREATE_BODY, stream: undefined });
    expect(plain.headers.get('content-type')).toBe('application/json');
    const body = (await plain.json()) as Json;
    mocks.chat.mockResolvedValueOnce(NO_HINT).mockResolvedValueOnce(PARCEL);
    const result = resultOf(await linesOf(CREATE_BODY));
    expect(withoutSeconds(result)).toEqual(withoutSeconds(body));
  });

  it('gives the result of an update', async () => {
    mocks.chat.mockResolvedValueOnce(CHANGES);
    const lines = await linesOf(UPDATE_BODY);
    expect(lines.map((line) => line.type)).toEqual(['start', 'answer', 'result']);
    const result = resultOf(lines);
    expect(result).toMatchObject({ mode: 'update', basedOn: 'v1', saved: { version: { id: 'v2' } } });
    expect((result.notApplied as Json[]).map((entry) => entry.noteId)).toEqual([noteId('v1', N2)]);
  });

  it('gives a stopped update as one answer without faults, nothing kept', async () => {
    const notApplied = ['N1', 'N2'].map((note) => ({ note, partly: false, reason: `Not possible: ${note}` }));
    mocks.chat.mockResolvedValueOnce(JSON.stringify({ notApplied }));
    const lines = await linesOf(UPDATE_BODY);
    expect(lines.slice(0, -1)).toEqual([{ type: 'start' }, { type: 'answer', number: 1, most: 3, faults: 0 }]);
    const result = resultOf(lines);
    expect(result.saved).toBeNull();
    expect(result.notApplied).toHaveLength(2);
    expect(store.addVersion).not.toHaveBeenCalled();
  });

  it('ends with the error of a model that fails at the second question', async () => {
    mocks.chat.mockResolvedValueOnce(NO_HINT).mockRejectedValueOnce(new ModelError('unreachable', 'The model cannot be reached.'));
    expect(await linesOf(CREATE_BODY)).toEqual([
      { type: 'start' },
      { type: 'answer', number: 1, most: 3, faults: 1 },
      { type: 'error', status: 502, error: 'The model cannot be reached.', costUsd: 0.01 },
    ]);
  });

  it('ends with the cost of the first answer when the credits do not allow a second one', async () => {
    mocks.chat.mockResolvedValueOnce(NO_HINT).mockRejectedValueOnce(new UsageError('limit', 'You have 5 left.'));
    expect(await linesOf(CREATE_BODY)).toEqual([
      { type: 'start' },
      { type: 'answer', number: 1, most: 3, faults: 1 },
      { type: 'error', status: 402, error: 'You have 5 left.', costUsd: 0.01 },
    ]);
    expect(store.addVersion).not.toHaveBeenCalled();
  });

  it('names no cost when no answer was paid for', async () => {
    mocks.createChat.mockReturnValue({ chat: mocks.chat, usage: { ...usage, calls: 0 } });
    mocks.chat.mockRejectedValueOnce(new ModelError('unreachable', 'The model cannot be reached.'));
    expect((await linesOf(CREATE_BODY)).at(-1)).toEqual({ type: 'error', status: 502, error: 'The model cannot be reached.' });
  });

  it('ends with the error of a store that is full only when saving', async () => {
    store.addVersion.mockResolvedValue({ kind: 'full' });
    mocks.chat.mockResolvedValueOnce(PARCEL);
    expect((await linesOf(CREATE_BODY)).at(-1)).toEqual({ type: 'error', status: 409, error: 'This storyboard has the most versions it can keep.', costUsd: 0.01 });
  });

  it('keeps the version when the page closes after the first answer', async () => {
    const second = heldAnswer(PARCEL);
    mocks.chat.mockResolvedValueOnce(NO_HINT).mockReturnValueOnce(second.reply);
    const reader = readerOf(await post(CREATE_BODY));
    await readLines(reader, 2);
    await reader.cancel();
    expect(store.addVersion).not.toHaveBeenCalled();
    second.release();
    await vi.waitFor(() => expect(store.addVersion).toHaveBeenCalledTimes(1));
    expect(store.addVersion).toHaveBeenCalledWith(ID, expect.objectContaining({ mode: 'storyboard', answer: PARCEL }), expect.any(Date), undefined, 'e1');
  });
});

describe('POST /api/storyboard-agent, stream, errors before the run', () => {
  const FULL = Array.from({ length: MAX_VERSIONS }, (_, index) => versionOf(`v${index + 1}`));

  it.each<[string, number, string | RegExp, () => void]>([
    ['no notes', 400, 'Version v1 has no notes: write a note first.', () => store.readStoryboard.mockResolvedValue(parcelDoc({ notes: [] }))],
    ['no storyboard', 404, 'No such storyboard.', () => store.readStoryboard.mockResolvedValue(null)],
    ['a full storyboard', 409, /^This storyboard has 200 versions/, () => store.readStoryboard.mockResolvedValue(parcelDoc({ versions: FULL }))],
    ['a guide that fails', 500, 'The guide could not be loaded.', () => { mocks.guideFails = true; }],
    ['a missing key', 400, /has no key/, () => mocks.resolveChoice.mockReturnValue(null)],
    ['a model that cannot be set up', 401, 'The key is missing.', () => mocks.createChat.mockImplementation(() => { throw new ModelError('no-key', 'The key is missing.'); })],
  ])('answers %s as plain JSON with its status', async (_name, status, error, arrange) => {
    arrange();
    const response = await post(UPDATE_BODY);
    expect(response.status).toBe(status);
    expect(response.headers.get('content-type')).toBe('application/json');
    expect(((await response.json()) as Json).error).toEqual(typeof error === 'string' ? error : expect.stringMatching(error));
    expect(mocks.chat).not.toHaveBeenCalled();
  });

  it.each([{ run: 'prompt' }, { run: 'answers', answers: [PARCEL], source: 'claude-opus-5-5' }])('refuses stream with run $run', async (run) => {
    const response = await post({ ...INLINE, ...run, stream: true });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Only run "model" takes "stream".' });
  });
});
