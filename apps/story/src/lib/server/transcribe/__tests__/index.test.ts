import type { SpokenWord } from '@visual-flow/story-core';
import { transcriptSchema } from '@visual-flow/story-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeSamples, encodeWav, MAX_RECORDING_SECONDS, VOICE_SAMPLE_RATE } from '@/lib/wav';
import { recordingMeter } from '../../usage/__tests__/recording-meter';
import { FREE_METER, UsageError } from '../../usage/usage-meter';

const transcribe = vi.fn<(sound: unknown, signal: AbortSignal) => Promise<SpokenWord[]>>();

vi.mock('../google', () => ({ googleTranscription: { id: 'test-service', transcribe: (sound: unknown, signal: AbortSignal) => transcribe(sound, signal) } }));

const { transcribeWav, TranscribeError } = await import('../index');

/** 0.5 s of tone, 2 s of silence, 0.5 s of tone. */
function wav(): Uint8Array {
  const samples = new Float32Array(VOICE_SAMPLE_RATE * 3);
  const tone = (from: number, to: number): void => {
    for (let i = from * VOICE_SAMPLE_RATE; i < to * VOICE_SAMPLE_RATE; i += 1) samples[i] = Math.sin(i * 0.2) * 0.3;
  };
  tone(0, 0.5);
  tone(2.5, 3);
  return new Uint8Array(encodeWav(samples));
}

beforeEach(() => {
  transcribe.mockReset();
});

describe('transcribeWav', () => {
  it('corrects word ends with the sound and returns a valid transcript', async () => {
    transcribe.mockResolvedValue([
      { text: 'Hello', startSeconds: 0, endSeconds: 2.5 },
      { text: 'again', startSeconds: 2.5, endSeconds: 3 },
    ]);
    const result = await transcribeWav(wav(), FREE_METER);

    expect(result.service).toBe('test-service');
    expect(result.transcript.durationSeconds).toBeCloseTo(3, 3);
    expect(result.transcript.words[0]?.endSeconds).toBeCloseTo(0.5, 1);
    expect(result.transcript.words[1]?.startSeconds).toBe(2.5);
    expect(transcriptSchema.safeParse(result.transcript).success).toBe(true);
    const [file, signal] = transcribe.mock.calls[0] ?? [];
    expect(file).toMatchObject({ mimeType: 'audio/wav' });
    expect(signal).toBeInstanceOf(AbortSignal);
  });

  it('corrects a start given inside the pause, then the ends', async () => {
    transcribe.mockResolvedValue([
      { text: 'Hello', startSeconds: 0, endSeconds: 1.5 },
      { text: 'again', startSeconds: 1.5, endSeconds: 3 },
    ]);
    const result = await transcribeWav(wav(), FREE_METER);

    expect(Math.abs((result.transcript.words[1]?.startSeconds ?? 0) - 2.5)).toBeLessThanOrEqual(0.02);
    expect(result.transcript.words[0]?.endSeconds).toBeCloseTo(0.5, 1);
  });

  it('gives no-speech when the service finds no words', async () => {
    transcribe.mockResolvedValue([]);
    await expect(transcribeWav(wav(), FREE_METER)).rejects.toMatchObject({ kind: 'no-speech' });
  });

  it('gives bad-sound for a broken WAV and does not call the service', async () => {
    const error = await transcribeWav(new Uint8Array([1, 2, 3]), FREE_METER).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TranscribeError);
    expect(error).toMatchObject({ kind: 'bad-sound', message: 'This is not a WAV file.' });
    expect(transcribe).not.toHaveBeenCalled();
  });

  it('sends a sound of 301 s only when that length is allowed', async () => {
    const long = new Uint8Array(encodeSamples(new Int16Array(301 * VOICE_SAMPLE_RATE)));
    transcribe.mockResolvedValue([{ text: 'Hello', startSeconds: 0, endSeconds: 1 }]);

    await expect(transcribeWav(long, FREE_METER)).rejects.toMatchObject({ kind: 'bad-sound' });
    expect(transcribe).not.toHaveBeenCalled();
    const result = await transcribeWav(long, FREE_METER, MAX_RECORDING_SECONDS);
    expect(result.transcript.durationSeconds).toBe(301);
    expect(transcribe).toHaveBeenCalledTimes(1);
  });

  it.each([
    [3, 120_000],
    [300, 120_000],
    [600, 240_000],
    [900, 360_000],
  ])('waits for a sound of %i s at most %i ms', async (seconds, limit) => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    transcribe.mockResolvedValue([{ text: 'Hello', startSeconds: 0, endSeconds: 1 }]);
    await transcribeWav(new Uint8Array(encodeSamples(new Int16Array(seconds * VOICE_SAMPLE_RATE))), FREE_METER, MAX_RECORDING_SECONDS);
    expect(timeout.mock.calls).toEqual([[limit]]);
    timeout.mockRestore();
  });

  it('passes the errors of the service on', async () => {
    transcribe.mockRejectedValue(new TranscribeError('rate-limit', 'slow down'));
    await expect(transcribeWav(wav(), FREE_METER)).rejects.toMatchObject({ kind: 'rate-limit' });
  });

  const REQUEST = { feature: 'transcription', mostMicros: 160, details: { provider: 'google', model: 'test-service' } };

  it.each<[string, () => unknown, number[]]>([
    ['words', () => transcribe.mockResolvedValue([{ text: 'Hello', startSeconds: 0, endSeconds: 1 }]), [160]],
    ['no words', () => transcribe.mockResolvedValue([]), [160]],
    ['an answer that cannot be used', () => transcribe.mockRejectedValue(new TranscribeError('bad-reply', 'no times', true)), [160]],
    ['an incomplete answer', () => transcribe.mockRejectedValue(new TranscribeError('failed', 'incomplete', true)), [160]],
    ['an error of the service', () => transcribe.mockRejectedValue(new TranscribeError('failed', 'error 503')), []],
    ['a timeout', () => transcribe.mockRejectedValue(new TranscribeError('timeout', 'slow')), []],
  ])('counts 3 seconds of sound after %s', async (_name, arrange, paid) => {
    arrange();
    const { meter, operations } = recordingMeter();
    await transcribeWav(wav(), meter).catch(() => undefined);
    expect(operations).toEqual([{ request: REQUEST, paid }]);
  });

  it('reserves nothing for a sound that cannot be read', async () => {
    const { meter, operations } = recordingMeter();
    await expect(transcribeWav(new Uint8Array([1, 2, 3]), meter)).rejects.toMatchObject({ kind: 'bad-sound' });
    expect(operations).toEqual([]);
  });

  it('sends no sound when the meter refuses', async () => {
    const limit = new UsageError('limit', 'You have 0 left.');
    await expect(transcribeWav(wav(), { run: () => Promise.reject(limit) })).rejects.toBe(limit);
    expect(transcribe).not.toHaveBeenCalled();
  });
});
