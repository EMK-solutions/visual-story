import { KEY_FRAMES_FIXTURES, assembleKeyFrames } from '@visual-flow/story-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_STORYBOARD_SETTINGS, type StoryboardEdit } from '@/lib/storyboard-doc';
import { createScenes, createStoryboard, createVersion, fetchEstimates, fetchPresetTexts, fetchScenesEstimate, readStoryboard, readVersion, restoreStoryboardVersion, saveStoryboard, updateVersion } from '../studio-api';
import { DOC_ID, ORIGINAL, fakeApi, jsonResponse, runResponse, storedDoc } from './fake-api';

const edit: StoryboardEdit = { name: 'Q3 review', settings: DEFAULT_STORYBOARD_SETTINGS, scenes: [], notes: [], approvals: [] };
const PUT = `PUT /api/storyboards/${DOC_ID}`;

afterEach(() => vi.unstubAllGlobals());

describe('fetchPresetTexts', () => {
  it('turns CRLF line ends of the preset texts into LF', async () => {
    const preset = (id: string) => ({ id, title: 'T', description: 'D', text: 'One\r\nTwo' });
    fakeApi({ 'GET /api/storyboard-presets': () => jsonResponse({ styles: [preset('business')], paces: [preset('by-content')] }) });
    const texts = await fetchPresetTexts();
    expect(texts.styles[0]?.text).toBe('One\nTwo');
    expect(texts.paces[0]?.text).toBe('One\nTwo');
  });
});

describe('saveStoryboard', () => {
  it('returns the parsed doc on 200 and sends PUT with the edit as JSON', async () => {
    const api = fakeApi({ [PUT]: () => jsonResponse({ doc: storedDoc() }) });
    const result = await saveStoryboard(DOC_ID, 'e1', edit);
    expect(result).toEqual({ kind: 'ok', doc: storedDoc() });
    const init = api.calls[0]?.init;
    expect(init?.method).toBe('PUT');
    expect(init?.body).toBe(JSON.stringify(edit));
  });

  it('is refused with the route text on 400', async () => {
    fakeApi({ [PUT]: () => jsonResponse({ error: 'The storyboard is not valid.' }, 400) });
    expect(await saveStoryboard(DOC_ID, 'e1', edit)).toEqual({ kind: 'refused', message: 'The storyboard is not valid.' });
  });

  it('is missing on 404', async () => {
    fakeApi({ [PUT]: () => jsonResponse({ error: 'No such storyboard.' }, 404) });
    expect(await saveStoryboard(DOC_ID, 'e1', edit)).toEqual({ kind: 'missing' });
  });

  it('fails on 500 with the route text', async () => {
    fakeApi({ [PUT]: () => jsonResponse({ error: 'The storyboard could not be saved.' }, 500) });
    expect(await saveStoryboard(DOC_ID, 'e1', edit)).toEqual({ kind: 'failed', message: 'The storyboard could not be saved.' });
  });

  it('says of a 4xx that nothing was written', async () => {
    fakeApi({ [PUT]: () => jsonResponse({ error: 'Log in first.' }, 401) });
    expect(await saveStoryboard(DOC_ID, 'e1', edit)).toEqual({ kind: 'failed', message: 'Log in first.', isNotWritten: true });
  });

  it('is a conflict on 409 with the parts, and failed on a 409 without them', async () => {
    fakeApi({ [PUT]: () => jsonResponse({ error: 'The storyboard was changed outside this page.', parts: ['name'] }, 409) });
    expect(await saveStoryboard(DOC_ID, 'e1', edit)).toEqual({ kind: 'conflict', parts: ['name'] });
    fakeApi({ [PUT]: () => jsonResponse({ error: 'Something else.' }, 409) });
    expect(await saveStoryboard(DOC_ID, 'e1', edit)).toEqual({ kind: 'failed', message: 'Something else.', isNotWritten: true });
  });

  it('fails without a connection', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    expect(await saveStoryboard(DOC_ID, 'e1', edit)).toEqual({ kind: 'failed', message: 'No connection to the app. Your changes are kept here.' });
  });

  it('fails when the answer is not a storyboard', async () => {
    fakeApi({ [PUT]: () => jsonResponse({ doc: { id: 'x' } }) });
    expect(await saveStoryboard(DOC_ID, 'e1', edit)).toEqual({ kind: 'failed', message: 'The saved storyboard could not be read back.' });
  });

  it('asks for keepalive only when asked and the body is short', async () => {
    const api = fakeApi({ [PUT]: () => jsonResponse({ doc: storedDoc() }) });
    await saveStoryboard(DOC_ID, 'e1', edit);
    await saveStoryboard(DOC_ID, 'e1', edit, { keepalive: true });
    const long = { ...edit, scenes: [{ id: 'scene-1', title: '', shows: '', speech: 'x'.repeat(70_000) }] };
    await saveStoryboard(DOC_ID, 'e1', long, { keepalive: true });
    expect(api.calls.map((call) => call.init?.keepalive === true)).toEqual([false, true, false]);
  });
});

describe('readStoryboard', () => {
  it('is null on 404', async () => {
    fakeApi({});
    expect(await readStoryboard(DOC_ID, null)).toBeNull();
  });

  it('throws when the doc does not pass the schema', async () => {
    fakeApi({ [`GET /api/storyboards/${DOC_ID}`]: () => jsonResponse({ doc: { id: 'x' } }) });
    await expect(readStoryboard(DOC_ID, null)).rejects.toThrow('The storyboard could not be read.');
  });

  it('returns the doc', async () => {
    fakeApi({ [`GET /api/storyboards/${DOC_ID}`]: () => jsonResponse({ doc: storedDoc() }) });
    expect(await readStoryboard(DOC_ID, null)).toEqual({ doc: storedDoc(), editionId: 'e1', editions: [ORIGINAL] });
  });
});

describe('createStoryboard', () => {
  it('posts an empty body for a blank name, the name otherwise', async () => {
    const api = fakeApi({ 'POST /api/storyboards': () => jsonResponse({ doc: storedDoc() }, 201) });
    await createStoryboard('  ');
    await createStoryboard('Q3');
    expect(api.calls.map((call) => call.body)).toEqual([{}, { name: 'Q3' }]);
  });
});

const ESTIMATE = {
  mode: 'animated',
  model: { provider: 'openai', id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
  basis: 'measured',
  costUsd: { one: 0.04, most: 0.13 },
  seconds: { one: 29, most: 86 },
  basisNote: 'A note.',
};
const ESTIMATES = { problem: null, segments: 4, estimates: { animated: ESTIMATE, 'key-frames': { ...ESTIMATE, mode: 'key-frames', basis: 'not-measured', costUsd: null, seconds: null, basisNote: null } } };

describe('fetchEstimates', () => {
  it('parses an answer', async () => {
    const api = fakeApi({ [`GET /api/storyboards/${DOC_ID}/estimate`]: () => jsonResponse(ESTIMATES) });
    expect((await fetchEstimates(DOC_ID, 'e1')).segments).toBe(4);
    expect(api.calls[0]?.init?.cache).toBe('no-store');
  });

  it('throws the route text on 404', async () => {
    fakeApi({ [`GET /api/storyboards/${DOC_ID}/estimate`]: () => jsonResponse({ error: 'No such storyboard.' }, 404) });
    await expect(fetchEstimates(DOC_ID, 'e1')).rejects.toThrow('No such storyboard.');
  });

  it('throws when the body is not an estimate', async () => {
    fakeApi({ [`GET /api/storyboards/${DOC_ID}/estimate`]: () => jsonResponse({ nope: true }) });
    await expect(fetchEstimates(DOC_ID, 'e1')).rejects.toThrow('The estimate could not be read.');
  });
});

describe('fetchScenesEstimate', () => {
  const GET = `GET /api/storyboards/${DOC_ID}/estimate`;
  const ANSWER = { problem: null, segments: 2, estimate: { ...ESTIMATE, mode: 'key-frames' } };

  it('names the scenes and the base, and leaves the base out for a first run', async () => {
    const api = fakeApi({ [GET]: () => jsonResponse(ANSWER) });
    expect(await fetchScenesEstimate(DOC_ID, 'e1', ['scene-a', 'scene-b'], 'v3')).toEqual(ANSWER);
    await fetchScenesEstimate(DOC_ID, 'e1', ['scene-a'], null);
    expect(api.calls.map((call) => call.url)).toEqual([`/api/storyboards/${DOC_ID}/estimate?scenes=scene-a,scene-b&base=v3&edition=e1`, `/api/storyboards/${DOC_ID}/estimate?scenes=scene-a&edition=e1`]);
  });

  it('encodes the ids', async () => {
    const api = fakeApi({ [GET]: () => jsonResponse(ANSWER) });
    await fetchScenesEstimate(DOC_ID, 'e1', ['a&b', 'c,d'], 'v 1');
    expect(api.calls[0]?.url).toBe(`/api/storyboards/${DOC_ID}/estimate?scenes=a%26b,c%2Cd&base=v%201&edition=e1`);
  });

  it('reads a refusal, and throws the sentence of the route or its own', async () => {
    const refused = { problem: 'Tick it too.', segments: 0, estimate: null };
    fakeApi({ [GET]: () => jsonResponse(refused) });
    expect(await fetchScenesEstimate(DOC_ID, 'e1', ['scene-a'], 'v1')).toEqual(refused);
    fakeApi({ [GET]: () => jsonResponse({ error: 'No such version.' }, 404) });
    await expect(fetchScenesEstimate(DOC_ID, 'e1', ['scene-a'], 'v9')).rejects.toThrow('No such version.');
    fakeApi({ [GET]: () => jsonResponse(ESTIMATES) });
    await expect(fetchScenesEstimate(DOC_ID, 'e1', ['scene-a'], 'v1')).rejects.toThrow('The estimate could not be read.');
  });
});

describe('a rejected fetch', () => {
  it('says there is no connection for the estimate and for a version', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(fetchEstimates(DOC_ID, 'e1')).rejects.toThrow('No connection to the app.');
    await expect(readVersion(DOC_ID, 'v1')).rejects.toThrow('No connection to the app.');
  });
});

describe('createVersion', () => {
  const POST = 'POST /api/storyboard-agent';
  const created = (saved: unknown) => ({ ok: true, done: true, mode: 'key-frames', attempts: [{ seconds: 3, answerChars: 10, faults: [] }], project: null, projectAttempt: 1, model: 'gpt-6.2-sol', costUsd: null, seconds: 3, saved });

  it('posts exactly the mode and the id and parses a saved answer', async () => {
    const doc = storedDoc();
    const version = doc.versions[0];
    const api = fakeApi({ [POST]: () => jsonResponse(created({ doc, version })) });
    const response = await createVersion(DOC_ID, 'e1', 'key-frames');
    expect(api.calls[0]?.init?.method).toBe('POST');
    expect(api.calls[0]?.body).toEqual({ mode: 'key-frames', storyboardId: DOC_ID, editionId: 'e1', stream: true });
    expect(response.saved?.version.id).toBe('v1');
  });

  it('says there is no connection', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(createVersion(DOC_ID, 'e1', 'animated')).rejects.toThrow('No connection to the app. Nothing was made.');
  });

  it('throws the route sentence on 409', async () => {
    fakeApi({ [POST]: () => jsonResponse({ error: 'This storyboard has the most versions it can keep.' }, 409) });
    await expect(createVersion(DOC_ID, 'e1', 'key-frames')).rejects.toThrow('This storyboard has the most versions it can keep.');
  });

  it('reads a run in lines and reports each answer', async () => {
    const doc = storedDoc();
    fakeApi({
      [POST]: () =>
        runResponse([
          { type: 'start' },
          { type: 'answer', number: 1, most: 3, faults: 2 },
          { type: 'answer', number: 2, most: 3, faults: 0 },
          { type: 'result', result: created({ doc, version: doc.versions[0] }) },
        ]),
    });
    const onAnswer = vi.fn();
    const response = await createVersion(DOC_ID, 'e1', 'key-frames', onAnswer);
    expect(response.saved?.version.id).toBe('v1');
    expect(response.notApplied).toEqual([]);
    expect(onAnswer.mock.calls).toEqual([[{ number: 1, most: 3, faults: 2 }], [{ number: 2, most: 3, faults: 0 }]]);
  });

  it('refuses a result line that is not a response', async () => {
    fakeApi({ [POST]: () => runResponse([{ type: 'start' }, { type: 'result', result: { nope: true } }]) });
    await expect(createVersion(DOC_ID, 'e1', 'key-frames')).rejects.toThrow('The answer of the run could not be read.');
  });

  it('refuses a saved doc that is not one', async () => {
    fakeApi({ [POST]: () => jsonResponse(created({ doc: { nope: true } })) });
    await expect(createVersion(DOC_ID, 'e1', 'key-frames')).rejects.toThrow('The answer of the run could not be read.');
  });

  it('reads a response without notApplied as []', async () => {
    fakeApi({ [POST]: () => jsonResponse(created(null)) });
    expect((await createVersion(DOC_ID, 'e1', 'key-frames')).notApplied).toEqual([]);
  });
});

describe('createScenes', () => {
  const POST = 'POST /api/storyboard-agent';
  const answer = { ok: false, done: false, mode: 'key-frames', attempts: [], project: null, projectAttempt: null, model: 'gpt-6.2-sol', costUsd: null, seconds: 3, saved: null };

  it.each([['key-frames', 'v3'], ['key-frames', null], ['animated', 'v3']] as const)('posts exactly the mode, the scenes and the version they are based on (%s, %s)', async (mode, basedOn) => {
    const api = fakeApi({ [POST]: () => jsonResponse(answer) });
    await createScenes(DOC_ID, 'e1', { mode, sceneIds: ['scene-b', 'scene-a'], basedOn });
    expect(api.calls.map((call) => call.body)).toEqual([{ mode, storyboardId: DOC_ID, editionId: 'e1', sceneIds: ['scene-b', 'scene-a'], basedOn, stream: true }]);
  });

  it('reads the base in the answer and reports each checked answer', async () => {
    fakeApi({ [POST]: () => runResponse([{ type: 'start' }, { type: 'answer', number: 1, most: 3, faults: 0 }, { type: 'result', result: { ...answer, basedOn: 'v3' } }]) });
    const onAnswer = vi.fn();
    expect((await createScenes(DOC_ID, 'e1', { mode: 'key-frames', sceneIds: ['scene-a'], basedOn: 'v3' }, onAnswer)).basedOn).toBe('v3');
    expect(onAnswer.mock.calls).toEqual([[{ number: 1, most: 3, faults: 0 }]]);
  });

  it('refuses an answer that cannot be read, and throws the sentence of the route', async () => {
    fakeApi({ [POST]: () => jsonResponse({ nope: true }) });
    await expect(createScenes(DOC_ID, 'e1', { mode: 'key-frames', sceneIds: ['scene-a'], basedOn: null })).rejects.toThrow('The answer of the run could not be read.');
    fakeApi({ [POST]: () => jsonResponse({ error: 'This storyboard has key frames by now. Reload the page.' }, 400) });
    await expect(createScenes(DOC_ID, 'e1', { mode: 'key-frames', sceneIds: ['scene-a'], basedOn: null })).rejects.toThrow('This storyboard has key frames by now. Reload the page.');
  });
});

describe('updateVersion', () => {
  const POST = 'POST /api/storyboard-agent';
  const updated = { ok: false, done: false, mode: 'update', basedOn: 'v1', fixed: { frames: [], approved: [], keyVisuals: [] }, notApplied: [{ noteId: 'n-v1-story', partly: true, reason: 'Only half.' }], attempts: [], project: null, projectAttempt: null, model: 'gpt-6.2-sol', costUsd: null, seconds: 3, saved: null };

  it('posts exactly the update mode, the id and the version it starts from, and parses an update answer', async () => {
    const api = fakeApi({ [POST]: () => jsonResponse(updated) });
    const response = await updateVersion(DOC_ID, 'e1', 'v1');
    expect(api.calls[0]?.init?.method).toBe('POST');
    expect(api.calls[0]?.body).toEqual({ mode: 'update', storyboardId: DOC_ID, editionId: 'e1', basedOn: 'v1', stream: true });
    expect(response.mode).toBe('update');
    expect(response.basedOn).toBe('v1');
    expect(response.notApplied).toEqual([{ noteId: 'n-v1-story', partly: true, reason: 'Only half.' }]);
  });

  it('reports the answers of a run in lines', async () => {
    fakeApi({ [POST]: () => runResponse([{ type: 'start' }, { type: 'answer', number: 1, most: 3, faults: 0 }, { type: 'result', result: updated }]) });
    const onAnswer = vi.fn();
    expect((await updateVersion(DOC_ID, 'e1', 'v1', onAnswer)).basedOn).toBe('v1');
    expect(onAnswer.mock.calls).toEqual([[{ number: 1, most: 3, faults: 0 }]]);
  });

  it('throws the route sentence on 400', async () => {
    fakeApi({ [POST]: () => jsonResponse({ error: 'Version v1 has no notes: write a note first.' }, 400) });
    await expect(updateVersion(DOC_ID, 'e1', 'v1')).rejects.toThrow('Version v1 has no notes: write a note first.');
  });
});

describe('readVersion', () => {
  const GET = `GET /api/storyboards/${DOC_ID}/versions/v1`;
  const { parcel } = KEY_FRAMES_FIXTURES;
  const project = () => JSON.parse(JSON.stringify(assembleKeyFrames(parcel.answer, parcel.segments, 'parcel').project)) as unknown;

  it('returns the version, the answer and a validated project', async () => {
    const stored = storedDoc().versions[0];
    fakeApi({ [GET]: () => jsonResponse({ version: stored, answer: '{}', project: project(), prompt: null }) });
    const read = await readVersion(DOC_ID, 'v1');
    expect(read.version.id).toBe('v1');
    expect(read.answer).toBe('{}');
    expect(read.project?.story.snapshots.length).toBeGreaterThan(0);
  });

  it('gives a null project as null', async () => {
    fakeApi({ [GET]: () => jsonResponse({ version: storedDoc().versions[0], answer: '{}', project: null, prompt: null }) });
    expect((await readVersion(DOC_ID, 'v1')).project).toBeNull();
  });

  it('refuses a project that is not one', async () => {
    fakeApi({ [GET]: () => jsonResponse({ version: storedDoc().versions[0], answer: '{}', project: { nope: 1 }, prompt: null }) });
    await expect(readVersion(DOC_ID, 'v1')).rejects.toThrow('The version could not be read.');
  });

  it('throws the route text on 404', async () => {
    fakeApi({ [GET]: () => jsonResponse({ error: 'No such version.' }, 404) });
    await expect(readVersion(DOC_ID, 'v1')).rejects.toThrow('No such version.');
  });
});

describe('restoreStoryboardVersion', () => {
  const POST = `POST /api/storyboards/${DOC_ID}/restore`;

  it('posts exactly the version id and parses the answered doc', async () => {
    const api = fakeApi({ [POST]: () => jsonResponse({ doc: storedDoc() }) });
    expect(await restoreStoryboardVersion(DOC_ID, 'v1')).toEqual(storedDoc());
    expect(api.calls).toHaveLength(1);
    expect(api.calls[0]?.init?.method).toBe('POST');
    expect(api.calls[0]?.body).toEqual({ versionId: 'v1' });
  });

  it('throws the route sentence on 404', async () => {
    fakeApi({ [POST]: () => jsonResponse({ error: 'No such version.' }, 404) });
    await expect(restoreStoryboardVersion(DOC_ID, 'v1')).rejects.toThrow('No such version.');
  });

  it('says there is no connection', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(restoreStoryboardVersion(DOC_ID, 'v1')).rejects.toThrow('No connection to the app.');
  });

  it('refuses an answer that is no doc', async () => {
    fakeApi({ [POST]: () => jsonResponse({ doc: { id: 'x' } }) });
    await expect(restoreStoryboardVersion(DOC_ID, 'v1')).rejects.toThrow('The storyboard could not be read.');
  });
});
