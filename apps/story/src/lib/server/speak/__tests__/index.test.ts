import { afterEach, describe, expect, it, vi } from 'vitest';
import { readVoiceWav, VOICE_SAMPLE_RATE } from '@/lib/wav';
import { googleSpeech } from '../google';
import { speakText } from '../index';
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
    const { wav, durationSeconds } = await speakText('Hello there.', 'Sulafat');
    const read = readVoiceWav(wav);
    if (!read.ok) throw new Error(read.reason);
    expect(read.sound.durationSeconds).toBeCloseTo(3, 3);
    expect(durationSeconds).toBeCloseTo(3, 3);
  });

  it('refuses more than 5 minutes', async () => {
    vi.spyOn(googleSpeech, 'speak').mockResolvedValue(new Float32Array(Math.round(300.2 * VOICE_SAMPLE_RATE)));
    await expect(speakText('Hello.', 'Sulafat')).rejects.toMatchObject({ kind: 'bad-reply' });
  });

  it('refuses an empty sound', async () => {
    vi.spyOn(googleSpeech, 'speak').mockResolvedValue(new Float32Array(0));
    await expect(speakText('Hello.', 'Sulafat')).rejects.toBeInstanceOf(SpeakError);
  });

  it('passes the text, the voice and a time-limited signal on', async () => {
    const speak = vi.spyOn(googleSpeech, 'speak').mockResolvedValue(new Float32Array(1600));
    await speakText('Hello.', 'Achird');
    expect(speak).toHaveBeenCalledWith('Hello.', 'Achird', expect.any(AbortSignal));
  });

  it('lets an error of the service through', async () => {
    vi.spyOn(googleSpeech, 'speak').mockRejectedValue(new SpeakError('rate-limit', 'later'));
    await expect(speakText('Hello.', 'Sulafat')).rejects.toMatchObject({ kind: 'rate-limit' });
  });
});
