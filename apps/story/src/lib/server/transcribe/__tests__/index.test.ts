import type { SpokenWord } from '@visual-flow/story-core';
import { transcriptSchema } from '@visual-flow/story-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeWav, VOICE_SAMPLE_RATE } from '@/lib/wav';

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
    const result = await transcribeWav(wav());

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
    const result = await transcribeWav(wav());

    expect(Math.abs((result.transcript.words[1]?.startSeconds ?? 0) - 2.5)).toBeLessThanOrEqual(0.02);
    expect(result.transcript.words[0]?.endSeconds).toBeCloseTo(0.5, 1);
  });

  it('gives no-speech when the service finds no words', async () => {
    transcribe.mockResolvedValue([]);
    await expect(transcribeWav(wav())).rejects.toMatchObject({ kind: 'no-speech' });
  });

  it('gives bad-sound for a broken WAV and does not call the service', async () => {
    const error = await transcribeWav(new Uint8Array([1, 2, 3])).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TranscribeError);
    expect(error).toMatchObject({ kind: 'bad-sound', message: 'This is not a WAV file.' });
    expect(transcribe).not.toHaveBeenCalled();
  });

  it('passes the errors of the service on', async () => {
    transcribe.mockRejectedValue(new TranscribeError('rate-limit', 'slow down'));
    await expect(transcribeWav(wav())).rejects.toMatchObject({ kind: 'rate-limit' });
  });
});
