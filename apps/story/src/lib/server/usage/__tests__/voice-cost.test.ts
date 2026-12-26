import { describe, expect, it } from 'vitest';
import { VOICE_USD_PER_MINUTE } from '@/lib/voice-needs';
import { SPEECH_USD_PER_MINUTE, speechMicros, TRANSCRIPTION_USD_PER_MINUTE, transcriptionMicros } from '../voice-cost';

describe('the cost of a voice', () => {
  it.each([
    [0, 0, 0],
    [0.01, 5, 1],
    [1, 450, 54],
    [20, 9000, 1067],
    [60, 27_000, 3200],
    [300, 135_000, 16_000],
    [900, 405_000, 48_000],
  ])('follows from the seconds, rounded up (%d s)', (seconds, speech, transcription) => {
    expect([speechMicros(seconds), transcriptionMicros(seconds)]).toEqual([speech, transcription]);
  });

  it('stays below the estimate that the page shows', () => {
    expect(SPEECH_USD_PER_MINUTE + TRANSCRIPTION_USD_PER_MINUTE).toBeLessThanOrEqual(VOICE_USD_PER_MINUTE);
  });
});
