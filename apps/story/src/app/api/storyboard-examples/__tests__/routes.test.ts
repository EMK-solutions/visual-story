import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as getList } from '../route';
import { GET as getOne } from '../[id]/route';

const lib = vi.hoisted(() => ({ listExamples: vi.fn(), readExample: vi.fn() }));
vi.mock('@/lib/server/storyboard-examples', () => lib);

const request = () => new NextRequest('http://localhost/api/storyboard-examples');
const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
const example = { id: 'a-b', title: 'A', hasScenes: false };

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  Object.values(lib).forEach((fn) => fn.mockReset());
});
afterEach(() => vi.unstubAllEnvs());

describe('/api/storyboard-examples', () => {
  it('lists', async () => {
    lib.listExamples.mockResolvedValue([example]);
    const response = await getList();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ examples: [example] });
  });

  it('answers 500 with a fixed sentence', async () => {
    lib.listExamples.mockRejectedValue(new Error('EACCES /secret/path'));
    const response = await getList();
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'The examples could not be read.' });
  });

  it('needs an account outside development', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await getList()).status).toBe(401);
    expect((await getOne(request(), ctx('a-b'))).status).toBe(401);
    expect(lib.listExamples).not.toHaveBeenCalled();
  });
});

describe('/api/storyboard-examples/[id]', () => {
  it('reads one', async () => {
    lib.readExample.mockResolvedValue({ ...example, text: 'Hi.' });
    const response = await getOne(request(), ctx('a-b'));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ example: { ...example, text: 'Hi.' } });
  });

  it('refuses a bad id without reading', async () => {
    expect((await getOne(request(), ctx('..%2Fx'))).status).toBe(400);
    expect(lib.readExample).not.toHaveBeenCalled();
  });

  it('is 404 when there is none, 500 with a fixed sentence on failure', async () => {
    lib.readExample.mockResolvedValueOnce(null);
    expect((await getOne(request(), ctx('nope'))).status).toBe(404);
    lib.readExample.mockRejectedValueOnce(new Error('boom /x'));
    const response = await getOne(request(), ctx('nope'));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'The example could not be read.' });
  });
});
