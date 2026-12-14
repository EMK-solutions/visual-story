import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TranscribeErrorKind } from '@/lib/server/transcribe';
import { quiet, sound, tone, word } from '@/lib/server/transcribe/__tests__/synthetic-sound';
import { TranscribeError } from '@/lib/server/transcribe/types';
import { encodeSamples, readVoiceWav } from '@/lib/wav';
import { POST } from '../route';

const mocks = vi.hoisted(() => ({ readVoiceSound: vi.fn(), readVoiceLines: vi.fn(), readVoiceOrigin: vi.fn(), writeVoiceRecord: vi.fn(), replaceVoiceSound: vi.fn(), transcribeWav: vi.fn() }));
vi.mock('@/lib/server/scripts-store', () => ({
  SCRIPT_NAME: /^[a-z0-9][a-z0-9-]{0,63}$/,
  readVoiceSound: mocks.readVoiceSound,
  readVoiceLines: mocks.readVoiceLines,
  readVoiceOrigin: mocks.readVoiceOrigin,
  writeVoiceRecord: mocks.writeVoiceRecord,
  replaceVoiceSound: mocks.replaceVoiceSound,
}));
vi.mock('@/lib/server/transcribe', async () => {
  const types = await import('@/lib/server/transcribe/types');
  return { TranscribeError: types.TranscribeError, transcribeWav: mocks.transcribeWav };
});

const transcript = { words: [{ text: 'Hi', startSeconds: 0, endSeconds: 0.3 }], durationSeconds: 1 };
const post = (body: unknown) =>
  POST(new NextRequest('http://localhost/api/transcribe', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }));

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  Object.values(mocks).forEach((fn) => fn.mockReset());
  mocks.readVoiceSound.mockImplementation(async () => new Uint8Array([1, 2]));
  mocks.readVoiceLines.mockResolvedValue(['Hi', '']);
  mocks.readVoiceOrigin.mockResolvedValue({});
});
afterEach(() => vi.unstubAllEnvs());

describe('POST /api/transcribe', () => {
  it('answers 404 outside development', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await post({ name: 'a', lines: [] })).status).toBe(404);
    expect(mocks.transcribeWav).not.toHaveBeenCalled();
  });

  it('saves and answers the record with the lines saved at the recording, not those of the request', async () => {
    mocks.transcribeWav.mockResolvedValue({ service: 'svc', transcript });
    const response = await post({ name: 'a', lines: ['Edited later'] });
    const record = { service: 'svc', lines: ['Hi', ''], transcript };
    expect(await response.json()).toEqual({ record });
    expect(mocks.writeVoiceRecord).toHaveBeenCalledWith('a', record);
  });

  it('keeps the origin of a generated voice in the record', async () => {
    mocks.readVoiceOrigin.mockResolvedValue({ source: 'generated', voice: 'Sulafat' });
    mocks.transcribeWav.mockResolvedValue({ service: 'svc', transcript });
    const response = await post({ name: 'a' });
    const record = { service: 'svc', lines: ['Hi', ''], source: 'generated', voice: 'Sulafat', transcript };
    expect(await response.json()).toEqual({ record });
    expect(mocks.writeVoiceRecord).toHaveBeenCalledWith('a', record);
  });

  it.each([
    ['replaced', new Uint8Array([3, 4])],
    ['deleted', null],
  ])('writes nothing when the recording was %s meanwhile', async (_case, later) => {
    mocks.readVoiceSound.mockReset();
    mocks.readVoiceSound.mockResolvedValueOnce(new Uint8Array([1, 2])).mockResolvedValueOnce(later);
    mocks.transcribeWav.mockResolvedValue({ service: 'svc', transcript });
    const response = await post({ name: 'a' });
    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain('replaced or deleted');
    expect(mocks.writeVoiceRecord).not.toHaveBeenCalled();
  });

  it('asks no service when the recording cannot be read', async () => {
    mocks.readVoiceSound.mockRejectedValue(new Error('EBUSY C:\\path'));
    const response = await post({ name: 'a' });
    expect(response.status).toBe(500);
    expect((await response.json()).error).toContain('could not be read');
    expect(mocks.transcribeWav).not.toHaveBeenCalled();
  });

  it('writes nothing when the recording cannot be read after the transcription', async () => {
    mocks.readVoiceSound.mockReset();
    mocks.readVoiceSound.mockResolvedValueOnce(new Uint8Array([1, 2])).mockRejectedValueOnce(new Error('EBUSY C:\\path'));
    mocks.transcribeWav.mockResolvedValue({ service: 'svc', transcript });
    const response = await post({ name: 'a' });
    expect(response.status).toBe(500);
    expect((await response.json()).error).toContain('could not be read');
    expect(mocks.writeVoiceRecord).not.toHaveBeenCalled();
  });

  it('answers 404 when there is no recording', async () => {
    mocks.readVoiceSound.mockResolvedValue(null);
    const response = await post({ name: 'a', lines: [] });
    expect(response.status).toBe(404);
    expect((await response.json()).error).toBe('There is no recording for this story.');
    expect(mocks.transcribeWav).not.toHaveBeenCalled();
  });

  it.each([
    'not json',
    {},
    { name: 'A', lines: [] },
  ])('answers 400 for a bad body %j', async (body) => {
    expect((await post(body)).status).toBe(400);
  });

  it.each<[TranscribeErrorKind, number]>([
    ['no-key', 401],
    ['bad-sound', 400],
    ['no-speech', 422],
    ['rate-limit', 429],
    ['timeout', 504],
    ['unreachable', 502],
    ['bad-reply', 502],
    ['failed', 502],
  ])('answers %s with status %i and writes nothing', async (kind, status) => {
    mocks.transcribeWav.mockRejectedValue(new TranscribeError(kind, 'the message'));
    const response = await post({ name: 'a', lines: [] });
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: 'the message', kind });
    expect(mocks.writeVoiceRecord).not.toHaveBeenCalled();
  });

  it('shows no detail for an unknown error', async () => {
    mocks.transcribeWav.mockRejectedValue(new Error('secret detail C:\\path'));
    const response = await post({ name: 'a', lines: [] });
    expect(response.status).toBe(502);
    const text = JSON.stringify(await response.json());
    expect(text).not.toContain('secret');
    expect(text).toContain('"kind":"failed"');
    expect(mocks.writeVoiceRecord).not.toHaveBeenCalled();
  });
});

describe('POST /api/transcribe for a voice that says its last sentence twice', () => {
  const made = sound([tone(0.5), quiet(0.1), tone(0.5), quiet(1), tone(0.5), quiet(0.1), tone(0.5)]);
  const bytes = new Uint8Array(encodeSamples(made.samples));
  const words = [word('Hello', 0, 0.5), word('there', 0.6, 1.1)];
  const generated = { source: 'generated', voice: 'Sulafat' };
  const heard = { words, durationSeconds: made.durationSeconds };

  beforeEach(() => {
    mocks.readVoiceSound.mockImplementation(async () => Uint8Array.from(bytes));
    mocks.readVoiceLines.mockResolvedValue(['Hello there.']);
    mocks.readVoiceOrigin.mockResolvedValue(generated);
    mocks.transcribeWav.mockResolvedValue({ service: 'svc', transcript: heard });
    mocks.replaceVoiceSound.mockResolvedValue(true);
  });

  it('saves the cut sound together with its whole record, and answers that record', async () => {
    const response = await post({ name: 'a' });
    const { record } = await response.json();
    expect(mocks.replaceVoiceSound).toHaveBeenCalledTimes(1);
    const [name, before, cut, lines, details] = mocks.replaceVoiceSound.mock.calls[0];
    expect([name, lines]).toEqual(['a', ['Hello there.']]);
    expect(before).toEqual(bytes);
    const read = readVoiceWav(cut);
    if (!read.ok) throw new Error(read.reason);
    expect(read.sound.durationSeconds).toBeCloseTo(1.4, 1);
    expect(record.transcript).toEqual({ words, durationSeconds: read.sound.durationSeconds });
    expect({ lines, ...details }).toEqual(record);
    expect(record).toMatchObject({ service: 'svc', ...generated });
    expect(mocks.writeVoiceRecord).not.toHaveBeenCalled();
  });

  it('never changes an own recording', async () => {
    mocks.readVoiceOrigin.mockResolvedValue({});
    const response = await post({ name: 'a' });
    expect((await response.json()).record.transcript).toEqual(heard);
    expect(mocks.replaceVoiceSound).not.toHaveBeenCalled();
    expect(mocks.writeVoiceRecord).toHaveBeenCalledTimes(1);
  });

  it('answers 409 when the sound was replaced right before the cut one is saved', async () => {
    mocks.replaceVoiceSound.mockResolvedValue(false);
    const response = await post({ name: 'a' });
    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain('replaced or deleted');
    expect(mocks.writeVoiceRecord).not.toHaveBeenCalled();
  });

  it('answers no record when the cut voice cannot be saved', async () => {
    mocks.replaceVoiceSound.mockRejectedValue(new Error('EBUSY somewhere'));
    const response = await post({ name: 'a' });
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('EBUSY');
    expect(mocks.writeVoiceRecord).not.toHaveBeenCalled();
  });
});
