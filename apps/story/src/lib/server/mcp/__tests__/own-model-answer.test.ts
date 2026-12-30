import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DRAFT_SCENES, KEY_FRAMES_SCENES_FIXTURE } from '@visual-flow/story-core';
import { PARCEL_V1 } from '@/components/create/__tests__/parcel-versions';
import * as store from '@/lib/server/storyboards';
import { MAX_VERSIONS } from '@/lib/storyboard-doc';
import { versionKind } from '@/lib/version-kind';
import { ownRoundStore } from '../own-rounds';
import { connectMcp, useTempStudio, type McpAnswer, type McpTestClient } from './mcp-client';
import { addHallScene, HALL_ANSWER, HALL_SCENE, keepParcel, makeParcelStory, NO_HINT_ANSWER, PARCEL_ANSWER } from './parcel-story';

const mocks = vi.hoisted(() => ({ createChat: vi.fn() }));
vi.mock('@/lib/server/models', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/server/models')>()), createChat: mocks.createChat }));
vi.mock('@/lib/server/storyboards', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/server/storyboards')>();
  return { ...actual, addVersion: vi.fn(actual.addVersion), openEdition: vi.fn(actual.openEdition) };
});

const CHANGED = 'The storyboard has changed since you read the request. Call get_own_model_request again from part 1, with the same fields, and write a new answer.';
const NOT_JSON = ['Here is your storyboard.', 'Here it is again.', 'And once more.'];
/** The answer without the hint of p2, as another text each time. */
const FAULTY = [NO_HINT_ANSWER, `${NO_HINT_ANSWER} `, `${NO_HINT_ANSWER}  `];
const HALL = { sceneIds: [HALL_SCENE] };

useTempStudio();

let mcp: McpTestClient;
let id = '';
beforeEach(async () => {
  mocks.createChat.mockReset();
  mcp = await connectMcp();
  id = (await makeParcelStory()).id;
});
afterEach(async () => {
  await mcp.close();
  expect(mocks.createChat).not.toHaveBeenCalled();
});

type Fields = Record<string, unknown>;
const request = (more: Fields = {}): Promise<McpAnswer> => mcp.call('get_own_model_request', { storyboardId: id, mode: 'key-frames', ...more });
const submit = (answer: string, more: Fields = {}): Promise<McpAnswer> =>
  mcp.call('submit_own_model_answer', { storyboardId: id, mode: 'key-frames', answer, model: 'Opus 5.6', ...more });
async function submitAll(answers: readonly string[]): Promise<McpAnswer[]> {
  const replies: McpAnswer[] = [];
  for (const answer of answers) replies.push(await submit(answer));
  return replies;
}

const versions = async () => (await store.readStoryboard(id))?.versions ?? [];
async function storedAnswer(versionId: string): Promise<Record<string, Fields[]>> {
  const kept = await store.readVersion(id, versionId);
  if (kept === null) throw new Error(`no ${versionId}`);
  return JSON.parse(kept.answer ?? '') as Record<string, Fields[]>;
}
/** The key frames with these ids, as a version stores them. */
const framesOf = async (versionId: string, ids: readonly string[]) => (await storedAnswer(versionId)).snapshots?.filter((frame) => ids.includes(String(frame.id)));
/** One word, so that the number of segments stays. */
const changeWord = () => store.editStoryboard(id, ({ scenes }) => ({ scenes: scenes.map((scene) => ({ ...scene, speech: scene.speech.replace('Every order', 'Each order') })) }));

describe('the answers of the whole script', () => {
  it('asks for a correction, then keeps the good answer', async () => {
    await request();
    const first = await submit(NO_HINT_ANSWER);
    expect(first.data).toEqual({ storyboardId: id, state: 'correct it', answer: 1, most: 3, faults: 1, next: expect.stringContaining('Key frame "p2" has no "hint"') });
    expect(await versions()).toEqual([]);

    const { data } = await submit(PARCEL_ANSWER);
    expect(data).toMatchObject({ storyboardId: id, state: 'done', versionId: 'v1', answers: 2, faultsLeft: 0 });
    expect(data.link).toMatch(new RegExp(`^http://localhost:3001/create.*${id}.*step=4`));
    expect(data).not.toHaveProperty('credits');
    expect(await versions()).toMatchObject([{ id: 'v1', input: { made: 'agent', model: { id: 'Opus 5.6' }, run: { attempts: 2 } } }]);

    expect((await submit(NO_HINT_ANSWER)).data).toMatchObject({ state: 'correct it', answer: 1 });
  });

  it('says a fault of many elements once, with all their ids', async () => {
    const answer = JSON.parse(PARCEL_ANSWER) as { snapshots: Array<{ states?: Record<string, object> }> };
    const box = (x: number) => ({ x, y: 300, width: 300, height: 300 });
    /** A free picture whose boxes have no opacity. */
    const free = { id: 'p1', title: 'The warehouse', states: { title: box(100), warehouse: box(900) } };
    const snapshots = answer.snapshots.map((shot, index) => (index === 0 ? free : shot));
    await request();
    const { data } = await submit(JSON.stringify({ ...answer, snapshots }));
    expect(data.state).toBe('correct it');
    expect(data.faults).toBeGreaterThanOrEqual(2);
    expect(data.next).toContain('(<id>: title, warehouse)');
    expect(String(data.next).match(/opacity: /g)).toHaveLength(1);
  });

  it('keeps a good first answer', async () => {
    await request();
    expect((await submit(PARCEL_ANSWER)).data).toMatchObject({ state: 'done', versionId: 'v1', answers: 1, faultsLeft: 0 });
  });

  it('keeps the third faulty answer and says its faults', async () => {
    await request();
    const replies = await submitAll(FAULTY);
    expect(replies.map(({ data }) => data.state)).toEqual(['correct it', 'correct it', 'done']);
    expect(replies[2]?.data).toMatchObject({ versionId: 'v1', answers: 3, faultsLeft: 1, faults: [expect.stringContaining('"p2"')] });
  });

  it('keeps nothing of three answers that are not JSON', async () => {
    await request();
    const last = (await submitAll(NOT_JSON)).at(-1);
    expect(last).toMatchObject({ isError: false, data: { state: 'nothing kept', answers: 3, faultsLeft: 1 } });
    expect(last?.data).not.toHaveProperty('link');
    expect(await versions()).toEqual([]);
    expect((await submit(NOT_JSON[0] ?? '')).data).toMatchObject({ state: 'correct it', answer: 1 });
  });

  it('counts the same answer twice in a row once', async () => {
    await request();
    const [first, again] = await submitAll([NO_HINT_ANSWER, NO_HINT_ANSWER]);
    expect(first?.data.answer).toBe(1);
    expect(again?.data).toEqual(first?.data);
    expect((await submit(PARCEL_ANSWER)).data).toMatchObject({ state: 'done', answers: 2 });
  });

  it('links the variant when there are several', async () => {
    await store.createEdition(id, { name: 'Tall', from: 'e1', shape: '9:16', start: 'empty', look: 'shared' });
    expect((await submit(PARCEL_ANSWER)).text).toContain('Give editionId: e1');
    expect((await submit(PARCEL_ANSWER, { editionId: 'e1' })).data.link).toContain('e1');
  });
});

describe('the last answer sent again, because its reply got lost', () => {
  it('gets the same reply and is not kept twice', async () => {
    await request();
    await submit(NO_HINT_ANSWER);
    const reply = await submit(PARCEL_ANSWER);
    expect(reply.data).toMatchObject({ state: 'done', versionId: 'v1', answers: 2 });
    await changeWord();
    for (let time = 1; time <= 2; time += 1) expect(await submit(PARCEL_ANSWER)).toEqual(reply);
    expect(await versions()).toHaveLength(1);
  });

  it('is kept once when both calls come at once', async () => {
    await request();
    const [one, other] = await Promise.all([submit(PARCEL_ANSWER), submit(PARCEL_ANSWER)]);
    expect(one?.data).toMatchObject({ state: 'done', versionId: 'v1' });
    expect(other).toEqual(one);
    expect(await versions()).toHaveLength(1);
  });

  it('gets the same reply when nothing was kept', async () => {
    const reply = (await submitAll(NOT_JSON)).at(-1);
    expect(reply?.data.state).toBe('nothing kept');
    expect(await submit(NOT_JSON[2] ?? '')).toEqual(reply);
  });

  it('gets the same reply for chosen scenes, whose version is the current one by then', async () => {
    await keepParcel(id);
    await addHallScene(id);
    await request(HALL);
    const reply = await submit(HALL_ANSWER, HALL);
    expect(reply.data).toMatchObject({ state: 'done', versionId: 'v2' });
    expect(await submit(HALL_ANSWER, HALL)).toEqual(reply);
    expect(await versions()).toHaveLength(2);
  });

  it('gets the same reply also after a later part was read again', async () => {
    await request();
    const reply = await submit(PARCEL_ANSWER);
    await request({ part: 2 });
    expect(await submit(PARCEL_ANSWER)).toEqual(reply);
    expect(await versions()).toHaveLength(1);
  });

  it('starts a new run when part 1 was read again', async () => {
    await request();
    await submit(PARCEL_ANSWER);
    await request();
    expect((await submit(PARCEL_ANSWER)).data).toMatchObject({ state: 'done', versionId: 'v2', answers: 1 });
  });
});

describe('the request that an answer belongs to', () => {
  it('may be unknown: the answer counts as the first one', async () => {
    expect((await submit(NO_HINT_ANSWER)).data).toMatchObject({ state: 'correct it', answer: 1 });
    expect((await submit(PARCEL_ANSWER)).data).toMatchObject({ state: 'done', answers: 2 });
  });

  it('starts the answers again when part 1 is read again, not with a later part', async () => {
    await request();
    await submit(FAULTY[0] ?? '');
    await request({ part: 2 });
    expect((await submit(FAULTY[1] ?? '')).data.answer).toBe(2);
    await request();
    expect((await submit(FAULTY[2] ?? '')).data.answer).toBe(1);
  });

  it('is out of date when a word of the script changed', async () => {
    await request();
    await changeWord();
    // The same call again is refused too, however often.
    for (let time = 1; time <= 3; time += 1) expect(await submit(PARCEL_ANSWER)).toMatchObject({ isError: true, text: CHANGED });
    expect(await versions()).toEqual([]);
    await request();
    expect((await submit(PARCEL_ANSWER)).data).toMatchObject({ state: 'done', versionId: 'v1', answers: 1 });
  });
});

describe('the answer for chosen scenes', () => {
  it('is out of date when it was a first run and there is a version by now', async () => {
    const first = { sceneIds: ['scene-1'] };
    await request(first);
    await keepParcel(id);
    for (let time = 1; time <= 2; time += 1) expect(await submit(PARCEL_ANSWER, first)).toMatchObject({ isError: true, text: CHANGED });
    expect(await versions()).toHaveLength(1);
  });

  it('is out of date when its base was deleted', async () => {
    await keepParcel(id);
    await addHallScene(id);
    await request(HALL);
    await store.deleteVersions(id, 'v1');
    for (let time = 1; time <= 2; time += 1) expect(await submit(HALL_ANSWER, HALL)).toMatchObject({ isError: true, text: CHANGED });
    // A base that the call names itself is refused by its name.
    expect((await submit(HALL_ANSWER, { ...HALL, baseVersionId: 'v1' })).text).toBe('No such version.');
    expect(await versions()).toEqual([]);
  });

  it('is kept with the other key frames unchanged', async () => {
    await keepParcel(id);
    await addHallScene(id);
    await request(HALL);
    const { data } = await submit(HALL_ANSWER, HALL);
    expect(data).toMatchObject({ state: 'done', versionId: 'v2', faultsLeft: 0 });
    expect(data).not.toHaveProperty('basedOn');
    expect(data).not.toHaveProperty('note');
    expect((await versions())[1]).toMatchObject({ mode: 'scenes', basedOn: 'v1', kept: { scenes: ['warehouse', 'delivery'] } });
    const kept = ['p1', 'p2', 'p4'];
    expect(await framesOf('v2', kept)).toEqual(await framesOf('v1', kept));
    expect((await storedAnswer('v2')).snapshots).toHaveLength((KEY_FRAMES_SCENES_FIXTURE.answer.snapshots as unknown[]).length);
  });

  it('stays on its base when another version is current by then', async () => {
    await keepParcel(id);
    await addHallScene(id);
    await request(HALL);
    const base = await store.readVersion(id, 'v1');
    if (base === null) throw new Error('no v1');
    const { mode, input, costUsd, seconds } = base.version;
    await store.addVersion(id, { mode, input, costUsd, seconds, answer: JSON.stringify({ scenes: [] }), project: null });
    expect((await store.readStoryboard(id))?.currentVersionId).toBe('v2');

    // The correction stays on it too.
    expect((await submit('Not JSON.', HALL)).data).toMatchObject({ state: 'correct it', answer: 1 });
    expect((await submit(HALL_ANSWER, HALL)).data).toMatchObject({
      state: 'done',
      versionId: 'v3',
      answers: 2,
      basedOn: 'v1',
      note: 'Built on v1, not on v2, which was current. What only v2 holds is not in it.',
    });
    expect((await versions())[2]).toMatchObject({ basedOn: 'v1' });
  });

  it('names no base when all scenes were made', async () => {
    await keepParcel(id);
    const all = { sceneIds: ['scene-1', 'scene-2'] };
    await request(all);
    await keepParcel(id);
    const { data } = await submit(PARCEL_ANSWER, all);
    expect(data).toMatchObject({ state: 'done', versionId: 'v3' });
    expect(data).not.toHaveProperty('basedOn');
  });

  it('is kept for an animated draft too', async () => {
    const animated = { mode: 'animated' };
    await request(animated);
    expect((await submit(JSON.stringify(DRAFT_SCENES.base.answer), animated)).data).toMatchObject({ state: 'done', versionId: 'v1' });
    await addHallScene(id);
    await request({ ...animated, ...HALL });
    expect((await submit(JSON.stringify(DRAFT_SCENES.changes), { ...animated, ...HALL })).data).toMatchObject({ state: 'done', versionId: 'v2', faultsLeft: 0 });
    const made = (await versions())[1];
    if (made === undefined) throw new Error('no v2');
    expect(made).toMatchObject({ mode: 'scenes', basedOn: 'v1' });
    expect(versionKind(made)).toBe('animated');
    const kept = ['p1', 'p2', 'p4'];
    expect(await framesOf('v2', kept)).toEqual(await framesOf('v1', kept));
    // Four tool calls on a draft take longer than 5 seconds on a busy computer.
  }, 20_000);
});

describe('an answer that cannot be taken', () => {
  it('can be sent again as the same round when the store failed', async () => {
    await request();
    await submit(NO_HINT_ANSWER);
    vi.mocked(store.addVersion).mockRejectedValueOnce(new Error('disk full'));
    expect(await submit(PARCEL_ANSWER)).toMatchObject({ isError: true, text: 'The storyboard version could not be saved.' });
    expect(await versions()).toEqual([]);
    expect((await submit(PARCEL_ANSWER)).data).toMatchObject({ state: 'done', versionId: 'v1', answers: 2 });
  });

  it('can be sent again as the same round when another server was faster', async () => {
    await request();
    const write = vi.spyOn(ownRoundStore(), 'write').mockResolvedValueOnce(false);
    expect(await submit(NO_HINT_ANSWER)).toMatchObject({ isError: true, text: 'Another call with the same fields was just being handled. Send it again.' });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    write.mockRejectedValueOnce(new Error('no answer'));
    expect((await submit(NO_HINT_ANSWER)).isError).toBe(true);
    expect((await submit(NO_HINT_ANSWER)).data).toMatchObject({ state: 'correct it', answer: 1 });
  });

  it.each([
    ['fails', () => Promise.reject(new Error('no answer'))],
    ['comes too late', () => Promise.resolve(false)],
  ])('is no fault when the version is kept and the write after it %s', async (_name, write) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await request();
    vi.spyOn(ownRoundStore(), 'write').mockImplementationOnce(write);
    expect(await submit(PARCEL_ANSWER)).toMatchObject({ isError: false, data: { state: 'done', versionId: 'v1' } });
    expect(log).toHaveBeenCalledTimes(1);
    expect(await versions()).toHaveLength(1);
  });

  it('is refused when the storyboard can keep no more versions', async () => {
    const view = await store.openEdition(id);
    if (view === null) throw new Error('no storyboard');
    const full = { ...view, doc: { ...view.doc, versions: Array.from({ length: MAX_VERSIONS }, (_, index) => ({ ...PARCEL_V1, id: `v${index + 1}` })) } };
    // The tool opens it twice: for the variant, and for the run.
    vi.mocked(store.openEdition).mockResolvedValueOnce(full).mockResolvedValueOnce(full);
    expect(await submit(PARCEL_ANSWER)).toMatchObject({ isError: true, text: expect.stringContaining(`This storyboard has ${MAX_VERSIONS} versions`) });
  });

  it('names the field that is wrong', async () => {
    expect(await submit('x')).toMatchObject({ isError: true, text: expect.stringContaining('answer') });
    expect(await submit(PARCEL_ANSWER, { model: 'x'.repeat(81) })).toMatchObject({ isError: true, text: expect.stringContaining('model') });
    expect(await versions()).toEqual([]);
  });
});
