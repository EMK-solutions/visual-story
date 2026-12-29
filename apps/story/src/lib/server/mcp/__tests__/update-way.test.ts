import { DRAFT_UPDATE, KEY_FRAMES_FIXTURES, KEY_FRAMES_UPDATE_FIXTURE } from '@visual-flow/story-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as store from '@/lib/server/storyboards';
import { checkV3Value } from '@/lib/server/v3-story';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { addNote as putNote, withNote } from '@/lib/storyboard-notes';
import { versionKind } from '@/lib/version-kind';
import { connectMcp, useTempStudio, type McpAnswer, type McpTestClient } from './mcp-client';
import { keepParcel, makeParcelStory } from './parcel-story';

/** Notes written, frames approved and the notes carried out, all through the tools (P3): by the harness's own model and by our server's. */

const mocks = vi.hoisted(() => ({ createChat: vi.fn(), chat: vi.fn(), after: vi.fn() }));
vi.mock('@/lib/server/models', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/server/models')>()), createChat: mocks.createChat }));
/** Outside of a request of Next.js the real one throws. */
vi.mock('next/server', async (importOriginal) => ({ ...(await importOriginal<typeof import('next/server')>()), after: mocks.after }));

type Fields = Record<string, unknown>;

const { parcel } = KEY_FRAMES_FIXTURES;
const CHANGED = 'The storyboard has changed since you read the request. Call get_own_model_request again from part 1, with the same fields, and write a new answer.';
const TRUCK = 'Show a truck instead of the house.';
const GREEN = 'Make the parcel green.';
const REASON = 'The parcel is in the approved key frame 1.2, so its colour stays as it is.';
/** The changes that carry out the first note, and say why the second one is not. */
const CHANGES = JSON.stringify(KEY_FRAMES_UPDATE_FIXTURE.changes);
/** The parcel turned green, which changes the approved frame p2. */
const GREEN_PARCEL = JSON.stringify({
  elements: (parcel.answer.elements as Fields[]).filter(({ id }) => id === 'parcel').map((element) => ({ ...element, tone: 'positive' })),
  notApplied: [],
});
const UPDATE = { mode: 'update' };

/** Whole ways through several tools: on a busy computer one takes longer than the 5 seconds a test has. */
vi.setConfig({ testTimeout: 20_000 });
useTempStudio();

let mcp: McpTestClient;
let id = '';
beforeEach(async () => {
  vi.stubEnv('OPENAI_API_KEY', 'test-key');
  vi.stubEnv('STORY_MODEL_PROVIDER', 'openai');
  mocks.chat.mockReset();
  mocks.after.mockReset();
  mocks.createChat.mockReset().mockReturnValue({ chat: mocks.chat, usage: { calls: 1, inputTokens: 1000, outputTokens: 1000, cachedInputTokens: 0 } });
  mcp = await connectMcp();
  id = (await makeParcelStory()).id;
});
afterEach(() => mcp.close());

const call = (name: string, more: Fields = {}): Promise<McpAnswer> => mcp.call(name, { storyboardId: id, ...more });
async function done(name: string, more: Fields = {}): Promise<Fields> {
  const { isError, text, data } = await call(name, more);
  if (isError) throw new Error(`${name}: ${text}`);
  return data;
}
const request = (more: Fields = {}) => call('get_own_model_request', { ...UPDATE, ...more });
const submit = (answer: string, more: Fields = {}) => call('submit_own_model_answer', { ...UPDATE, answer, model: 'Opus 5.6', ...more });

/** The whole request, its parts joined. */
async function wholeRequest(more: Fields = {}): Promise<string> {
  let whole = '';
  for (let part = 1; ; part += 1) {
    const { isError, text } = await request({ ...more, part });
    if (isError) throw new Error(text);
    whole += /----- part \d+ of \d+ -----\n([\s\S]*)\n----- end of part/.exec(text)?.[1] ?? '';
    if (text.endsWith('Now write the answer.')) return whole;
  }
}

const readDoc = async () => {
  const doc = await store.readStoryboard(id);
  if (doc === null) throw new Error('no storyboard');
  return doc;
};
const addNote = (text: string, place: Fields = { scope: 'story' }, versionId = 'v1') => done('add_notes', { versionId, notes: [{ ...place, text }] });

/** v1 with both notes and two approved frames. The tools write no note on a key visual, but old storyboards have them. */
async function reviewedParcel(): Promise<{ truck: string; green: string }> {
  await keepParcel(id);
  const { added } = await addNote(TRUCK, { scope: 'frame', target: 'p3' });
  await done('approve_frames', { versionId: 'v1', frameIds: ['p1', 'p2'] });
  const visual = { scope: 'key-visual', target: 'parcel' } as const;
  await store.editStoryboard(id, ({ notes }) => ({ notes: withNote(notes, 'v1', visual, GREEN, new Date()) }));
  const green = (await readDoc()).notes.find(({ scope }) => scope === 'key-visual')?.id ?? '';
  return { truck: (added as string[])[0] ?? '', green };
}

/** v1 as an animated draft. */
async function keepDraft(): Promise<void> {
  const { project } = checkV3Value(DRAFT_UPDATE.answer, DRAFT_UPDATE.segments, 'v3-story', { requirePanelTypes: false });
  const input = { schema: 1 as const, made: 'model' as const, format: 'v3' as const, script: { segments: DRAFT_UPDATE.segments.map(({ text }) => text) } };
  const kept = await store.addVersion(id, { mode: 'animated', input, costUsd: null, seconds: 1, answer: JSON.stringify(DRAFT_UPDATE.answer), project });
  expect(kept.kind).toBe('ok');
}

/** Two notes on parts of p3 on v1, which no tool writes: the fixture answer changes the house and leaves the parcel. */
async function notesOnParts(): Promise<void> {
  await keepParcel(id);
  const onPart = (notes: StoryboardDoc['notes'], noteId: string, part: string): StoryboardDoc['notes'] =>
    putNote(notes, { id: noteId, versionId: 'v1', reach: { scope: 'frame', target: 'p3' }, on: { frameId: 'p3', part: { kind: 'element', id: part } }, text: TRUCK }, new Date());
  await store.editStoryboard(id, ({ notes }) => ({ notes: onPart(onPart(notes, 'n-house', 'house'), 'n-parcel', 'parcel') }));
}
const ALL_LISTED_DONE = JSON.stringify({ ...KEY_FRAMES_UPDATE_FIXTURE.changes, notApplied: [] });
const TO_CHECK = { state: 'done', notesToCheck: [{ noteId: 'n-parcel', note: TRUCK }], check: expect.stringContaining('with the person') };

describe('an update by the own model', () => {
  afterEach(() => expect(mocks.createChat).not.toHaveBeenCalled());

  it('gives the storyboard so far and the notes, and keeps the changes as a new version', async () => {
    const { green } = await reviewedParcel();
    const text = await wholeRequest();
    expect(text.match(/^===== .* =====$/gm)).toEqual([
      '===== GUIDE =====',
      '===== REQUEST =====',
      '===== THE STORYBOARD SO FAR, AS YOUR OWN EARLIER ANSWER =====',
      '===== REQUEST =====',
      '===== HOW TO SEND YOUR ANSWER =====',
    ]);
    expect(text).toContain(TRUCK);
    expect(text).toContain(GREEN);

    const { data } = await submit(CHANGES);
    expect(data).toMatchObject({ state: 'done', versionId: 'v2', answers: 1, faultsLeft: 0, link: expect.stringContaining('step=4') });
    expect(data.notApplied).toEqual([{ noteId: green, partly: false, reason: REASON, note: GREEN }]);
    expect(data).not.toHaveProperty('basedOn');
    const doc = await readDoc();
    expect(doc).toMatchObject({ currentVersionId: 'v2', versions: [{ id: 'v1' }, { id: 'v2', mode: 'update', basedOn: 'v1' }] });
    expect(doc.notes.map(({ versionId }) => versionId)).toEqual(['v1', 'v1']);
    expect(doc.approvals.filter(({ versionId }) => versionId === 'v2').map(({ frameId }) => frameId)).toEqual(['p1', 'p2']);
  });

  it('says that all notes were carried out, and names the scenes whose script changed', async () => {
    await keepParcel(id);
    await addNote(TRUCK, { scope: 'frame', target: 'p3' });
    await store.editStoryboard(id, ({ scenes }) => ({ scenes: scenes.map((scene, index) => (index === 1 ? { ...scene, speech: scene.speech.replace('It travels', 'It drives') } : scene)) }));
    await request();
    const { data } = await submit(JSON.stringify({ ...KEY_FRAMES_UPDATE_FIXTURE.changes, notApplied: [] }));
    const changed = { scenes: [{ sceneId: 'scene-2', changed: ['words'] }], next: expect.stringContaining('mode key-frames, their ids as sceneIds, baseVersionId v2') };
    expect(data).toMatchObject({ state: 'done', versionId: 'v2', carriedOut: 'All notes were carried out.', scriptChanged: changed });
    expect((await done('get_version')).scriptChanged).toMatchObject(changed);
  });

  it('names a note whose part came back unchanged, and does not say that all were carried out', async () => {
    await notesOnParts();
    await request();
    const { data } = await submit(ALL_LISTED_DONE);
    expect(data).toMatchObject(TO_CHECK);
    expect(data).not.toHaveProperty('carriedOut');
  });

  it('asks for a correction when an approved frame changed, then keeps the good answer', async () => {
    await reviewedParcel();
    await request();
    expect((await submit(GREEN_PARCEL)).data).toMatchObject({ state: 'correct it', answer: 1, next: expect.stringContaining('Key frame "p2" (1.2) is fixed') });
    expect((await readDoc()).versions).toHaveLength(1);
    expect((await submit(CHANGES)).data).toMatchObject({ state: 'done', versionId: 'v2', answers: 2 });
  });

  it('keeps nothing when nothing changed, and gives the reason for every note', async () => {
    const { truck, green } = await reviewedParcel();
    await request();
    const notApplied = [
      { note: 'N1', partly: false, reason: 'A truck does not fit the road.' },
      { note: 'N2', partly: false, reason: REASON },
    ];
    const { data } = await submit(JSON.stringify({ notApplied }));
    expect(data).toMatchObject({ state: 'nothing kept', answers: 1, faultsLeft: 0 });
    expect(data.notApplied).toEqual([
      { noteId: truck, partly: false, reason: 'A truck does not fit the road.', note: TRUCK },
      { noteId: green, partly: false, reason: REASON, note: GREEN },
    ]);
    expect(data).not.toHaveProperty('link');
    expect((await readDoc()).versions).toHaveLength(1);
  });

  it('makes a draft of a draft', async () => {
    await keepDraft();
    await addNote('Let it come in more slowly.', { scope: 'frame', target: 'p3' });
    await request();
    expect((await submit(JSON.stringify(DRAFT_UPDATE.goodChanges))).data).toMatchObject({ state: 'done', versionId: 'v2', faultsLeft: 0 });
    const made = (await readDoc()).versions[1];
    if (made === undefined) throw new Error('no v2');
    expect(made).toMatchObject({ mode: 'update', basedOn: 'v1' });
    expect(versionKind(made)).toBe('animated');
  });

  it('is out of date when a note was written meanwhile', async () => {
    await reviewedParcel();
    await request();
    await addNote('Calmer.');
    for (let time = 1; time <= 2; time += 1) expect(await submit(CHANGES)).toMatchObject({ isError: true, text: CHANGED });
    expect(await request({ part: 2 })).toMatchObject({ isError: true, text: CHANGED });
    expect((await readDoc()).versions).toHaveLength(1);
  });

  it('stays on its version when another one is current by then, and says so', async () => {
    await reviewedParcel();
    await request();
    await keepParcel(id);
    expect((await readDoc()).currentVersionId).toBe('v2');
    expect((await request({ part: 2 })).isError).toBe(false);
    expect((await submit(GREEN_PARCEL)).data).toMatchObject({ state: 'correct it', answer: 1 });
    expect((await submit(CHANGES)).data).toMatchObject({
      state: 'done',
      versionId: 'v3',
      answers: 2,
      basedOn: 'v1',
      note: 'Built on v1, not on v2, which was current. What only v2 holds is not in it.',
    });
    expect((await readDoc()).versions[2]).toMatchObject({ mode: 'update', basedOn: 'v1' });
  });

  it('updates an earlier version that is named', async () => {
    await reviewedParcel();
    await keepParcel(id);
    expect((await request()).text).toBe('Version v2 has no notes: write a note first.');
    const named = { baseVersionId: 'v1' };
    expect(await wholeRequest(named)).toContain(TRUCK);
    expect((await submit(CHANGES, named)).data).toMatchObject({ state: 'done', versionId: 'v3', basedOn: 'v1' });
  });

  it('gives the same reply again when it got lost, and keeps one version', async () => {
    await reviewedParcel();
    await request();
    const reply = await submit(CHANGES);
    expect(reply.data).toMatchObject({ state: 'done', versionId: 'v2' });
    // v2 is current and has no notes: checked again, the answer would be refused.
    expect(await submit(CHANGES)).toEqual(reply);
    expect((await readDoc()).versions).toHaveLength(2);
  });
});

describe("an update by our server's model", () => {
  const ended = async (runId: unknown) => (await call('get_generation', { runId })).data;

  it('is kept, with the words of the note that was not carried out', async () => {
    const { green } = await reviewedParcel();
    mocks.chat.mockResolvedValueOnce(CHANGES);
    const { runId } = await done('start_generation', UPDATE);
    expect(mocks.after.mock.calls).toEqual([[expect.any(Promise)]]);
    const data = await ended(runId);
    expect(data).toMatchObject({ state: 'done', versionId: 'v2', faultsLeft: 0, link: expect.stringContaining('step=4') });
    expect(data.notApplied).toEqual([{ noteId: green, partly: false, reason: REASON, note: GREEN }]);
    expect((await readDoc()).versions[1]).toMatchObject({ mode: 'update', basedOn: 'v1', input: { made: 'model' } });
    expect(data).not.toHaveProperty('carriedOut');
    expect(data).not.toHaveProperty('scriptChanged');
  });

  it('names a note whose part came back unchanged', async () => {
    await notesOnParts();
    mocks.chat.mockResolvedValueOnce(ALL_LISTED_DONE);
    const { runId } = await done('start_generation', UPDATE);
    const data = await ended(runId);
    expect(data).toMatchObject(TO_CHECK);
    expect(data).not.toHaveProperty('carriedOut');
  });

  it('gives the words of the notes also when nothing was kept', async () => {
    await keepParcel(id);
    await addNote('Calmer.');
    mocks.chat.mockResolvedValueOnce(JSON.stringify({ notApplied: [{ note: 'N1', partly: false, reason: 'It is calm.' }] }));
    const { runId } = await done('start_generation', UPDATE);
    const data = await ended(runId);
    expect(data).toMatchObject({ state: 'nothing kept', notApplied: [{ reason: 'It is calm.', note: 'Calmer.' }] });
    expect(data).not.toHaveProperty('link');
  });
});

describe('an update that is refused', () => {
  const refusals = async (more: Fields = {}): Promise<string[]> => {
    const replies = [await request(more), await submit(CHANGES, more), await call('start_generation', { ...UPDATE, ...more })];
    expect(replies.every(({ isError }) => isError)).toBe(true);
    expect(mocks.createChat).not.toHaveBeenCalled();
    return [...new Set(replies.map(({ text }) => text))];
  };

  it('without a version, without notes and with sceneIds', async () => {
    expect(await refusals()).toEqual(['The storyboard has no version to update yet. Make key frames first.']);
    await keepParcel(id);
    expect(await refusals()).toEqual(['Version v1 has no notes: write a note first.']);
    expect(await refusals({ sceneIds: ['scene-1'] })).toEqual(['sceneIds does not go with mode update: the notes say what changes.']);
    expect(await refusals({ baseVersionId: 'v7' })).toEqual(['No such version.']);
  });

  it('when every frame is approved, in words without the page', async () => {
    await keepParcel(id);
    await addNote('Calmer.');
    await done('approve_frames', { versionId: 'v1', frameIds: ['p1', 'p2', 'p3', 'p4'] });
    expect(await refusals()).toEqual(['No frame may change: every frame the notes reach is approved. Take an approval back first.']);
  });
});
