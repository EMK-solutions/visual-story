import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_VOICE_BYTES, VOICE_SAMPLE_RATE, encodeWav } from '@/lib/wav';
import { DELETE, GET, PATCH, PUT } from '../route';

const store = vi.hoisted(() => ({
  readVoiceSound: vi.fn(),
  readVoiceRecord: vi.fn(),
  readVoiceOrigin: vi.fn(),
  writeVoiceSound: vi.fn(),
  updateVoiceLines: vi.fn(),
  deleteVoice: vi.fn(),
}));
vi.mock('@/lib/server/scripts-store', () => ({ SCRIPT_NAME: /^[a-z0-9][a-z0-9-]{0,63}$/, ...store }));

const URL_BASE = 'http://localhost/api/voice';
const request = (query: string, init?: ConstructorParameters<typeof NextRequest>[1]) => new NextRequest(`${URL_BASE}${query}`, init);
function form(sound: Uint8Array<ArrayBuffer>, lines: unknown = []): FormData {
  const data = new FormData();
  data.set('sound', new Blob([sound]), 'voice.wav');
  data.set('lines', JSON.stringify(lines));
  return data;
}
const patch = (query: string, body: unknown) => PATCH(request(query, { method: 'PATCH', body: typeof body === 'string' ? body : JSON.stringify(body) }));
const wav = () => new Uint8Array(encodeWav(new Float32Array(VOICE_SAMPLE_RATE / 2).fill(0.1)));

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  Object.values(store).forEach((fn) => fn.mockReset());
});
afterEach(() => vi.unstubAllEnvs());

describe('/api/voice', () => {
  it('answers 404 outside development for every method', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await GET(request('?name=a'))).status).toBe(404);
    expect((await PUT(request('?name=a', { method: 'PUT', body: form(wav()) }))).status).toBe(404);
    expect((await DELETE(request('?name=a', { method: 'DELETE' }))).status).toBe(404);
    expect((await patch('?name=a', { lines: [] })).status).toBe(404);
    expect(store.updateVoiceLines).not.toHaveBeenCalled();
    expect(store.writeVoiceSound).not.toHaveBeenCalled();
    expect(store.deleteVoice).not.toHaveBeenCalled();
  });

  it('answers 400 for a bad or missing name', async () => {
    expect((await GET(request('?name=../x'))).status).toBe(400);
    expect((await GET(request(''))).status).toBe(400);
    expect((await PUT(request('?name=A', { method: 'PUT', body: form(wav()) }))).status).toBe(400);
    expect((await DELETE(request('?name=a.b', { method: 'DELETE' }))).status).toBe(400);
    expect((await patch('?name=a.b', { lines: [] })).status).toBe(400);
    expect(store.updateVoiceLines).not.toHaveBeenCalled();
  });

  it('GET answers hasSound and record, with and without a recording', async () => {
    store.readVoiceSound.mockResolvedValue(null);
    store.readVoiceRecord.mockResolvedValue(null);
    expect(await (await GET(request('?name=a'))).json()).toEqual({ name: 'a', hasSound: false, record: null });
    store.readVoiceSound.mockResolvedValue(wav());
    store.readVoiceRecord.mockResolvedValue({ service: 's', lines: [], transcript: { words: [], durationSeconds: 1 } });
    const body = await (await GET(request('?name=a'))).json();
    expect(body.hasSound).toBe(true);
    expect(body.record.service).toBe('s');
  });

  it('GET answers the origin with a sound, and none without', async () => {
    store.readVoiceRecord.mockResolvedValue(null);
    store.readVoiceOrigin.mockResolvedValue({ source: 'generated', voice: 'Sulafat' });
    store.readVoiceSound.mockResolvedValue(wav());
    expect((await (await GET(request('?name=a'))).json()).origin).toEqual({ source: 'generated', voice: 'Sulafat' });
    store.readVoiceOrigin.mockResolvedValue({});
    expect((await (await GET(request('?name=a'))).json()).origin).toEqual({});
    store.readVoiceSound.mockResolvedValue(null);
    expect('origin' in (await (await GET(request('?name=a'))).json())).toBe(false);
  });

  it.each(['?name=a', '?name=a&part=sound'])('GET %s does not say "no recording" when the sound cannot be read', async (query) => {
    store.readVoiceSound.mockRejectedValue(new Error('EBUSY C:\\path'));
    const response = await GET(request(query));
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.error).toContain('could not be read');
    expect(body.error).not.toContain('EBUSY');
    expect('hasSound' in body).toBe(false);
  });

  it('GET gives no record when there is no sound', async () => {
    store.readVoiceSound.mockResolvedValue(null);
    store.readVoiceRecord.mockResolvedValue({ service: 's', lines: [], transcript: { words: [], durationSeconds: 1 } });
    expect((await (await GET(request('?name=a'))).json()).record).toBeNull();
  });

  it.each([['a plain WAV', () => wav()], ['lines that are not a list', () => form(wav(), 'x')], ['too many lines', () => form(wav(), Array(501).fill('x'))], ['a line that is too long', () => form(wav(), ['x'.repeat(2_001)])]])(
    'PUT answers 400 for %s and saves nothing',
    async (_case, body) => {
      expect((await PUT(request('?name=a', { method: 'PUT', body: body() }))).status).toBe(400);
      expect(store.writeVoiceSound).not.toHaveBeenCalled();
    },
  );

  it('GET part=sound answers the WAV, or 404', async () => {
    const bytes = wav();
    store.readVoiceSound.mockResolvedValue(bytes);
    const response = await GET(request('?name=a&part=sound'));
    expect(response.headers.get('content-type')).toBe('audio/wav');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
    store.readVoiceSound.mockResolvedValue(null);
    expect((await GET(request('?name=a&part=sound'))).status).toBe(404);
  });

  it('PUT saves a valid WAV as it is', async () => {
    const bytes = wav();
    const response = await PUT(request('?name=a', { method: 'PUT', body: form(bytes, ['Hi', '']) }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ name: 'a', durationSeconds: 0.5 });
    expect(store.writeVoiceSound).toHaveBeenCalledWith('a', bytes, ['Hi', '']);
  });

  it('PUT refuses what is not a WAV and saves nothing', async () => {
    const response = await PUT(request('?name=a', { method: 'PUT', body: form(new Uint8Array([1, 2, 3])) }));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe('This is not a WAV file.');
    expect(store.writeVoiceSound).not.toHaveBeenCalled();
  });

  it('PUT answers 413 when content-length is too large, before reading the body', async () => {
    const response = await PUT(request('?name=a', { method: 'PUT', body: form(wav()), headers: { 'content-length': String(2 * MAX_VOICE_BYTES) } }));
    expect(response.status).toBe(413);
    expect((await response.json()).error).toBe('The recording is longer than 5 minutes.');
    expect(store.writeVoiceSound).not.toHaveBeenCalled();
  });

  it('PUT answers 413 when the body is too large without that header', async () => {
    const response = await PUT(request('?name=a', { method: 'PUT', body: form(new Uint8Array(MAX_VOICE_BYTES + 1)) }));
    expect(response.status).toBe(413);
    expect(store.writeVoiceSound).not.toHaveBeenCalled();
  });

  it('PATCH saves the lines and answers the record', async () => {
    const record = { service: 's', lines: ['Hi', ''], transcript: { words: [], durationSeconds: 1 } };
    store.updateVoiceLines.mockResolvedValue(record);
    const response = await patch('?name=a', { lines: ['Hi', ''] });
    expect(await response.json()).toEqual({ record });
    expect(store.updateVoiceLines).toHaveBeenCalledWith('a', ['Hi', '']);
    expect(store.writeVoiceSound).not.toHaveBeenCalled();
  });

  it.each([['no JSON', '{ not json'], ['no lines', {}], ['lines that are not a list', { lines: 'x' }], ['too many lines', { lines: Array(501).fill('x') }], ['a line that is too long', { lines: ['x'.repeat(2_001)] }]])(
    'PATCH answers 400 for %s and saves nothing',
    async (_case, body) => {
      expect((await patch('?name=a', body)).status).toBe(400);
      expect(store.updateVoiceLines).not.toHaveBeenCalled();
    },
  );

  it('PATCH answers 404 without a transcript, and 500 when the file cannot be written', async () => {
    store.updateVoiceLines.mockResolvedValueOnce(null);
    const missing = await patch('?name=a', { lines: ['Hi'] });
    expect(missing.status).toBe(404);
    expect((await missing.json()).error).toBe('There is no transcript for this story.');
    store.updateVoiceLines.mockRejectedValueOnce(new Error('EPERM: C:/secret/path'));
    const failed = await patch('?name=a', { lines: ['Hi'] });
    expect(failed.status).toBe(500);
    expect((await failed.json()).error).toBe('The lines could not be saved.');
  });

  it('DELETE removes the voice and answers the name', async () => {
    const response = await DELETE(request('?name=a', { method: 'DELETE' }));
    expect(await response.json()).toEqual({ name: 'a' });
    expect(store.deleteVoice).toHaveBeenCalledWith('a');
  });
});
