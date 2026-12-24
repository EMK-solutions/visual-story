import type { SceneRange } from '../scene-range';
import type { ReviewStop } from './review-time';

const TOLERANCE = 1e-6;

/** What *Play* does: plays a part of the voice, or rests on a frame. */
export type VoicePlay = { kind: 'play'; fromSeconds: number; toSeconds: number } | { kind: 'rest'; index: number };

export interface VoicePlayNow {
  /** Stops of a story with a voice. */
  stops: readonly ReviewStop[];
  /** The frame shown, by its position. */
  index: number;
  timeSeconds: number;
  /** The scenes the controls cover. */
  range: SceneRange;
  isPlayAll: boolean;
  /** It stopped here by itself at the end of the words. In a very short hold that is also the still of the frame, and only this tells them apart. */
  isSaid?: boolean;
}

const wordsStart = (stop: ReviewStop): number => stop.enterSeconds ?? stop.startSeconds;
const wordsEnd = (stop: ReviewStop): number => stop.restSeconds ?? stop.endSeconds;

/**
 * What *Play* does with a voice. On the still of a frame it says the words of that frame from their beginning, although
 * they begin before its picture stands; paused inside a line, or with its words said, it goes on from there. Pure.
 */
export function voicePlay(now: VoicePlayNow): VoicePlay {
  const { stops, index, timeSeconds, isPlayAll, isSaid = false } = now;
  const stop = stops[index];
  const isResting = stop !== undefined && !isSaid && Math.abs(timeSeconds - stop.stillSeconds) <= TOLERANCE;
  return isPlayAll ? playRange(now, isResting ? wordsStart(stop) : timeSeconds) : playFrame(now, isResting ? wordsStart(stop) : timeSeconds);
}

/** *Play all*: to the end of the scenes covered, from their beginning when the moment is outside them. */
function playRange({ index, range }: VoicePlayNow, fromSeconds: number): VoicePlay {
  const isOutside = index < range.firstStop || index > range.lastStop || fromSeconds >= range.endSeconds - TOLERANCE;
  return { kind: 'play', fromSeconds: isOutside ? range.startSeconds : fromSeconds, toSeconds: range.endSeconds };
}

/** One frame at a time: the rest of its words, else those of the next one; after the last one back to the first. */
function playFrame({ stops, index, range }: VoicePlayNow, fromSeconds: number): VoicePlay {
  const [stop, next] = [stops[index], stops[index + 1]];
  if (stop && fromSeconds < wordsEnd(stop) - TOLERANCE) return { kind: 'play', fromSeconds, toSeconds: wordsEnd(stop) };
  if (!next || index >= range.lastStop) return { kind: 'rest', index: range.firstStop };
  return { kind: 'play', fromSeconds, toSeconds: wordsEnd(next) };
}
