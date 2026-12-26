import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inventedProject } from '@/lib/__tests__/invented-project';
import { ModelError } from '@/lib/server/models/types';
import { UsageError } from '@/lib/server/usage/usage-meter';
import { POST } from '../route';

const mocks = vi.hoisted(() => ({ vision: vi.fn(), found: vi.fn(), compile: vi.fn(), readVersion: vi.fn() }));
vi.mock('@/lib/server/judge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/server/judge')>()),
  visionFor: (_choice: unknown, usage: { calls: number; inputTokens: number; outputTokens: number }) => async (...args: unknown[]) => {
    usage.calls += 1;
    usage.inputTokens += 1_000_000;
    usage.outputTokens += 100_000;
    return mocks.vision(...args);
  },
}));
vi.mock('@/lib/server/gallery', () => ({ findVersion: mocks.found, compileVersion: mocks.compile }));
vi.mock('@/lib/server/storyboards', () => ({ readVersion: mocks.readVersion }));
vi.mock('@/lib/server/models', async () => ({
  ModelError: (await import('@/lib/server/models/types')).ModelError,
  costOf: () => 0.25,
  resolveChoice: () => ({ provider: 'openai', model: 'gpt-6.2-sol' }),
}));

const ANSWER = { verdict: 'good', summary: 'Fine.', issues: [] };
const images = [{ label: 'key 1', pngBase64: 'AAAA' }];
const post = (body: unknown) => POST(new NextRequest('http://localhost/api/judge', { method: 'POST', body: JSON.stringify(body) }));
const request = { patternId: 'GAL-TST-01', versionId: 'a', provider: 'openai', model: 'gpt-6.2-sol', images };
const storyboardRequest = { storyboardId: 'parcel-1a2b3c', versionId: 'v1', provider: 'openai', model: 'gpt-6.2-sol', images };

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  mocks.vision.mockReset().mockResolvedValue(JSON.stringify(ANSWER));
  mocks.found.mockReset().mockResolvedValue({ entry: {}, version: {} });
  mocks.compile.mockReset().mockResolvedValue({ ok: true, project: inventedProject() });
  mocks.readVersion.mockReset().mockResolvedValue({ version: {}, answer: null, project: inventedProject(), prompt: null });
});
afterEach(() => vi.unstubAllEnvs());

describe('POST /api/judge', () => {
  it('answers 404 outside development and calls no model', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await post(request)).status).toBe(404);
    expect(mocks.vision).not.toHaveBeenCalled();
  });

  it('rejects a body that does not fit', async () => {
    expect((await post({ ...request, images: [] })).status).toBe(400);
    expect((await post({ ...request, provider: 'ollama' })).status).toBe(400);
  });

  it('rejects an image whose label is no still of the story', async () => {
    expect((await post({ ...request, images: [{ label: 'key 9', pngBase64: 'AAAA' }] })).status).toBe(400);
    expect(mocks.vision).not.toHaveBeenCalled();
  });

  it('answers 404 for an unknown version', async () => {
    mocks.found.mockResolvedValue(null);
    expect((await post(request)).status).toBe(404);
  });

  it('returns the validated answer with model, cost and calls, and sends the prompt and images to the model', async () => {
    const response = await post(request);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ answer: ANSWER, provider: 'openai', model: 'gpt-6.2-sol', costUsd: 0.25, calls: 1 });
    const [prompt, sent] = mocks.vision.mock.calls[0] as [string, unknown];
    expect(prompt).toContain('Judging a story');
    expect(prompt).toContain('key 1');
    expect(sent).toEqual(images);
  });

  it('retries an invalid answer once', async () => {
    mocks.vision.mockResolvedValueOnce('nope').mockResolvedValueOnce(JSON.stringify(ANSWER));
    const response = await post(request);
    expect(response.status).toBe(200);
    expect((await response.json()).calls).toBe(2);
  });

  it('answers 402 when the credits do not allow a second answer', async () => {
    mocks.vision.mockResolvedValueOnce('nope').mockRejectedValueOnce(new UsageError('limit', 'You have 5 left.'));
    const response = await post(request);
    expect([response.status, await response.json()]).toEqual([402, { error: 'You have 5 left.', kind: 'limit' }]);
  });

  it('turns a model failure into its status', async () => {
    mocks.vision.mockRejectedValue(new ModelError('rate-limit', 'slow down'));
    const response = await post(request);
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ kind: 'rate-limit' });
  });
});

describe('POST /api/judge with a storyboard version', () => {
  it('judges the stored project with no expected style', async () => {
    const response = await post(storyboardRequest);
    expect(response.status).toBe(200);
    expect(mocks.readVersion).toHaveBeenCalledWith('parcel-1a2b3c', 'v1');
    expect(mocks.found).not.toHaveBeenCalled();
    const [prompt] = mocks.vision.mock.calls[0] as [string];
    expect(prompt).not.toContain('## Expected style');
  });

  it('answers 404 for an unknown storyboard or version', async () => {
    mocks.readVersion.mockResolvedValue(null);
    const response = await post(storyboardRequest);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'No such storyboard or version.' });
  });

  it('answers 422 for a version without a project and calls no model', async () => {
    mocks.readVersion.mockResolvedValue({ version: {}, answer: null, project: null, prompt: null });
    const response = await post(storyboardRequest);
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: 'This version has no project.' });
    expect(mocks.vision).not.toHaveBeenCalled();
  });

  it('answers 500 with a fixed sentence when the version cannot be read', async () => {
    mocks.readVersion.mockRejectedValue(new Error('disk'));
    const response = await post(storyboardRequest);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'The version could not be read.' });
  });

  it('rejects a body with both ids, a version id that is no storyboard version, and an unknown still', async () => {
    expect((await post({ ...storyboardRequest, patternId: 'GAL-TST-01' })).status).toBe(400);
    expect((await post({ ...storyboardRequest, versionId: 'key-1' })).status).toBe(400);
    expect((await post({ ...storyboardRequest, images: [{ label: 'key 9', pngBase64: 'AAAA' }] })).status).toBe(400);
    expect(mocks.vision).not.toHaveBeenCalled();
  });
});
