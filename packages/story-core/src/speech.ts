import type { Speech, SpeechSegment } from './types';

/** Conversational narration pace. Real voice timing replaces the estimate. */
export const DEFAULT_WORDS_PER_MINUTE = 150;
/** Shortest hold an estimate gives, so a still with a short line can still be read. */
export const MIN_SPEECH_SECONDS = 1.5;
/** A line break in a text to speak: it always starts a new segment. */
export const LINE_BREAK = /[\r\n\u2028\u2029]/;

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

/** What says which segments are spoken: a beat, or its hold. */
export interface SpokenSegments {
  speechSegmentId: string;
  moreSegmentIds?: readonly string[];
}

/** The ids of everything that is said, in order. Never empty. */
export function segmentIdsOf({ speechSegmentId, moreSegmentIds = [] }: SpokenSegments): string[] {
  return [speechSegmentId, ...moreSegmentIds];
}

/** Looks the segments up. An unknown id gives `{ id, text: '' }`. */
export function speechReader(speech: Speech): (spoken: SpokenSegments) => SpeechSegment[] {
  const segments = new Map(speech.segments.map((segment) => [segment.id, segment]));
  return (spoken) => segmentIdsOf(spoken).map((id) => segments.get(id) ?? { id, text: '' });
}

/** The segments of a line: cut at line breaks, trimmed, blank ones left out. A line without a break comes back as it is, also ''. Never empty. */
export function lineSegments(line: string): string[] {
  if (!LINE_BREAK.test(line)) return [line];
  const segments = line.split(LINE_BREAK).map((part) => part.trim()).filter((part) => part !== '');
  return segments.length > 0 ? segments : [''];
}

/** Several lines as one. Without a line break in any of them: joined with a space. Else with a line break, so that no segment is merged with another. */
export function joinLines(lines: readonly string[]): string {
  return lines.join(lines.some((line) => LINE_BREAK.test(line)) ? '\n' : ' ');
}
