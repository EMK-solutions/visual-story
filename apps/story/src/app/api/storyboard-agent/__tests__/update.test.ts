import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DRAFT_UPDATE, KEY_FRAMES_FIXTURES, KEY_FRAMES_UPDATE_FIXTURE, type ChatMessage } from '@visual-flow/story-core';
import { ANSWER_SCHEMAS } from '@/lib/server/storyboard-run';
import { updateRetryNote } from '@/lib/server/storyboard-update';
import { checkV3Value } from '@/lib/server/v3-story';
import { MAX_VERSIONS, newStoryboard, newVersionSchema, type StoryboardDoc, type StoryboardScene, type StoryboardVersion } from '@/lib/storyboard-doc';
import { noteId, withApproval, withNote } from '@/lib/storyboard-notes';
import { FREE_METER } from '@/lib/server/usage/usage-meter';
import { GET, POST } from '../route';

const mocks = vi.hoisted(() => ({ createChat: vi.fn(), chat: vi.fn(), guideFails: false }));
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
  resolveChoice: () => ({ provider: 'openai', model: 'test-model' }),
  createChat: mocks.createChat,
}));

type Json = Record<string, unknown>;
const NOW = new Date('2026-12-19T10:00:00.000Z');
const usage = { calls: 1, inputTokens: 1, outputTokens: 1, cachedInputTokens: 0 };
const { parcel } = KEY_FRAMES_FIXTURES;
const TEXTS = parcel.segments.map((segment) => segment.text);
const PARCEL = JSON.stringify(parcel.answer);
const UPDATE = JSON.stringify(KEY_FRAMES_UPDATE_FIXTURE.answer);
/** The same update as its changes only, as the model answers (ADR-013). */
const CHANGES = JSON.stringify(KEY_FRAMES_UPDATE_FIXTURE.changes);
/** The parcel turned green: the parcel is in the approved frame p2, so the fixed input is broken. */
const GREEN = JSON.stringify({ ...parcel.answer, elements: (parcel.answer.elements as Json[]).map((element) => (element.id === 'parcel' ? { ...element, tone: 'positive' } : element)) });
const ID = 'parcel-1a2b3c';
const N1 = { scope: 'frame', target: 'p3' } as const;
const N2 = { scope: 'key-visual', target: 'parcel' } as const;
const NOT_APPLIED_REASON = 'The parcel is in the approved key frame 1.2, so its colour stays as it is.';
const SCENES: StoryboardScene[] = [
  { id: 'scene-aaaa1111', title: 'In the warehouse', shows: 'Where an order starts.', speech: `${TEXTS[0]} ${TEXTS[1]}` },
  { id: 'scene-bbbb2222', title: 'On the road', shows: 'The parcel travels.', speech: `${TEXTS[2]} ${TEXTS[3]}` },
];

const versionOf = (over: Partial<StoryboardVersion> = {}): StoryboardVersion => ({
  id: 'v1',
  createdAt: NOW.toISOString(),
  mode: 'storyboard',
  input: { schema: 1, made: 'model', format: 'key-frames', script: { segments: TEXTS } },
  answerFile: 'v1.answer.json',
  projectFile: 'v1.project.json',
  promptFile: null,
  costUsd: null,
  seconds: 1,
  ...over,
});

/** v1 = the parcel answer; the fixture's notes on v1; p1 and p2 approved. */
function parcelDoc(over: Partial<StoryboardDoc> = {}): StoryboardDoc {
  const doc = newStoryboard(ID, 'Parcel', NOW);
  const notes = withNote(withNote([], 'v1', N1, 'Show a truck instead of the house.', NOW), 'v1', N2, 'Make the parcel green.', NOW);
  const approvals = withApproval(withApproval([], 'v1', 'p1', true, NOW), 'v1', 'p2', true, NOW);
  return { ...doc, scenes: SCENES, versions: [versionOf()], currentVersionId: 'v1', notes, approvals, ...over };
}

const UPDATE_BODY = { mode: 'update', storyboardId: ID, basedOn: 'v1' };
const post = (body: unknown) => POST(new NextRequest('http://localhost/api/storyboard-agent', { method: 'POST', body: JSON.stringify(body) }));
const json = async (body: unknown) => {
  const response = await post(body);
  return { status: response.status, data: (await response.json()) as Json };
};
const answers = (...given: string[]) => ({ ...UPDATE_BODY, run: 'answers', answers: given, source: 'claude-opus-5-5' });
/** The store keeps the version; the record is checked against the version schema first, as the store does. */
const savedOk = () =>
  store.addVersion.mockImplementation(async (_id: string, version: unknown) => {
    newVersionSchema.parse(version);
    return { kind: 'ok', value: { doc: { id: ID }, version: { id: 'v2' } } };
  });

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  mocks.guideFails = false;
  mocks.chat.mockReset();
  mocks.createChat.mockReset().mockReturnValue({ chat: mocks.chat, usage });
  Object.values(store).forEach((fn) => fn.mockReset());
  store.readStoryboard.mockResolvedValue(parcelDoc());
  store.readVersion.mockResolvedValue({ version: versionOf(), answer: PARCEL, project: null, prompt: null });
});
afterEach(() => vi.unstubAllEnvs());

describe('GET /api/storyboard-agent', () => {
  it('lists the three modes', async () => {
    expect(((await (await GET()).json()) as Json).modes).toEqual(['key-frames', 'animated', 'update']);
  });
});

describe('POST /api/storyboard-agent, mode update', () => {
  it('keeps the answers of an agent as an update version', async () => {
    savedOk();
    const { status, data } = await json(answers(UPDATE));
    expect(status).toBe(200);
    expect(data).toMatchObject({ ok: true, done: true, mode: 'update', basedOn: 'v1', fixed: { frames: ['p1', 'p2'], approved: ['p1', 'p2'], keyVisuals: ['warehouse'] } });
    const n2 = { noteId: noteId('v1', N2), partly: false, reason: NOT_APPLIED_REASON };
    expect(data.notApplied).toEqual([n2]);
    expect(store.readVersion).toHaveBeenCalledWith(ID, 'v1');
    expect(store.addVersion).toHaveBeenCalledTimes(1);
    const [id, version] = store.addVersion.mock.calls[0] as [string, Json & { update: Json }];
    expect(id).toBe(ID);
    expect(version).toMatchObject({ mode: 'update', basedOn: 'v1', answer: data.projectAnswer, input: { made: 'agent', format: 'key-frames' } });
    expect(version.update).toMatchObject({ fixed: data.fixed, notApplied: [n2] });
    expect((version.update.notes as Json[]).map((note) => note.id)).toEqual([noteId('v1', N1), noteId('v1', N2)]);
    expect(data.saved).toEqual({ doc: { id: ID }, version: { id: 'v2' } });
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  it('keeps the shape and the layouts of the version it starts from', async () => {
    savedOk();
    const layout = { shape: '9:16' as const, scenes: [{ first: 1, last: 2, staging: { kind: 'stacked' as const, speaker: 'bottom' as const } }, { first: 3, last: 4, staging: { kind: 'stacked' as const, speaker: 'top' as const } }] };
    const version = versionOf({ input: { ...versionOf().input, layout } });
    store.readStoryboard.mockResolvedValue(parcelDoc({ versions: [version] }));
    store.readVersion.mockResolvedValue({ version, answer: PARCEL, project: null, prompt: null });
    expect((await json({ ...UPDATE_BODY, run: 'prompt' })).data.update).toContain('the layout is set under Script.');
    const { data } = await json(answers(CHANGES));
    expect(data).toMatchObject({ ok: true, project: { frame: { designWidth: 1080, designHeight: 1920 } } });
    expect((store.addVersion.mock.calls[0] as [string, { input: Json }])[1].input.layout).toEqual(layout);
  });

  it('keeps the whole storyboard of an answer that holds the changes only', async () => {
    savedOk();
    const { status, data } = await json(answers(CHANGES));
    expect(status).toBe(200);
    expect(data).toMatchObject({ ok: true, done: true, answer: CHANGES });
    const [, version] = store.addVersion.mock.calls[0] as [string, Json];
    expect(version.answer).toBe(data.projectAnswer);
    const kept = JSON.parse(String(data.projectAnswer)) as Json;
    expect((kept.snapshots as Json[]).map((snapshot) => snapshot.id)).toEqual(['p1', 'p2', 'p3', 'p4']);
    expect(kept.scenes).toEqual(parcel.answer.scenes);
    expect((kept.elements as Json[]).map((element) => element.id)).toEqual(['title', 'warehouse', 'parcel', 'on-time', 'truck']);
  });

  it('merges the answer after a faulty one into the base, not into the faulty answer', async () => {
    savedOk();
    const van = { id: 'van', tone: 'primary', content: { kind: 'icon', icon: 'lucide:truck', shape: 'circle' } };
    const greenParcel = (JSON.parse(GREEN) as { elements: Json[] }).elements.find((element) => element.id === 'parcel');
    mocks.chat.mockResolvedValueOnce(JSON.stringify({ elements: [greenParcel, van], notApplied: [] })).mockResolvedValueOnce(CHANGES);
    const { data } = await json(UPDATE_BODY);
    expect(data).toMatchObject({ ok: true, projectAttempt: 2, answer: CHANGES });
    const [, version] = store.addVersion.mock.calls[0] as [string, Json];
    const { elements } = JSON.parse(String(version.answer)) as { elements: Json[] };
    expect(elements.map((element) => element.id)).toEqual(['title', 'warehouse', 'parcel', 'on-time', 'truck']);
    expect(elements.find((element) => element.id === 'parcel')?.tone).toBe('accent');
  });

  it('gives the model the schema of an update, which requires no list of a storyboard', async () => {
    savedOk();
    mocks.chat.mockResolvedValueOnce(CHANGES);
    await json(UPDATE_BODY);
    expect(mocks.createChat).toHaveBeenCalledWith(expect.anything(), ANSWER_SCHEMAS.update, FREE_METER);
    expect(ANSWER_SCHEMAS.update).toMatchObject({ required: ['notApplied'], additionalProperties: true });
  });

  it('refuses before any model call when every frame stays fixed', async () => {
    const approvals = ['p1', 'p2', 'p3', 'p4'].reduce((list, frame) => withApproval(list, 'v1', frame, true, NOW), parcelDoc().approvals);
    store.readStoryboard.mockResolvedValue(parcelDoc({ approvals, notes: withNote([], 'v1', { scope: 'story' }, 'Calmer', NOW) }));
    const { status, data } = await json(UPDATE_BODY);
    expect(status).toBe(400);
    expect(data.error).toBe('No frame may change: every frame the notes reach is approved. Reload the page to see the approvals, then take one back.');
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  it.each([
    ['an update', UPDATE_BODY],
    ['a storyboard', { mode: 'key-frames', storyboardId: ID }],
    ['an animated draft', { mode: 'animated', storyboardId: ID }],
  ])('refuses %s on a full storyboard before any model call', async (_name, body) => {
    const versions = Array.from({ length: MAX_VERSIONS }, (_, index) => versionOf({ id: `v${index + 1}` }));
    store.readStoryboard.mockResolvedValue(parcelDoc({ versions }));
    const { status, data } = await json(body);
    expect(status).toBe(409);
    expect(data.error).toBe('This storyboard has 200 versions, the most it can keep, so no new one can be made. Start a new storyboard.');
    expect(mocks.createChat).not.toHaveBeenCalled();
    expect(store.addVersion).not.toHaveBeenCalled();
  });

  it('keeps nothing when three answers break the fixed input', async () => {
    savedOk();
    const { status, data } = await json(answers(GREEN, GREEN, GREEN));
    expect(status).toBe(200);
    expect(data).toMatchObject({ done: true, ok: false, saved: null, projectAttempt: null, project: null, projectAnswer: '', answer: GREEN, notApplied: [] });
    const attempts = data.attempts as Array<{ faults: string[] }>;
    expect(attempts).toHaveLength(3);
    expect(attempts.at(-1)?.faults.some((fault) => fault.startsWith('Key frame "p2" (1.2) is fixed (approved) but changed'))).toBe(true);
    expect(store.addVersion).not.toHaveBeenCalled();
  });

  it('keeps a note that three answers ignored without listing it as not applied, with the reason code gives', async () => {
    savedOk();
    const notes = withNote([], 'v1', N1, 'Show a truck instead of the house.', NOW);
    store.readStoryboard.mockResolvedValue(parcelDoc({ notes: withNote(notes, 'v1', { scope: 'frame', target: 'p4' }, 'Show the figure larger.', NOW) }));
    const ignoring = JSON.stringify({ ...KEY_FRAMES_UPDATE_FIXTURE.answer, notApplied: [] });
    const { status, data } = await json(answers(ignoring, ignoring, ignoring));
    expect(status).toBe(200);
    expect((data.attempts as unknown[]).length).toBe(3);
    const n2 = { noteId: noteId('v1', { scope: 'frame', target: 'p4' }), partly: false, reason: 'Not carried out, and the model gave no reason.' };
    expect(data.notApplied).toEqual([n2]);
    const [, version] = store.addVersion.mock.calls[0] as [string, Json & { update: Json }];
    expect(version.update.notApplied).toEqual([n2]);
  });

  it('stops at once at an answer that changed nothing and says why for every note, and gives the reasons', async () => {
    savedOk();
    const listed = [
      { note: 'N1', partly: false, reason: 'A truck does not fit the road.' },
      { note: 'N2', partly: false, reason: NOT_APPLIED_REASON },
    ];
    const { status, data } = await json(answers(JSON.stringify({ ...parcel.answer, notApplied: listed })));
    expect(status).toBe(200);
    expect(data).toMatchObject({ ok: true, done: true, saved: null, projectAttempt: null });
    expect(data.attempts).toHaveLength(1);
    expect(data.notApplied).toEqual([
      { noteId: noteId('v1', N1), partly: false, reason: 'A truck does not fit the road.' },
      { noteId: noteId('v1', N2), partly: false, reason: NOT_APPLIED_REASON },
    ]);
    expect(store.addVersion).not.toHaveBeenCalled();
  });

  it('keeps nothing when the last answer stops, even after an earlier answer built', async () => {
    savedOk();
    const built = JSON.stringify({ ...KEY_FRAMES_UPDATE_FIXTURE.answer, notApplied: [{ note: 'N9', partly: false, reason: 'x' }] });
    const stop = JSON.stringify({ ...parcel.answer, notApplied: [{ note: 'N1', partly: false, reason: 'R1' }, { note: 'N2', partly: false, reason: 'R2' }] });
    const { status, data } = await json(answers(built, stop));
    expect(status).toBe(200);
    expect(data).toMatchObject({ ok: true, done: true, saved: null, projectAttempt: null, project: null });
    expect(data.notApplied).toEqual([
      { noteId: noteId('v1', N1), partly: false, reason: 'R1' },
      { noteId: noteId('v1', N2), partly: false, reason: 'R2' },
    ]);
    expect(store.addVersion).not.toHaveBeenCalled();
  });

  it('asks the model once only when its answer changed nothing and says why for every note', async () => {
    const listed = [
      { note: 'N1', partly: false, reason: 'A truck does not fit the road.' },
      { note: 'N2', partly: false, reason: NOT_APPLIED_REASON },
    ];
    mocks.chat.mockResolvedValue(JSON.stringify({ ...parcel.answer, notApplied: listed }));
    const { data } = await json(UPDATE_BODY);
    expect(mocks.chat).toHaveBeenCalledTimes(1);
    expect(data).toMatchObject({ ok: true, saved: null });
    expect((data.notApplied as unknown[]).length).toBe(2);
  });

  it('keeps nothing from an answer that changed nothing', async () => {
    savedOk();
    const { status, data } = await json(answers(PARCEL, GREEN, GREEN));
    expect(status).toBe(200);
    expect(data).toMatchObject({ ok: false, saved: null, projectAttempt: null });
    expect((data.attempts as Array<{ faults: string[] }>)[0]?.faults).toEqual(['Nothing changed. Carry out each note, or list it in "notApplied" with the reason.']);
    expect(store.addVersion).not.toHaveBeenCalled();
  });

  it('asks the model in one chat that starts with the base answer, and again after a faulty answer', async () => {
    savedOk();
    mocks.chat.mockResolvedValueOnce(GREEN).mockResolvedValueOnce(UPDATE);
    const { status, data } = await json(UPDATE_BODY);
    expect(status).toBe(200);
    expect(data.ok).toBe(true);
    const first = mocks.chat.mock.calls[0]?.[0] as ChatMessage[];
    expect(first.map((message) => message.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(JSON.parse(first[2]?.content ?? '')).toEqual(parcel.answer);
    expect(first[3]?.content).toMatch(/^Update the storyboard of your answer above\./);
    const second = mocks.chat.mock.calls[1]?.[0] as ChatMessage[];
    expect(second).toHaveLength(6);
    expect(second[4]).toEqual({ role: 'assistant', content: GREEN });
    expect(second[5]?.content).toBe(updateRetryNote((data.attempts as Array<{ faults: string[] }>)[0]?.faults ?? []));
    expect(store.addVersion).toHaveBeenCalledTimes(1);
  });

  it('gives an agent the same note after a faulty answer', async () => {
    const { status, data } = await json(answers(GREEN));
    expect(status).toBe(200);
    expect(data).toMatchObject({ ok: false, done: false, saved: null });
    const { faults } = (data.attempts as Array<{ faults: string[] }>)[0] ?? { faults: [] };
    expect(faults.length).toBeGreaterThan(0);
    expect(data.next).toBe(updateRetryNote(faults));
  });

  it('gives the prompt and the update text without a model call', async () => {
    const { status, data } = await json({ ...UPDATE_BODY, run: 'prompt' });
    expect(status).toBe(200);
    expect(data.mode).toBe('update');
    expect(String(data.system)).toMatch(/^# Drawing a storyboard/);
    expect(typeof data.user).toBe('string');
    expect(String(data.update)).toContain('- N2 · key visual "parcel" (The parcel, element "parcel", in key frames 1.2, 2.1, 2.2): Make the parcel green.');
    expect(mocks.createChat).not.toHaveBeenCalled();
    expect(store.addVersion).not.toHaveBeenCalled();
  });

  it('gives the four turns that the model gets', async () => {
    savedOk();
    mocks.chat.mockResolvedValueOnce(CHANGES);
    const { data } = await json({ ...UPDATE_BODY, run: 'prompt' });
    await json(UPDATE_BODY);
    expect(data.messages).toHaveLength(4);
    expect(mocks.chat.mock.calls[0]?.[0]).toEqual(data.messages);
  });

  it('lists the earlier notes that were carried out in the update text', async () => {
    const carried = { id: 'n-earlier', scope: 'frame' as const, target: 'p3', on: { frameId: 'p3' }, versionId: 'v1', text: 'Show a truck instead of the house.', at: NOW.toISOString() };
    const update = { notes: [carried], fixed: { frames: ['p1', 'p2'], approved: ['p1', 'p2'], keyVisuals: ['warehouse'] }, notApplied: [] };
    const v2 = versionOf({ id: 'v2', mode: 'update', basedOn: 'v1', update });
    store.readStoryboard.mockResolvedValue(parcelDoc({ versions: [versionOf(), v2], currentVersionId: 'v2', approvals: [], notes: withNote([], 'v2', { scope: 'story' }, 'Calmer.', NOW) }));
    store.readVersion.mockResolvedValue({ version: v2, answer: PARCEL, project: null, prompt: null });
    const { status, data } = await json({ ...UPDATE_BODY, basedOn: 'v2', run: 'prompt' });
    expect(status).toBe(200);
    expect(String(data.update)).toContain('Never list them in "notApplied".\n- key frame "p3" (2.1 "To the door"): Show a truck instead of the house.\n\nFixed: ');
  });
});

describe('POST /api/storyboard-agent, mode update, on an animated draft', () => {
  const draft = versionOf({ mode: 'animated', input: { ...versionOf().input, format: 'v3' } });
  const { project } = checkV3Value(DRAFT_UPDATE.answer, DRAFT_UPDATE.segments, 'v3-story', { requirePanelTypes: false });
  beforeEach(() => {
    savedOk();
    const notes = withNote([], 'v1', N1, 'Let it come in more slowly.', NOW);
    store.readStoryboard.mockResolvedValue(parcelDoc({ versions: [draft], notes, approvals: [] }));
    store.readVersion.mockResolvedValue({ version: draft, answer: JSON.stringify(DRAFT_UPDATE.answer), project, prompt: null });
  });

  it('keeps an animated update, asked for with the schema that has moves', async () => {
    mocks.chat.mockResolvedValueOnce(JSON.stringify(DRAFT_UPDATE.movesFixedFrame)).mockResolvedValueOnce(JSON.stringify(DRAFT_UPDATE.goodChanges));
    const { status, data } = await json(UPDATE_BODY);
    expect(status).toBe(200);
    expect(data).toMatchObject({ ok: true, mode: 'update', projectAttempt: 2, fixed: { frames: ['p1', 'p2', 'p4'] }, notApplied: [] });
    expect(mocks.createChat).toHaveBeenCalledWith(expect.anything(), ANSWER_SCHEMAS['draft-update'], FREE_METER);
    const [, version] = store.addVersion.mock.calls[0] as [string, Json];
    expect(version).toMatchObject({ mode: 'update', basedOn: 'v1', input: { format: 'v3' }, answer: data.projectAnswer });
    const retry = (mocks.chat.mock.calls[1]?.[0] as ChatMessage[]).at(-1)?.content;
    expect(retry).toContain('Key frame "p2" (1.2) is fixed');
    expect(retry).not.toContain('storyboard');
  });

  it('streams the checked answers, then the result', async () => {
    mocks.chat.mockResolvedValueOnce(JSON.stringify(DRAFT_UPDATE.goodChanges));
    const response = await post({ ...UPDATE_BODY, stream: true });
    const lines = (await response.text()).trim().split('\n').map((line) => JSON.parse(line) as Json);
    expect(lines.map(({ type }) => type)).toEqual(['start', 'answer', 'result']);
    expect(lines[1]).toMatchObject({ number: 1, faults: 0 });
    expect((lines[2]?.result as Json).saved).toBeTruthy();
  });

  it('gives the guide of animated drafts and the request without a model call', async () => {
    const { data } = await json({ ...UPDATE_BODY, run: 'prompt' });
    expect(String(data.system)).not.toMatch(/^# Drawing a storyboard/);
    expect(String(data.update)).toMatch(/^Update the story of your answer above\./);
    expect(mocks.createChat).not.toHaveBeenCalled();
  });
});

describe('POST /api/storyboard-agent, mode update, errors', () => {
  it('refuses a body without the version, and basedOn with a create', async () => {
    expect(await json({ mode: 'update', storyboardId: ID })).toEqual({ status: 400, data: { error: 'Send the storyboardId and the version to update ("basedOn").' } });
    expect(await json({ mode: 'update', basedOn: 'v1', segments: TEXTS })).toEqual({ status: 400, data: { error: 'Send the storyboardId and the version to update ("basedOn").' } });
    expect(await json({ mode: 'key-frames', storyboardId: ID, basedOn: 'v1' })).toEqual({ status: 400, data: { error: 'Only an update takes "basedOn".' } });
    expect(store.readStoryboard).not.toHaveBeenCalled();
  });

  it('answers 404 for no such version', async () => {
    store.readVersion.mockResolvedValue(null);
    expect(await json(UPDATE_BODY)).toEqual({ status: 404, data: { error: 'No such version.' } });
  });

  it('refuses an animated draft whose project is gone', async () => {
    const version = versionOf({ mode: 'animated', input: { ...versionOf().input, format: 'v3' } });
    store.readVersion.mockResolvedValue({ version, answer: PARCEL, project: null, prompt: null });
    expect(await json(UPDATE_BODY)).toEqual({ status: 400, data: { error: 'Version v1 can no longer be read as an animated draft, so it cannot be updated.' } });
  });

  it('keeps the words of the version when the script changed', async () => {
    savedOk();
    const scenes = SCENES.map((scene, index) => (index === 1 ? { ...scene, speech: `${TEXTS[2]} Most arrive the next day.` } : scene));
    store.readStoryboard.mockResolvedValue(parcelDoc({ scenes }));
    mocks.chat.mockResolvedValueOnce(CHANGES);
    const { status, data } = await json(UPDATE_BODY);
    expect(status).toBe(200);
    expect(data).toMatchObject({ ok: true, saved: { version: { id: 'v2' } } });
    const [, request] = mocks.chat.mock.calls[0]?.[0] as ChatMessage[];
    expect(request?.content).toContain(TEXTS[3]);
    expect(request?.content).not.toContain('Most arrive the next day.');
    const [, version] = store.addVersion.mock.calls[0] as [string, { input: { script: { segments: string[] } }; scenes: { sceneId: string }[] }];
    expect(version.input.script.segments).toEqual(TEXTS);
    expect(version.scenes.map(({ sceneId }) => sceneId)).toEqual(SCENES.map(({ id }) => id));
  });

  it('refuses a version without notes', async () => {
    store.readStoryboard.mockResolvedValue(parcelDoc({ notes: [] }));
    expect(await json(UPDATE_BODY)).toEqual({ status: 400, data: { error: 'Version v1 has no notes: write a note first.' } });
  });

  it('answers 500 without details when the guide fails to load', async () => {
    mocks.guideFails = true;
    expect(await json(UPDATE_BODY)).toEqual({ status: 500, data: { error: 'The guide could not be loaded.' } });
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  it('answers 409 when the storyboard has the most versions it can keep', async () => {
    store.addVersion.mockResolvedValue({ kind: 'full' });
    expect(await json(answers(UPDATE))).toEqual({ status: 409, data: { error: 'This storyboard has the most versions it can keep.' } });
  });

  it('answers 500 with a fixed sentence when the store throws', async () => {
    store.addVersion.mockRejectedValue(new Error('EPERM: C:/secret/v2'));
    expect(await json(answers(UPDATE))).toEqual({ status: 500, data: { error: 'The storyboard version could not be saved.' } });
    store.readVersion.mockRejectedValue(new Error('EPERM: C:/secret/v1'));
    expect(await json(answers(UPDATE))).toEqual({ status: 500, data: { error: 'The storyboard could not be read.' } });
  });

  it('answers 404 for an unknown storyboard', async () => {
    store.readStoryboard.mockResolvedValue(null);
    expect(await json(UPDATE_BODY)).toEqual({ status: 404, data: { error: 'No such storyboard.' } });
    expect(store.readVersion).not.toHaveBeenCalled();
  });
});
