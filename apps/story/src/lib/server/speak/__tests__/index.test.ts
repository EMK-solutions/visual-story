import { afterEach, describe, expect, it, vi } from 'vitest';
import { readVoiceWav, VOICE_SAMPLE_RATE } from '@/lib/wav';
import { googleSpeech } from '../google';
import { speakText } from '../index';
import { recordingMeter } from '../../usage/__tests__/recording-meter';
import { FREE_METER, UsageError } from '../../usage/usage-meter';
import { SpeakError } from '../types';
import { base64Of, speechReply, tone24k, wavOf } from './sound24k';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('speakText', () => {
  it('makes a 16 kHz WAV of the length of a 24 kHz sound', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'invented-key');
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(speechReply(base64Of(wavOf(tone24k(3), 24_000))))));
    const { wav, durationSeconds } = await speakText('Hello there.', 'Sulafat', FREE_METER);
    const read = readVoiceWav(wav);
    if (!read.ok) throw new Error(read.reason);
    expect(read.sound.durationSeconds).toBeCloseTo(3, 3);
    expect(durationSeconds).toBeCloseTo(3, 3);
  });

  it('refuses more than 5 minutes', async () => {
    vi.spyOn(googleSpeech, 'speak').mockResolvedValue(new Float32Array(Math.round(300.2 * VOICE_SAMPLE_RATE)));
    await expect(speakText('Hello.', 'Sulafat', FREE_METER)).rejects.toMatchObject({ kind: 'bad-reply' });
  });

  it('refuses an empty sound', async () => {
    vi.spyOn(googleSpeech, 'speak').mockResolvedValue(new Float32Array(0));
    await expect(speakText('Hello.', 'Sulafat', FREE_METER)).rejects.toBeInstanceOf(SpeakError);
  });

  it('passes the text, the voice and a time-limited signal on', async () => {
    const speak = vi.spyOn(googleSpeech, 'speak').mockResolvedValue(new Float32Array(1600));
    await speakText('Hello.', 'Achird', FREE_METER);
    expect(speak).toHaveBeenCalledWith('Hello.', 'Achird', expect.any(AbortSignal));
  });

  it('lets an error of the service through', async () => {
    vi.spyOn(googleSpeech, 'speak').mockRejectedValue(new SpeakError('rate-limit', 'later'));
    await expect(speakText('Hello.', 'Sulafat', FREE_METER)).rejects.toMatchObject({ kind: 'rate-limit' });
  });

  const REQUEST = { feature: 'voice', mostMicros: 135_000, details: { provider: 'google', model: 'gemini-3.8-flash-tts' } };

  it.each([
    [20, 9000],
    [300.2, 135_090],
  ])('counts a sound of %d seconds, also one that is too long', async (seconds, micros) => {
    vi.spyOn(googleSpeech, 'speak').mockResolvedValue(new Float32Array(seconds * VOICE_SAMPLE_RATE));
    const { meter, operations } = recordingMeter();
    await speakText('Hello.', 'Sulafat', meter).catch(() => undefined);
    expect(operations).toEqual([{ request: REQUEST, paid: [micros] }]);
  });

  it('pays nothing after a timeout', async () => {
    vi.spyOn(googleSpeech, 'speak').mockRejectedValue(new SpeakError('timeout', 'slow'));
    const { meter, operations } = recordingMeter();
    await expect(speakText('Hello.', 'Sulafat', meter)).rejects.toMatchObject({ kind: 'timeout' });
    expect(operations).toEqual([{ request: REQUEST, paid: [] }]);
  });

  it('asks for no voice when the meter refuses', async () => {
    const speak = vi.spyOn(googleSpeech, 'speak');
    const limit = new UsageError('limit', 'You have 5 left.');
    await expect(speakText('Hello.', 'Sulafat', { run: () => Promise.reject(limit) })).rejects.toBe(limit);
    expect(speak).not.toHaveBeenCalled();
  });
});
