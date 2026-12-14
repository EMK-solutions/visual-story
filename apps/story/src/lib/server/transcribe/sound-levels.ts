import type { SpokenWord } from '@visual-flow/story-core';
import { VOICE_SAMPLE_RATE } from '@/lib/wav';

/** Length of one frame of sound that is measured. */
export const FRAME_SECONDS = 0.01;
/** Level of a frame that is digital silence. */
export const LEVEL_FLOOR_DB = -100;
/** A frame is loud above this many dB below the speech level; a breath is above silence, but not loud. */
export const LOUD_MARGIN_DB = 18;
/** A pause is this many dB below the speech level, in a quiet room. */
const SPEECH_MARGIN_DB = 25;
/** In a noisy room a pause is this many dB above the background level. */
const BACKGROUND_MARGIN_DB = 6;
/** Below this distance between speech and the limit, silence cannot be told from speech. */
const MIN_SPREAD_DB = 10;
/** The background is this share of frames, counted from the quietest. */
const BACKGROUND_PERCENTILE = 0.05;

const FRAME_SAMPLES = Math.round(VOICE_SAMPLE_RATE * FRAME_SECONDS);

export interface SpeechLevels {
  /** Median of the loudest frame of each word. */
  speechDb: number;
  /** Up to this level a frame is silent. */
  silenceDb: number;
}

/** Level in dB of each whole frame of the sound. */
export function frameLevels(samples: Int16Array): number[] {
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

/** The speech level and the silence limit; null when silence cannot be told from speech. */
export function speechLevels(words: readonly SpokenWord[], levels: readonly number[]): SpeechLevels | null {
  const peaks: number[] = [];
  for (const word of words) {
    const from = Math.floor(word.startSeconds / FRAME_SECONDS);
    const to = Math.min(levels.length, Math.ceil(word.endSeconds / FRAME_SECONDS));
    if (to > from) peaks.push(Math.max(...levels.slice(from, to)));
  }
  if (peaks.length === 0) return null;
  const speechDb = median(peaks);
  const sorted = [...levels].sort((a, b) => a - b);
  const background = sorted[Math.floor(sorted.length * BACKGROUND_PERCENTILE)] ?? LEVEL_FLOOR_DB;
  const silenceDb = Math.max(speechDb - SPEECH_MARGIN_DB, background + BACKGROUND_MARGIN_DB);
  return speechDb - silenceDb < MIN_SPREAD_DB ? null : { speechDb, silenceDb };
}
