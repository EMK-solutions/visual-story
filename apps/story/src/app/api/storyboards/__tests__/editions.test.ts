import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { GET as getOne, PUT as putOne } from '../[id]/route';
import { GET as getEstimate } from '../[id]/estimate/route';
import { GET as getEditions, POST as postEdition } from '../[id]/editions/route';
import { PATCH as patchEdition } from '../[id]/editions/[editionId]/route';
import { DELETE as deleteVersions, POST as postVersion } from '../[id]/versions/route';
import { POST as postStoryboard } from '../route';

const BASE = 'http://localhost/api/storyboards';
let root = '';
let id = '';
const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) }) as never;
const request = (url: string, method = 'GET', body?: unknown) => new NextRequest(`${BASE}${url}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const read = async (response: Response) => ({ status: response.status, data: (await response.json()) as { error?: string; doc: StoryboardDoc; editionId: string; editions: { id: string; name: string }[] } });

const make = async (body: unknown) => read(await postEdition(request(`/${id}/editions`, 'POST', body), ctx({ id })));
const VERTICAL = { name: 'Vertical', from: 'e1', shape: '9:16', start: 'empty', look: 'shared' };
const editOf = ({ name, settings, scenes, notes, approvals }: StoryboardDoc) => ({ name, settings, scenes, notes, approvals });

beforeEach(async () => {
  root = mkdtempSync(path.join(os.tmpdir(), 'edition-routes-'));
  vi.stubEnv('NODE_ENV', 'development');
  vi.spyOn(process, 'cwd').mockReturnValue(root);
  id = (await read(await postStoryboard(request('', 'POST', { name: 'Plain' })))).data.doc.id;
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

describe('the variants of a storyboard', () => {
  it('are made, read by id and listed with each', async () => {
    const made = await make(VERTICAL);
    expect(made).toMatchObject({ status: 201, data: { editionId: 'e2', doc: { settings: { format: { shape: '9:16' } } } } });
    const first = await read(await getOne(request(`/${id}`), ctx({ id })));
    expect(first.data).toMatchObject({ editionId: 'e1', editions: [{ name: 'Original' }, { name: 'Vertical' }], doc: { settings: { format: { shape: '16:9' } } } });
    expect((await read(await getOne(request(`/${id}?edition=e2`), ctx({ id })))).data.editionId).toBe('e2');
  });

  it('are listed with how many scenes are out of date', async () => {
    await make(VERTICAL);
    const listed = await read(await getEditions(request(`/${id}/editions`), ctx({ id })));
    expect(listed).toMatchObject({ status: 200, data: { editions: [{ id: 'e1', outdated: null }, { id: 'e2', outdated: null }] } });
    expect((await getEditions(request('/X/editions'), ctx({ id: 'X' }))).status).toBe(400);
    expect((await getEditions(request('/none-1a2b3c/editions'), ctx({ id: 'none-1a2b3c' }))).status).toBe(404);
  });

  it('take a save only when it is said which one', async () => {
    const { doc } = (await make(VERTICAL)).data;
    const edit = { ...editOf(doc), name: 'Renamed' };
    const unnamed = await read(await putOne(request(`/${id}`, 'PUT', edit), ctx({ id })));
    expect(unnamed).toMatchObject({ status: 400, data: { error: expect.stringContaining('several variants') } });
    expect((await putOne(request(`/${id}?edition=e2`, 'PUT', edit), ctx({ id }))).status).toBe(200);
    expect((await read(await getOne(request(`/${id}?edition=e1`), ctx({ id })))).data.doc).toMatchObject({ name: 'Renamed', settings: { format: { shape: '16:9' } } });
  });

  it('answer 400 for a bad id and 404 for one that is not there', async () => {
    expect((await getOne(request(`/${id}?edition=x`), ctx({ id }))).status).toBe(400);
    expect((await getOne(request(`/${id}?edition=e9`), ctx({ id }))).status).toBe(404);
    expect((await getEstimate(request(`/${id}/estimate?edition=e9`), ctx({ id }))).status).toBe(404);
    expect((await postVersion(request(`/${id}/versions?edition=x`, 'POST', {}), ctx({ id }))).status).toBe(400);
  });

  it('are renamed and archived, but never the last one', async () => {
    const patch = async (editionId: string, body: unknown) => read(await patchEdition(request(`/${id}/editions/${editionId}`, 'PATCH', body), ctx({ id, editionId })));
    await make(VERTICAL);
    expect((await patch('e2', { name: ' Phone ' })).data.editions[1]?.name).toBe('Phone');
    expect((await patch('e2', { name: '' })).status).toBe(400);
    expect((await patch('e1', { isArchived: true })).status).toBe(200);
    expect(await patch('e2', { isArchived: true })).toMatchObject({ status: 409, data: { error: expect.stringContaining('only variant') } });
    expect((await patch('nope', { name: 'X' })).status).toBe(400);
  });

  it('take a look of their own and the shared one again', async () => {
    const patch = async (body: unknown) => read(await patchEdition(request(`/${id}/editions/e2`, 'PATCH', body), ctx({ id, editionId: 'e2' })));
    await make(VERTICAL);
    expect((await patch({ hasOwnLook: true })).data.editions[1]).toMatchObject({ hasOwnLook: true, look: { style: { presetId: 'business' } } });
    expect((await patch({ hasOwnLook: false })).data.editions[1]).toMatchObject({ hasOwnLook: false });
    expect((await patch({ hasOwnLook: 'yes' })).status).toBe(400);
    const { look: _look, ...without } = VERTICAL;
    expect((await make(without)).status).toBe(400);
  });

  it('refuse a body that is not valid, and a copy without key frames in words for the author', async () => {
    expect((await make({ ...VERTICAL, shape: '4:5' })).status).toBe(400);
    expect(await make({ ...VERTICAL, shape: '16:9', start: 'copy' })).toMatchObject({ status: 400, data: { error: '"Original" has no key frames to start with.' } });
  });
});

describe('DELETE versions', () => {
  const version = { mode: 'storyboard', input: { schema: 1, made: 'model', format: 'v3', script: { segments: ['One.'] } }, answer: '{}', project: null, costUsd: null, seconds: 1 };
  const remove = async (query: string, of = id) => read(await deleteVersions(request(`/${of}/versions${query}`, 'DELETE'), ctx({ id: of })));

  it('empties the variant named and leaves the others', async () => {
    await make(VERTICAL);
    for (const edition of ['e1', 'e2']) expect((await postVersion(request(`/${id}/versions?edition=${edition}`, 'POST', version), ctx({ id }))).status).toBe(201);
    expect(await remove('?edition=e1&newest=v1')).toMatchObject({ status: 200, data: { doc: { versions: [], currentVersionId: null } } });
    expect((await read(await getOne(request(`/${id}?edition=e2`), ctx({ id })))).data.doc.versions).toMatchObject([{ id: 'v2' }]);
  });

  it('answers 400, 404 and 409 with a sentence', async () => {
    await postVersion(request(`/${id}/versions`, 'POST', version), ctx({ id }));
    expect((await remove('?edition=e1')).status).toBe(400);
    expect((await remove('?edition=x&newest=v1')).status).toBe(400);
    expect((await remove('?newest=v1', 'X')).status).toBe(400);
    expect((await remove('?newest=v1', 'none-1a2b3c')).status).toBe(404);
    expect((await remove('?edition=e9&newest=v1')).status).toBe(404);
    expect(await remove('?newest=v7')).toMatchObject({ status: 409, data: { error: expect.stringContaining('nothing was deleted') } });
  });

  it('needs an account on a hosted site', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await deleteVersions(request(`/${id}/versions?newest=v1`, 'DELETE'), ctx({ id }))).status).toBe(401);
  });
});
