import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SpeakError, type SpeakErrorKind } from '@/lib/server/speak/types';
import { FREE_METER } from '@/lib/server/usage/usage-meter';
import { POST } from '../route';

const mocks = vi.hoisted(() => ({
  readVoiceSound: vi.fn(),
  readVoiceOrigin: vi.fn(),
  writeScript: vi.fn(),
  replaceVoiceSound: vi.fn(),
  speakText: vi.fn(),
  order: [] as string[],
}));
vi.mock('@/lib/server/scripts-store', () => ({
  SCRIPT_NAME: /^[a-z0-9][a-z0-9-]{0,63}$/,
  readVoiceSound: mocks.readVoiceSound,
  readVoiceOrigin: mocks.readVoiceOrigin,
  writeScript: mocks.writeScript,
  replaceVoiceSound: mocks.replaceVoiceSound,
}));
vi.mock('@/lib/server/speak', async () => {
  const types = await import('@/lib/server/speak/types');
  return { SpeakError: types.SpeakError, speakText: mocks.speakText };
});

const SCRIPT = 'The lamp is near the door.\nThe cable is at the other end of the hall. And the screws are upstairs.';
const wav = new Uint8Array([7, 7, 7]);
const post = (body: unknown) =>
  POST(new NextRequest('http://localhost/api/speak', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }));

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  Object.values(mocks).forEach((fn) => typeof fn !== 'function' || fn.mockReset());
  mocks.order.length = 0;
  mocks.readVoiceSound.mockResolvedValue(null);
  mocks.readVoiceOrigin.mockResolvedValue({});
  mocks.writeScript.mockImplementation(async () => void mocks.order.push('script'));
  mocks.replaceVoiceSound.mockImplementation(async () => {
    mocks.order.push('voice');
    return true;
  });
  mocks.speakText.mockImplementation(async () => {
    mocks.order.push('service');
    return { wav, durationSeconds: 12.5 };
  });
});
afterEach(() => vi.unstubAllEnvs());

describe('POST /api/speak', () => {
  it('answers 404 outside development and does nothing', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await post({ name: 'a', text: SCRIPT })).status).toBe(404);
    expect(mocks.writeScript).not.toHaveBeenCalled();
    expect(mocks.speakText).not.toHaveBeenCalled();
  });

  it.each(['not json', {}, { name: 'A', text: 'Hi there.' }, { name: 'a', text: 5 }, { name: 'a', text: 'Hi there.', voice: 'Nobody' }, { name: 'a', text: 'x'.repeat(20_001) }])(
    'answers 400 for a bad body %j',
    async (body) => {
      const response = await post(body);
      expect(response.status).toBe(400);
      expect((await response.json()).error).toBe('Send a story name and a script.');
      expect(mocks.speakText).not.toHaveBeenCalled();
    },
  );

  it('answers a script problem as 400 with its text', async () => {
    const response = await post({ name: 'a', text: '  ... ' });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe('Write or paste a script first.');
    expect(mocks.writeScript).not.toHaveBeenCalled();
    expect(mocks.speakText).not.toHaveBeenCalled();
  });

  it('uses the default voice, and saves the segments with their origin', async () => {
    const response = await post({ name: 'a', text: SCRIPT });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ name: 'a', durationSeconds: 12.5 });
    expect(mocks.speakText).toHaveBeenCalledWith(SCRIPT, 'Sulafat', FREE_METER);
    expect(mocks.writeScript).toHaveBeenCalledWith('a', SCRIPT, 'narration');
    expect(mocks.replaceVoiceSound).toHaveBeenCalledWith(
      'a',
      null,
      wav,
      ['The lamp is near the door.', 'The cable is at the other end of the hall.', 'And the screws are upstairs.'],
      { source: 'generated', voice: 'Sulafat' },
    );
  });

  it('uses the voice that was asked for', async () => {
    await post({ name: 'a', text: SCRIPT, voice: 'Charon' });
    expect(mocks.speakText).toHaveBeenCalledWith(SCRIPT, 'Charon', FREE_METER);
    expect(mocks.replaceVoiceSound.mock.calls[0][4]).toEqual({ source: 'generated', voice: 'Charon' });
  });

  it('writes the script before the service is asked, and the voice after', async () => {
    await post({ name: 'a', text: SCRIPT });
    expect(mocks.order).toEqual(['script', 'service', 'voice']);
  });

  it('keeps the script when the service fails, and writes no voice', async () => {
    mocks.speakText.mockImplementation(async () => {
      mocks.order.push('service');
      throw new SpeakError('rate-limit', 'later');
    });
    await post({ name: 'a', text: SCRIPT });
    expect(mocks.order).toEqual(['script', 'service']);
  });

  describe('an own recording', () => {
    beforeEach(() => mocks.readVoiceSound.mockResolvedValue(new Uint8Array([1, 2])));

    it('gives 409 own-recording, writes nothing and asks no service', async () => {
      const response = await post({ name: 'a', text: SCRIPT });
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({ error: 'This story has your own recording.', kind: 'own-recording' });
      expect(mocks.writeScript).not.toHaveBeenCalled();
      expect(mocks.speakText).not.toHaveBeenCalled();
      expect(mocks.replaceVoiceSound).not.toHaveBeenCalled();
    });

    it('is replaced when the author agreed', async () => {
      mocks.readVoiceSound.mockResolvedValue(new Uint8Array([1, 2]));
      const response = await post({ name: 'a', text: SCRIPT, replaceRecording: true });
      expect(response.status).toBe(200);
      expect(mocks.replaceVoiceSound).toHaveBeenCalledTimes(1);
    });

    it('is told apart from a generated voice, which is replaced without a question', async () => {
      mocks.readVoiceOrigin.mockResolvedValue({ source: 'generated', voice: 'Charon' });
      expect((await post({ name: 'a', text: SCRIPT })).status).toBe(200);
      expect(mocks.replaceVoiceSound).toHaveBeenCalledTimes(1);
    });
  });

  it('gives 409 changed when the sound is no longer the one from before the speech', async () => {
    const before = new Uint8Array([1, 2]);
    mocks.readVoiceOrigin.mockResolvedValue({ source: 'generated', voice: 'Sulafat' });
    mocks.readVoiceSound.mockResolvedValue(before);
    mocks.replaceVoiceSound.mockResolvedValue(false);
    const response = await post({ name: 'a', text: SCRIPT });
    expect(response.status).toBe(409);
    expect((await response.json()).kind).toBe('changed');
    expect(mocks.replaceVoiceSound.mock.calls[0][1]).toBe(before);
  });

  it('stops before anything is written or sent when the saved sound cannot be read', async () => {
    mocks.readVoiceSound.mockRejectedValue(new Error('EBUSY C:\\path'));
    const response = await post({ name: 'a', text: SCRIPT, replaceRecording: true });
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: 'The saved voice of this story could not be read, so nothing was changed. Another program may be using the file: close it and try again.',
    });
    expect(mocks.order).toEqual([]);
  });

  it('says that the voice could not be saved, without detail, when its files cannot be written', async () => {
    mocks.replaceVoiceSound.mockRejectedValue(new Error('EPERM C:\\path'));
    const response = await post({ name: 'a', text: SCRIPT });
    expect(response.status).toBe(500);
    const { error } = await response.json();
    expect(error).toContain('could not be saved');
    expect(error).not.toContain('EPERM');
  });

  it.each<[SpeakErrorKind, number]>([
    ['no-key', 401],
    ['rate-limit', 429],
    ['timeout', 504],
    ['unreachable', 502],
    ['bad-reply', 502],
    ['failed', 502],
  ])('answers %s with status %i and writes no voice', async (kind, status) => {
    mocks.speakText.mockRejectedValue(new SpeakError(kind, 'the message'));
    const response = await post({ name: 'a', text: SCRIPT });
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: 'the message', kind });
    expect(mocks.replaceVoiceSound).not.toHaveBeenCalled();
  });

  it('shows no detail for an unknown error', async () => {
    mocks.speakText.mockRejectedValue(new Error('secret detail C:\\path'));
    const response = await post({ name: 'a', text: SCRIPT });
    expect(response.status).toBe(502);
    const text = JSON.stringify(await response.json());
    expect(text).not.toContain('secret');
    expect(text).toContain('"kind":"failed"');
    expect(mocks.replaceVoiceSound).not.toHaveBeenCalled();
  });
});
