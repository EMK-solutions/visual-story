import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inventedProject } from '@/lib/__tests__/invented-project';
import { ModelError } from '@/lib/server/models/types';
import { POST } from '../route';

const mocks = vi.hoisted(() => ({ vision: vi.fn(), found: vi.fn(), compile: vi.fn() }));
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
vi.mock('@/lib/server/models', async () => ({
  ModelError: (await import('@/lib/server/models/types')).ModelError,
  costOf: () => 0.25,
  resolveChoice: () => ({ provider: 'openai', model: 'gpt-6.2-sol' }),
}));

const ANSWER = { verdict: 'good', summary: 'Fine.', issues: [] };
const images = [{ label: 'key 1', pngBase64: 'AAAA' }];
const post = (body: unknown) => POST(new NextRequest('http://localhost/api/judge', { method: 'POST', body: JSON.stringify(body) }));
const request = { patternId: 'GAL-TST-01', versionId: 'a', provider: 'openai', model: 'gpt-6.2-sol', images };

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  mocks.vision.mockReset().mockResolvedValue(JSON.stringify(ANSWER));
  mocks.found.mockReset().mockResolvedValue({ entry: {}, version: {} });
  mocks.compile.mockReset().mockResolvedValue({ ok: true, project: inventedProject() });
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

  it('turns a model failure into its status', async () => {
    mocks.vision.mockRejectedValue(new ModelError('rate-limit', 'slow down'));
    const response = await post(request);
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ kind: 'rate-limit' });
  });
});
