import type { SpeechSegment } from './types';

/** Conversational narration pace. Real voice timing replaces the estimate. */
export const DEFAULT_WORDS_PER_MINUTE = 150;
/** Shortest hold an estimate gives, so a still with a short line can still be read. */
export const MIN_SPEECH_SECONDS = 1.5;

export interface SpeechEstimateOptions {
  wordsPerMinute?: number;
  minSeconds?: number;
}

/** Seconds a line takes to say at `wordsPerMinute`, never shorter than `minSeconds`. */
export function estimateSpeechSeconds(text: string, options: SpeechEstimateOptions = {}): number {
  const wordsPerMinute = options.wordsPerMinute ?? DEFAULT_WORDS_PER_MINUTE;
  const minSeconds = options.minSeconds ?? MIN_SPEECH_SECONDS;
  if (!(wordsPerMinute > 0)) throw new Error('wordsPerMinute must be positive');
  const words = text.trim().split(/\s+/).filter((word) => word.length > 0).length;
  const spoken = (words / wordsPerMinute) * 60;
  return Math.round(Math.max(minSeconds, spoken) * 100) / 100;
}

/** The stored duration, or the estimate when the segment has none. */
export function segmentSeconds(segment: SpeechSegment): number {
  return segment.durationSeconds ?? estimateSpeechSeconds(segment.text);
}
