import { NextRequest } from 'next/server';
import { beyondSlidesStory } from '@visual-flow/story-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditionError } from '@/lib/server/edition-error';
import { SaveConflict } from '@/lib/server/save-conflict';
import { DEFAULT_STORYBOARD_SETTINGS } from '@/lib/storyboard-doc';
import { GET as getList, POST as postCreate } from '../route';
import { GET as getOne, PUT as putOne } from '../[id]/route';
import { POST as postRestore } from '../[id]/restore/route';
import { POST as postVersion } from '../[id]/versions/route';
import { GET as getVersion } from '../[id]/versions/[versionId]/route';

const store = vi.hoisted(() => ({
  listStoryboards: vi.fn(),
  createStoryboard: vi.fn(),
  openEdition: vi.fn(),
  storyboardTime: vi.fn(),
  updateStoryboard: vi.fn(),
  addVersion: vi.fn(),
  restoreVersion: vi.fn(),
  readStoredVersion: vi.fn(),
}));
vi.mock('@/lib/server/storyboards', () => store);

const ID = 'q3-review-1a2b3c';
const input = { schema: 1, made: 'model', format: 'v3', script: { segments: ['One.'] } };
const edit = { name: 'N', settings: DEFAULT_STORYBOARD_SETTINGS, scenes: [], notes: [], approvals: [] };
const version = { mode: 'storyboard', input, answer: '{}', project: null, costUsd: null, seconds: 1 };

const request = (body?: unknown) => new NextRequest('http://localhost/api/storyboards', { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) }) as never;

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  Object.values(store).forEach((fn) => fn.mockReset());
  store.storyboardTime.mockResolvedValue(null);
});
afterEach(() => vi.unstubAllEnvs());

describe('/api/storyboards', () => {
  it('lists', async () => {
    store.listStoryboards.mockResolvedValue([{ id: ID }]);
    const response = await getList();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ storyboards: [{ id: ID }] });
  });

  it('creates with 201, with the default name when there is no body', async () => {
    store.createStoryboard.mockResolvedValue({ id: ID });
    const response = await postCreate(request());
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ doc: { id: ID } });
    expect(store.createStoryboard).toHaveBeenCalledWith('Untitled storyboard');
    await postCreate(request({ name: '  Q3  ' }));
    expect(store.createStoryboard).toHaveBeenLastCalledWith('Q3');
  });

  it('refuses a name of 121 characters', async () => {
    expect((await postCreate(request({ name: 'x'.repeat(121) }))).status).toBe(400);
    expect(store.createStoryboard).not.toHaveBeenCalled();
  });
});

describe('/api/storyboards/[id]', () => {
  it('GET: 400 for a bad id, 404 for none, 200', async () => {
    expect((await getOne(request(), ctx({ id: '..%2Fx' }))).status).toBe(400);
    store.openEdition.mockResolvedValueOnce(null);
    expect((await getOne(request(), ctx({ id: ID }))).status).toBe(404);
    store.openEdition.mockResolvedValueOnce({ doc: { id: ID }, editionId: 'e1', editions: [] });
    const response = await getOne(request(), ctx({ id: ID }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ doc: { id: ID }, editionId: 'e1', editions: [] });
  });

  it('GET with since: says only whether the storyboard changed', async () => {
    const view = { doc: { id: ID, updatedAt: '2026-12-02T10:00:00.000Z' }, editionId: 'e1', editions: [] };
    store.openEdition.mockResolvedValue(view);
    const since = async (time: string) => (await getOne(new NextRequest(`http://localhost/api/storyboards/${ID}?edition=e1&since=${encodeURIComponent(time)}`), ctx({ id: ID }))).json();
    expect(await since('2026-12-02T10:00:00.000Z')).toEqual({ unchanged: true });
    expect(await since('2026-12-01T10:00:00.000Z')).toEqual(view);
    expect(await since('')).toEqual(view);
    store.openEdition.mockResolvedValue(null);
    expect((await getOne(new NextRequest(`http://localhost/api/storyboards/${ID}?since=x`), ctx({ id: ID }))).status).toBe(404);
  });

  it('GET with since: an equal time answers without the document', async () => {
    const at = '2026-12-02T10:00:00.000Z';
    store.storyboardTime.mockResolvedValue(at);
    const response = await getOne(new NextRequest(`http://localhost/api/storyboards/${ID}?since=${at}`), ctx({ id: ID }));
    expect(await response.json()).toEqual({ unchanged: true });
    expect(store.openEdition).not.toHaveBeenCalled();
  });

  it('GET with since: another time, or none that can be read, goes on to the document', async () => {
    const view = { doc: { id: ID, updatedAt: '2026-12-02T10:00:00.000Z' }, editionId: 'e1', editions: [] };
    store.openEdition.mockResolvedValue(view);
    const get = async () => (await getOne(new NextRequest(`http://localhost/api/storyboards/${ID}?since=2026-12-01T10:00:00.000Z`), ctx({ id: ID }))).json();
    store.storyboardTime.mockResolvedValueOnce(view.doc.updatedAt);
    expect(await get()).toEqual(view);
    store.storyboardTime.mockRejectedValueOnce(new Error('not read'));
    expect(await get()).toEqual(view);
    expect(store.openEdition).toHaveBeenCalledTimes(2);
  });

  it('GET without since: the time is not read', async () => {
    store.openEdition.mockResolvedValue({ doc: { id: ID }, editionId: 'e1', editions: [] });
    await getOne(request(), ctx({ id: ID }));
    expect(store.storyboardTime).not.toHaveBeenCalled();
  });

  it('GET with since: a wrong variant is refused when the time differs', async () => {
    store.storyboardTime.mockResolvedValue('2026-12-02T10:00:00.000Z');
    store.openEdition.mockRejectedValue(new EditionError('No such variant.', 404));
    const response = await getOne(new NextRequest(`http://localhost/api/storyboards/${ID}?edition=e9&since=x`), ctx({ id: ID }));
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'No such variant.' });
  });

  it('PUT: 400 for a body with versions or a current version, 404 from the store, 200', async () => {
    expect((await putOne(request({ ...edit, versions: [] }), ctx({ id: ID }))).status).toBe(400);
    expect((await putOne(request({ ...edit, currentVersionId: 'v1' }), ctx({ id: ID }))).status).toBe(400);
    expect((await putOne(request({ ...edit, currentVersionId: null }), ctx({ id: ID }))).status).toBe(400);
    expect(store.updateStoryboard).not.toHaveBeenCalled();
    store.updateStoryboard.mockResolvedValueOnce({ kind: 'missing' });
    expect((await putOne(request(edit), ctx({ id: ID }))).status).toBe(404);
    store.updateStoryboard.mockResolvedValueOnce({ kind: 'ok', value: { id: ID } });
    const response = await putOne(request(edit), ctx({ id: ID }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ doc: { id: ID } });
  });

  it('PUT: passes approvals to the store, and refuses an edit without them', async () => {
    const approvals = [{ versionId: 'v1', frameId: 'p1', at: '2026-12-19T10:00:00.000Z' }];
    store.updateStoryboard.mockResolvedValueOnce({ kind: 'ok', value: { id: ID } });
    expect((await putOne(request({ ...edit, approvals }), ctx({ id: ID }))).status).toBe(200);
    expect(store.updateStoryboard).toHaveBeenCalledWith(ID, expect.objectContaining({ approvals }), expect.any(Date), undefined);
    const withoutApprovals = { name: edit.name, settings: edit.settings, scenes: edit.scenes, notes: edit.notes };
    const refused = await putOne(request(withoutApprovals), ctx({ id: ID }));
    expect(refused.status).toBe(400);
    expect(await refused.json()).toEqual({ error: 'The storyboard is not valid.' });
    expect(store.updateStoryboard).toHaveBeenCalledTimes(1);
  });

  it('PUT: passes the base to the store, and answers a conflict with 409 and its parts only', async () => {
    const base = { name: 'Before', 'settings.model': null };
    store.updateStoryboard.mockRejectedValueOnce(new SaveConflict(['name', 'scene:scene-1']));
    const response = await putOne(request({ ...edit, base }), ctx({ id: ID }));
    expect(store.updateStoryboard).toHaveBeenCalledWith(ID, expect.objectContaining({ base }), expect.any(Date), undefined);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'The storyboard was changed outside this page.', parts: ['name', 'scene:scene-1'] });
  });

  it('PUT: passes unsure values to the store, and refuses more than five of a part or no lists', async () => {
    const unsure = { name: ['1', '2', null, '4', '5'] };
    store.updateStoryboard.mockResolvedValueOnce({ kind: 'ok', value: { id: ID } });
    expect((await putOne(request({ ...edit, base: {}, unsure }), ctx({ id: ID }))).status).toBe(200);
    expect(store.updateStoryboard).toHaveBeenCalledWith(ID, expect.objectContaining({ unsure }), expect.any(Date), undefined);
    for (const wrong of [{ name: [...unsure.name, '6'] }, { name: 'x' }, []]) expect((await putOne(request({ ...edit, base: {}, unsure: wrong }), ctx({ id: ID }))).status).toBe(400);
    expect(store.updateStoryboard).toHaveBeenCalledTimes(1);
  });

  it('PUT: refuses a base that is no object', async () => {
    for (const base of [null, 'name', ['name']]) expect((await putOne(request({ ...edit, base }), ctx({ id: ID }))).status).toBe(400);
    expect(store.updateStoryboard).not.toHaveBeenCalled();
  });
});

describe('/api/storyboards/[id]/restore', () => {
  it('400 for a bad id, a bad body or an extra field, without calling the store', async () => {
    expect((await postRestore(request({ versionId: 'v1' }), ctx({ id: '..%2Fx' }))).status).toBe(400);
    expect((await postRestore(request({ versionId: 'x' }), ctx({ id: ID }))).status).toBe(400);
    expect((await postRestore(request({ versionId: 'v1', name: 'N' }), ctx({ id: ID }))).status).toBe(400);
    expect((await postRestore(request(), ctx({ id: ID }))).status).toBe(400);
    expect(store.restoreVersion).not.toHaveBeenCalled();
  });

  it('404 with a fixed sentence for no storyboard and no version, 200 with the document', async () => {
    store.restoreVersion.mockResolvedValueOnce({ kind: 'missing' });
    expect((await postRestore(request({ versionId: 'v1' }), ctx({ id: ID }))).status).toBe(404);
    store.restoreVersion.mockResolvedValueOnce({ kind: 'unknown-version' });
    const none = await postRestore(request({ versionId: 'v9' }), ctx({ id: ID }));
    expect(none.status).toBe(404);
    expect((await none.json()).error).toBe('No such version.');
    store.restoreVersion.mockResolvedValueOnce({ kind: 'ok', value: { id: ID } });
    const response = await postRestore(request({ versionId: 'v1' }), ctx({ id: ID }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ doc: { id: ID } });
    expect(store.restoreVersion).toHaveBeenLastCalledWith(ID, 'v1');
  });
});

describe('/api/storyboards/[id]/versions', () => {
  it('refuses a project that is not a story, without calling the store', async () => {
    const response = await postVersion(request({ ...version, project: { nope: true } }), ctx({ id: ID }));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/^The project is not a valid story: /);
    expect(store.addVersion).not.toHaveBeenCalled();
  });

  it('refuses an update without basedOn', async () => {
    expect((await postVersion(request({ ...version, mode: 'update' }), ctx({ id: ID }))).status).toBe(400);
    expect(store.addVersion).not.toHaveBeenCalled();
  });

  it('answers 201 with doc and version, 404 and 400 from the store', async () => {
    store.addVersion.mockResolvedValueOnce({ kind: 'ok', value: { doc: { id: ID }, version: { id: 'v1' } } });
    const response = await postVersion(request({ ...version, project: beyondSlidesStory() }), ctx({ id: ID }));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ doc: { id: ID }, version: { id: 'v1' } });
    store.addVersion.mockResolvedValueOnce({ kind: 'missing' });
    expect((await postVersion(request(version), ctx({ id: ID }))).status).toBe(404);
    store.addVersion.mockResolvedValueOnce({ kind: 'unknown-version' });
    expect((await postVersion(request(version), ctx({ id: ID }))).status).toBe(400);
  });

  it('answers 400 with the sentence when the store refuses the project', async () => {
    store.addVersion.mockResolvedValueOnce({ kind: 'invalid-project', issue: 'story: Required' });
    const response = await postVersion(request(version), ctx({ id: ID }));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe('The project is not a valid story: story: Required');
  });

  it('answers 409 with a fixed sentence when the storyboard is full', async () => {
    store.addVersion.mockResolvedValueOnce({ kind: 'full' });
    const response = await postVersion(request(version), ctx({ id: ID }));
    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe('This storyboard has the most versions it can keep.');
  });
});

describe('/api/storyboards/[id]/versions/[versionId]', () => {
  it('GET: 400 for bad ids, 404 for none, 200', async () => {
    expect((await getVersion(request(), ctx({ id: ID, versionId: 'x' }))).status).toBe(400);
    store.readStoredVersion.mockResolvedValueOnce(null);
    expect((await getVersion(request(), ctx({ id: ID, versionId: 'v1' }))).status).toBe(404);
    store.readStoredVersion.mockResolvedValueOnce({ version: { id: 'v1' }, answer: null, project: null, prompt: null });
    expect((await getVersion(request(), ctx({ id: ID, versionId: 'v1' }))).status).toBe(200);
  });
});

describe('every route', () => {
  it('needs an account outside development', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const answers = await Promise.all([
      getList(),
      postCreate(request()),
      getOne(request(), ctx({ id: ID })),
      putOne(request(edit), ctx({ id: ID })),
      postVersion(request(version), ctx({ id: ID })),
      postRestore(request({ versionId: 'v1' }), ctx({ id: ID })),
      getVersion(request(), ctx({ id: ID, versionId: 'v1' })),
    ]);
    expect(answers.map((answer) => answer.status)).toEqual([401, 401, 401, 401, 401, 401, 401]);
  });

  it('answers 500 with a fixed sentence, never the error text', async () => {
    const boom = new Error('EACCES: secret path C:\\private');
    store.listStoryboards.mockRejectedValue(boom);
    store.createStoryboard.mockRejectedValue(boom);
    store.openEdition.mockRejectedValue(boom);
    store.updateStoryboard.mockRejectedValue(boom);
    store.addVersion.mockRejectedValue(boom);
    store.restoreVersion.mockRejectedValue(boom);
    store.readStoredVersion.mockRejectedValue(boom);
    const answers = await Promise.all([
      getList(),
      postCreate(request()),
      getOne(request(), ctx({ id: ID })),
      putOne(request(edit), ctx({ id: ID })),
      postVersion(request(version), ctx({ id: ID })),
      postRestore(request({ versionId: 'v1' }), ctx({ id: ID })),
      getVersion(request(), ctx({ id: ID, versionId: 'v1' })),
    ]);
    const sentences = [
      'The storyboards could not be read.',
      'The storyboard could not be saved.',
      'The storyboard could not be read.',
      'The storyboard could not be saved.',
      'The version could not be saved.',
      'The version could not be restored.',
      'The version could not be read.',
    ];
    for (const [index, answer] of answers.entries()) {
      expect(answer.status).toBe(500);
      const body = JSON.stringify(await answer.json());
      expect(body).not.toMatch(/EACCES|secret|private/);
      expect(body).toContain(sentences[index]);
    }
  });
});
