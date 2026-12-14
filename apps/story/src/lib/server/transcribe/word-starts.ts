import type { SpokenWord } from '@visual-flow/story-core';
import type { VoiceSound } from '@/lib/wav';
import { FRAME_SECONDS, frameLevels, LEVEL_FLOOR_DB, speechLevels } from './sound-levels';

/** A quiet run this long is a pause. */
const PAUSE_FRAMES = 15;
/** A frame is loud above this many dB below the speech level; a breath is above silence, but not loud. */
const LOUD_MARGIN_DB = 18;
/** Rule 2: at most this many loud frames between the start and the pause. */
const MAX_LOUD_BEFORE_FRAMES = 10;
/** Rule 2: at least this many loud frames between the pause and the end of the span. */
const MIN_LOUD_AFTER_FRAMES = 15;
/** Absorbs the float error of a time that lies on a frame. */
const FRAME_EPSILON = 1e-6;
const SECONDS_EPSILON = 1e-9;

interface Quiet {
  levels: readonly number[];
  silenceDb: number;
  loudDb: number;
}

const frameOf = (seconds: number): number => Math.floor(seconds / FRAME_SECONDS + FRAME_EPSILON);

function isQuiet(quiet: Quiet, frame: number): boolean {
  return (quiet.levels[frame] ?? LEVEL_FLOOR_DB) <= quiet.silenceDb;
}

function countLoud(quiet: Quiet, from: number, to: number): number {
  let count = 0;
  for (let frame = from; frame < to; frame += 1) if ((quiet.levels[frame] ?? LEVEL_FLOOR_DB) > quiet.loudDb) count += 1;
  return count;
}

/** Rule 1: a start inside a pause moves to its end, when that end comes before the span's end. */
function afterPause(quiet: Quiet, start: number, spanEnd: number): number {
  const frame = frameOf(start);
  if (frame >= quiet.levels.length || !isQuiet(quiet, frame)) return start;
  let from = frame;
  while (from > 0 && isQuiet(quiet, from - 1)) from -= 1;
  let to = frame;
  while (to < quiet.levels.length && isQuiet(quiet, to)) to += 1;
  if (to - from < PAUSE_FRAMES || to * FRAME_SECONDS >= spanEnd - SECONDS_EPSILON) return start;
  return to * FRAME_SECONDS;
}

/** Rule 2: the first pause inside the span; the start moves behind it when little loud sound lies before and much after. */
function afterSoftPause(quiet: Quiet, start: number, spanEnd: number): number {
  const spanFrame = Math.min(quiet.levels.length, frameOf(spanEnd));
  const first = frameOf(start);
  let frame = first;
  let to = first;
  while (frame < spanFrame) {
    if (!isQuiet(quiet, frame)) {
      frame += 1;
      continue;
    }
    to = frame;
    while (to < quiet.levels.length && isQuiet(quiet, to)) to += 1;
    if (to - frame >= PAUSE_FRAMES) break;
    frame = to;
  }
  if (frame >= spanFrame || to > spanFrame) return start;
  const isSoft = countLoud(quiet, first, frame) <= MAX_LOUD_BEFORE_FRAMES && countLoud(quiet, to, spanFrame) >= MIN_LOUD_AFTER_FRAMES;
  return isSoft ? to * FRAME_SECONDS : start;
}

/**
 * Generated speech can start a word inside the pause before it, or in the tail of the word before.
 * A start moves later to where the pause ends; it never moves earlier and never to or past the next
 * start. When the given end is not after the new start, the end becomes the end of the span.
 */
export function correctWordStarts(words: readonly SpokenWord[], sound: VoiceSound): SpokenWord[] {
  const copy = words.map((word) => ({ ...word }));
  const levels = frameLevels(sound.samples);
  const found = speechLevels(copy, levels);
  if (found === null) return copy;
  const quiet: Quiet = { levels, silenceDb: found.silenceDb, loudDb: found.speechDb - LOUD_MARGIN_DB };
  return copy.map((word, index) => {
    const spanEnd = copy[index + 1]?.startSeconds ?? word.endSeconds;
    const afterFirst = afterPause(quiet, word.startSeconds, spanEnd);
    const start = Math.max(word.startSeconds, afterSoftPause(quiet, afterFirst, spanEnd));
    if (start === word.startSeconds) return word;
    return { ...word, startSeconds: start, endSeconds: word.endSeconds > start ? word.endSeconds : Math.max(start, spanEnd) };
  });
}
