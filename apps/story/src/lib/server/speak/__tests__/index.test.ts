import { afterEach, describe, expect, it, vi } from 'vitest';
import { readVoiceWav } from '@/lib/wav';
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

  /** What the service answers, up to what the meter gets: only `fetch` is a fake. */
  async function countedAfter(response: Response): Promise<{ kind: string; paid: number[] }> {
    vi.stubEnv('GEMINI_API_KEY', 'invented-key');
    vi.stubGlobal('fetch', vi.fn(async () => response));
    const { meter, operations } = recordingMeter();
    const kind = await speakText('Hello.', 'Sulafat', meter).then(
      () => 'a voice',
      (error: unknown) => (error instanceof SpeakError ? error.kind : 'another error'),
    );
    expect(operations.map(({ request }) => request)).toEqual([REQUEST]);
    return { kind, paid: operations[0].paid };
  }
  const soundOf = (seconds: number) => speechReply(base64Of(wavOf(new Int16Array(seconds * 24_000), 24_000)));

  it.each([
    [20, 'a voice', 9000],
    [300.2, 'bad-reply', 135_090],
    [301, 'bad-reply', 135_450],
    [600, 'bad-reply', 270_000],
  ])('counts a sound of %d seconds, also one that is too long', async (seconds, kind, micros) => {
    expect(await countedAfter(Response.json(soundOf(seconds)))).toEqual({ kind, paid: [micros] });
  });

  it.each<[string, () => Response, string, number[]]>([
    ['an incomplete answer with a sound', () => Response.json({ ...soundOf(20), status: 'incomplete' }), 'failed', [9000]],
    ['an incomplete answer without one', () => Response.json({ status: 'incomplete' }), 'failed', [135_000]],
    ['an answer that is not JSON', () => new Response('no JSON'), 'bad-reply', [135_000]],
    ['an answer without a sound', () => Response.json({ status: 'completed', steps: [] }), 'bad-reply', [135_000]],
    ['a sound that cannot be read', () => Response.json(speechReply('AAAA')), 'bad-reply', [135_000]],
    ['an answer that says it failed', () => Response.json({ status: 'failed' }), 'failed', []],
    ['an error of the service', () => new Response('busy', { status: 503 }), 'failed', []],
  ])('counts the known seconds, else the most, of an answer it cannot use: %s', async (_name, response, kind, paid) => {
    expect(await countedAfter(response())).toEqual({ kind, paid });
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
