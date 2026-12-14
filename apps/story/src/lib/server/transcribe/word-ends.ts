import type { SpokenWord } from '@visual-flow/story-core';
import type { VoiceSound } from '@/lib/wav';
import { FRAME_SECONDS, frameLevels, LEVEL_FLOOR_DB, speechLevels } from './sound-levels';

/** A quiet run this long is a pause; shorter gaps (before "t" or "k") stay inside the word. */
const PAUSE_SECONDS = 0.2;

const PAUSE_FRAMES = Math.round(PAUSE_SECONDS / FRAME_SECONDS);

/** Brings times into range: starts do not go down, ends stay between the word's start and the next start. */
export function tidyWords(words: readonly SpokenWord[], durationSeconds: number): SpokenWord[] {
  let previousStart = 0;
  const starts = words.map((word) => {
    previousStart = Math.min(Math.max(word.startSeconds, previousStart, 0), durationSeconds);
    return previousStart;
  });
  return words.map((word, index) => {
    const start = starts[index] ?? 0;
    const limit = Math.min(starts[index + 1] ?? durationSeconds, durationSeconds);
    return { text: word.text, startSeconds: start, endSeconds: Math.max(start, Math.min(word.endSeconds, limit)) };
  });
}

/** The frame where the first pause after the word's sound begins, if it begins before the word's end. */
function pauseStart(levels: number[], limit: number, word: SpokenWord): number | null {
  // A sound rarely ends on a whole frame, so the last word can end after the last measured one.
  const endFrame = Math.min(levels.length, word.endSeconds / FRAME_SECONDS);
  let frame = Math.floor(word.startSeconds / FRAME_SECONDS);
  while (frame < levels.length && (levels[frame] ?? LEVEL_FLOOR_DB) <= limit) frame += 1;
  while (frame < endFrame) {
    if ((levels[frame] ?? LEVEL_FLOOR_DB) > limit) {
      frame += 1;
      continue;
    }
    let run = frame;
    while (run < levels.length && (levels[run] ?? LEVEL_FLOOR_DB) <= limit) run += 1;
    if (run - frame >= PAUSE_FRAMES) return frame;
    frame = run;
  }
  return null;
}

/**
 * The service lets a word last until the next one starts, also across a pause.
 * Starts are corrected before, in `word-starts.ts`; an end moves earlier to where the pause
 * after the word's sound begins. An end never moves later.
 */
export function correctWordEnds(words: readonly SpokenWord[], sound: VoiceSound): SpokenWord[] {
  const copy = words.map((word) => ({ ...word }));
  const levels = frameLevels(sound.samples);
  const limit = speechLevels(copy, levels)?.silenceDb;
  if (limit === undefined) return copy;
  return copy.map((word) => {
    const pause = pauseStart(levels, limit, word);
    if (pause === null) return word;
    return { ...word, endSeconds: Math.max(word.startSeconds, Math.min(word.endSeconds, pause * FRAME_SECONDS)) };
  });
}
