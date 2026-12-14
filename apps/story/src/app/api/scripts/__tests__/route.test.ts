import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '../route';

const store = vi.hoisted(() => ({ listScripts: vi.fn(), readScript: vi.fn(), writeScript: vi.fn() }));
vi.mock('@/lib/server/scripts-store', () => ({
  SCRIPT_NAME: /^[a-z0-9][a-z0-9-]{0,63}$/,
  LAB_FILE_KINDS: ['script', 'outline', 'spec', 'review', 'narration'],
  isLabFileKind: (value: string | null) => value !== null && ['script', 'outline', 'spec', 'review', 'narration'].includes(value),
  ...store,
}));

const post = (body: unknown) => POST(new NextRequest('http://localhost/api/scripts', { method: 'POST', body: JSON.stringify(body) }));
const get = (query: string) => GET(new NextRequest(`http://localhost/api/scripts${query}`));

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  Object.values(store).forEach((fn) => fn.mockReset());
});
afterEach(() => vi.unstubAllEnvs());

describe('/api/scripts', () => {
  it.each([
    ['narration', 'The first line.\nThe second line.'],
    ['spec', '# Storyboard\n\nNot JSON at all.'],
    ['outline', '# Outline\n\nText.'],
  ])('saves a %s as text', async (kind, text) => {
    const response = await post({ name: 'a', kind, text });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ name: 'a', kind });
    expect(store.writeScript).toHaveBeenCalledWith('a', text, kind);
  });

  it.each(['script', 'review'])('saves a %s that is JSON', async (kind) => {
    expect((await post({ name: 'a', kind, text: '{"a":1}' })).status).toBe(200);
    expect(store.writeScript).toHaveBeenCalledWith('a', '{"a":1}', kind);
  });

  it.each(['script', 'review'])('refuses a %s that is not JSON', async (kind) => {
    const response = await post({ name: 'a', kind, text: 'plain text' });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe(`A ${kind} must be JSON`);
    expect(store.writeScript).not.toHaveBeenCalled();
  });

  it('answers 404 outside development', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await post({ name: 'a', kind: 'narration', text: 'Hello.' })).status).toBe(404);
    expect(store.writeScript).not.toHaveBeenCalled();
  });

  it('lists and reads by kind narration', async () => {
    store.listScripts.mockResolvedValue(['script-warehouse']);
    expect(await (await get('?kind=narration')).json()).toEqual({ names: ['script-warehouse'] });
    expect(store.listScripts).toHaveBeenCalledWith('narration');
    store.readScript.mockResolvedValue('Hello.');
    expect(await (await get('?kind=narration&name=script-warehouse')).json()).toEqual({ name: 'script-warehouse', text: 'Hello.' });
    expect(store.readScript).toHaveBeenCalledWith('script-warehouse', 'narration');
  });

  it.each<[string, () => Promise<Response>]>([
    ['the list', () => get('?kind=narration')],
    ['a file', () => get('?kind=narration&optional=1&name=a')],
    ['a save', () => post({ name: 'a', kind: 'narration', text: 'Hello.' })],
  ])('answers 500 without details when %s fails', async (_case, ask) => {
    const failure = new Error('EBUSY: C:/secret/a.narration.md');
    Object.values(store).forEach((fn) => fn.mockRejectedValue(failure));
    const response = await ask();
    expect(response.status).toBe(500);
    const { error } = (await response.json()) as { error: string };
    expect(error).toMatch(/could not be (read|saved)/);
    expect(error).not.toMatch(/EBUSY|secret/);
  });

  it('refuses an unknown kind', async () => {
    expect((await get('?kind=voice')).status).toBe(400);
  });
});
