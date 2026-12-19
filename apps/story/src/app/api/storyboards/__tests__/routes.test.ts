import { NextRequest } from 'next/server';
import { beyondSlidesStory } from '@visual-flow/story-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_STORYBOARD_SETTINGS } from '@/lib/storyboard-doc';
import { GET as getList, POST as postCreate } from '../route';
import { GET as getOne, PUT as putOne } from '../[id]/route';
import { POST as postVersion } from '../[id]/versions/route';
import { GET as getVersion } from '../[id]/versions/[versionId]/route';

const store = vi.hoisted(() => ({
  listStoryboards: vi.fn(),
  createStoryboard: vi.fn(),
  readStoryboard: vi.fn(),
  updateStoryboard: vi.fn(),
  addVersion: vi.fn(),
  readVersion: vi.fn(),
}));
vi.mock('@/lib/server/storyboards', () => store);

const ID = 'q3-review-1a2b3c';
const input = { schema: 1, made: 'model', format: 'v3', script: { segments: ['One.'] } };
const edit = { name: 'N', settings: DEFAULT_STORYBOARD_SETTINGS, scenes: [], notes: [], currentVersionId: null };
const version = { mode: 'storyboard', input, answer: '{}', project: null, costUsd: null, seconds: 1 };

const request = (body?: unknown) => new NextRequest('http://localhost/api/storyboards', { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) }) as never;

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  Object.values(store).forEach((fn) => fn.mockReset());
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
    store.readStoryboard.mockResolvedValueOnce(null);
    expect((await getOne(request(), ctx({ id: ID }))).status).toBe(404);
    store.readStoryboard.mockResolvedValueOnce({ id: ID });
    const response = await getOne(request(), ctx({ id: ID }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ doc: { id: ID } });
  });

  it('PUT: 400 for a body with versions, 400 and 404 from the store, 200', async () => {
    expect((await putOne(request({ ...edit, versions: [] }), ctx({ id: ID }))).status).toBe(400);
    store.updateStoryboard.mockResolvedValueOnce({ kind: 'unknown-version' });
    expect((await putOne(request(edit), ctx({ id: ID }))).status).toBe(400);
    store.updateStoryboard.mockResolvedValueOnce({ kind: 'missing' });
    expect((await putOne(request(edit), ctx({ id: ID }))).status).toBe(404);
    store.updateStoryboard.mockResolvedValueOnce({ kind: 'ok', value: { id: ID } });
    const response = await putOne(request(edit), ctx({ id: ID }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ doc: { id: ID } });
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
});

describe('/api/storyboards/[id]/versions/[versionId]', () => {
  it('GET: 400 for bad ids, 404 for none, 200', async () => {
    expect((await getVersion(request(), ctx({ id: ID, versionId: 'x' }))).status).toBe(400);
    store.readVersion.mockResolvedValueOnce(null);
    expect((await getVersion(request(), ctx({ id: ID, versionId: 'v1' }))).status).toBe(404);
    store.readVersion.mockResolvedValueOnce({ version: { id: 'v1' }, answer: null, project: null, prompt: null });
    expect((await getVersion(request(), ctx({ id: ID, versionId: 'v1' }))).status).toBe(200);
  });
});

describe('every route', () => {
  it('answers 404 outside development', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const answers = await Promise.all([
      getList(),
      postCreate(request()),
      getOne(request(), ctx({ id: ID })),
      putOne(request(edit), ctx({ id: ID })),
      postVersion(request(version), ctx({ id: ID })),
      getVersion(request(), ctx({ id: ID, versionId: 'v1' })),
    ]);
    expect(answers.map((answer) => answer.status)).toEqual([404, 404, 404, 404, 404, 404]);
  });

  it('answers 500 with a fixed sentence, never the error text', async () => {
    const boom = new Error('EACCES: secret path C:\\private');
    store.listStoryboards.mockRejectedValue(boom);
    store.createStoryboard.mockRejectedValue(boom);
    store.readStoryboard.mockRejectedValue(boom);
    store.updateStoryboard.mockRejectedValue(boom);
    store.addVersion.mockRejectedValue(boom);
    store.readVersion.mockRejectedValue(boom);
    const answers = await Promise.all([
      getList(),
      postCreate(request()),
      getOne(request(), ctx({ id: ID })),
      putOne(request(edit), ctx({ id: ID })),
      postVersion(request(version), ctx({ id: ID })),
      getVersion(request(), ctx({ id: ID, versionId: 'v1' })),
    ]);
    for (const answer of answers) {
      expect(answer.status).toBe(500);
      expect(JSON.stringify(await answer.json())).not.toMatch(/EACCES|secret|private/);
    }
  });
});
