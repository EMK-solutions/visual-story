import { NextRequest, NextResponse } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_VOICE } from '@/lib/story-voice';
import { PUT } from '../[id]/voice/recordings/[recordingId]/original/route';

const store = vi.hoisted(() => ({ saveOriginal: vi.fn() }));
vi.mock('@/lib/server/story-voices', () => ({ saveOriginal: store.saveOriginal }));

const auth = vi.hoisted(() => ({ refusedWithoutAccount: vi.fn() }));
vi.mock('@/lib/auth/server', () => ({ ...auth, createServerAuthClient: async () => null }));

const ID = 'parcel-1a2b3c';

interface Sent {
  id?: string;
  recordingId?: string;
  query?: string;
  body?: Uint8Array<ArrayBuffer> | null;
  headers?: Record<string, string>;
}

async function put({ id = ID, recordingId = 'r1', query = '?extension=mov', body = Uint8Array.of(1, 2, 3), headers = {} }: Sent = {}) {
  const request = new NextRequest(`http://localhost/api/storyboards/x/voice/recordings/y/original${query}`, { method: 'PUT', body, headers });
  const response = await PUT(request, { params: Promise.resolve({ id, recordingId }) });
  return { status: response.status, data: (await response.json()) as { error?: string; voice?: unknown } };
}

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  auth.refusedWithoutAccount.mockReset().mockResolvedValue(null);
  store.saveOriginal.mockReset().mockResolvedValue({ kind: 'ok', value: EMPTY_VOICE });
});
afterEach(() => vi.unstubAllEnvs());

describe('PUT /api/storyboards/[id]/voice/recordings/[recordingId]/original', () => {
  it('hands the body on as a stream and answers the voice', async () => {
    const bytes: number[] = [];
    store.saveOriginal.mockImplementation(async (_id: string, _recordingId: string, _extension: string, source: AsyncIterable<Uint8Array>) => {
      for await (const piece of source) bytes.push(...piece);
      return { kind: 'ok', value: EMPTY_VOICE };
    });
    expect(await put()).toEqual({ status: 200, data: { voice: EMPTY_VOICE } });
    expect(store.saveOriginal.mock.calls[0]?.slice(0, 3)).toEqual([ID, 'r1', 'mov']);
    expect(bytes).toEqual([1, 2, 3]);
  });

  it('checks the account itself, because the proxy does not see this route', async () => {
    auth.refusedWithoutAccount.mockResolvedValue(NextResponse.json({ error: 'Log in to do this.' }, { status: 401 }));
    expect(await put()).toEqual({ status: 401, data: { error: 'Log in to do this.' } });
    expect(store.saveOriginal).not.toHaveBeenCalled();
  });

  it('needs an account outside development', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await put()).status).toBe(401);
    expect(store.saveOriginal).not.toHaveBeenCalled();
  });

  it.each<[string, Sent]>([
    ['a storyboard id that is none', { id: '../x' }],
    ['a recording id that is none', { recordingId: '../r1' }],
    ['no extension', { query: '' }],
    ['the extension exe', { query: '?extension=exe' }],
    ['a path as extension', { query: '?extension=..%2Fx' }],
    ['no body', { body: null }],
    ['an empty body', { body: new Uint8Array(0), headers: { 'content-length': '0' } }],
  ])('answers 400 for %s', async (_, sent) => {
    const { status, data } = await put(sent);
    expect(status).toBe(400);
    expect(data.error).toEqual(expect.any(String));
    expect(store.saveOriginal).not.toHaveBeenCalled();
  });

  it('answers 413 by the declared length without reading, and when the store finds it too large', async () => {
    expect((await put({ headers: { 'content-length': String(4 * 1024 ** 3 + 1) } })).status).toBe(413);
    expect(store.saveOriginal).not.toHaveBeenCalled();
    store.saveOriginal.mockResolvedValue({ kind: 'too-large' });
    expect((await put()).status).toBe(413);
  });

  it.each([
    ['missing', 404],
    ['invalid', 409],
  ])('answers "%s" with %i', async (kind, status) => {
    store.saveOriginal.mockResolvedValue({ kind });
    expect((await put()).status).toBe(status);
  });

  it('answers 500 without the path when the store fails', async () => {
    store.saveOriginal.mockRejectedValue(new Error('EPERM C:\\secret'));
    expect(await put()).toEqual({ status: 500, data: { error: 'The file could not be saved. Nothing was changed.' } });
  });
});
