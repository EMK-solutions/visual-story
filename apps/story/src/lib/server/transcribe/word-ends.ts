import type { SpokenWord } from '@visual-flow/story-core';
import type { VoiceSound } from '@/lib/wav';
import { VOICE_SAMPLE_RATE } from '@/lib/wav';

/** Length of one frame of sound that is measured. */
const FRAME_SECONDS = 0.01;
/** Level of a frame that is digital silence. */
const LEVEL_FLOOR_DB = -100;
/** A pause is this many dB below the speech level, in a quiet room. */
const SPEECH_MARGIN_DB = 25;
/** In a noisy room a pause is this many dB above the background level. */
const BACKGROUND_MARGIN_DB = 6;
/** Below this distance between speech and the limit, silence cannot be told from speech. */
const MIN_SPREAD_DB = 10;
/** The background is this share of frames, counted from the quietest. */
const BACKGROUND_PERCENTILE = 0.05;
/** A quiet run this long is a pause; shorter gaps (before "t" or "k") stay inside the word. */
const PAUSE_SECONDS = 0.2;

const FRAME_SAMPLES = Math.round(VOICE_SAMPLE_RATE * FRAME_SECONDS);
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

function frameLevels(samples: Int16Array): number[] {
  const levels: number[] = [];
  for (let frame = 0; (frame + 1) * FRAME_SAMPLES <= samples.length; frame += 1) {
    let sum = 0;
    for (let i = frame * FRAME_SAMPLES; i < (frame + 1) * FRAME_SAMPLES; i += 1) {
      const value = (samples[i] ?? 0) / 32768;
      sum += value * value;
    }
    const rms = Math.sqrt(sum / FRAME_SAMPLES);
    levels.push(rms > 0 ? Math.max(LEVEL_FLOOR_DB, 20 * Math.log10(rms)) : LEVEL_FLOOR_DB);
  }
  return levels;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? (sorted[middle] ?? 0) : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

function silenceLimit(words: readonly SpokenWord[], levels: number[]): number | null {
  const peaks: number[] = [];
  for (const word of words) {
    const from = Math.floor(word.startSeconds / FRAME_SECONDS);
    const to = Math.min(levels.length, Math.ceil(word.endSeconds / FRAME_SECONDS));
    if (to > from) peaks.push(Math.max(...levels.slice(from, to)));
  }
  if (peaks.length === 0) return null;
  const speech = median(peaks);
  const sorted = [...levels].sort((a, b) => a - b);
  const background = sorted[Math.floor(sorted.length * BACKGROUND_PERCENTILE)] ?? LEVEL_FLOOR_DB;
  const limit = Math.max(speech - SPEECH_MARGIN_DB, background + BACKGROUND_MARGIN_DB);
  return speech - limit < MIN_SPREAD_DB ? null : limit;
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
 * Starts are exact and never change; an end moves earlier to where the pause
 * after the word's sound begins. An end never moves later.
 */
export function correctWordEnds(words: readonly SpokenWord[], sound: VoiceSound): SpokenWord[] {
  const copy = words.map((word) => ({ ...word }));
  const levels = frameLevels(sound.samples);
  const limit = silenceLimit(copy, levels);
  if (limit === null) return copy;
  return copy.map((word) => {
    const pause = pauseStart(levels, limit, word);
    if (pause === null) return word;
    return { ...word, endSeconds: Math.max(word.startSeconds, Math.min(word.endSeconds, pause * FRAME_SECONDS)) };
  });
}
