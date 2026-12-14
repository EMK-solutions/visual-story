import type { SpokenWord } from '@visual-flow/story-core';
import { VOICE_SAMPLE_RATE, type VoiceSound } from '@/lib/wav';

export type Piece = { kind: 'tone' | 'noise' | 'zero'; seconds: number; db?: number };

export const SPEECH_DB = -20;

function amplitude(db: number): number {
  return 10 ** (db / 20);
}

/** Joins pieces of tone and of noise (fixed seed) into a sound. */
export function sound(pieces: Piece[], backgroundDb?: number, gainDb = 0): VoiceSound {
  let seed = 12345;
  const random = (): number => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296 - 0.5;
  };
  const out: number[] = [];
  for (const piece of pieces) {
    const count = Math.round(piece.seconds * VOICE_SAMPLE_RATE);
    for (let i = 0; i < count; i += 1) {
      const background = backgroundDb === undefined ? 0 : random() * 2 * Math.SQRT2 * amplitude(backgroundDb);
      const db = piece.db ?? SPEECH_DB;
      let value = background;
      if (piece.kind === 'tone') value += Math.sin(i * 0.2) * Math.SQRT2 * amplitude(db);
      if (piece.kind === 'noise') value += random() * 2 * Math.sqrt(3) * amplitude(db);
      out.push(value * amplitude(gainDb));
    }
  }
  const samples = Int16Array.from(out, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767));
  return { samples, durationSeconds: samples.length / VOICE_SAMPLE_RATE };
}

export const tone = (seconds: number, db = SPEECH_DB): Piece => ({ kind: 'tone', seconds, db });
/** Digital silence. */
export const quiet = (seconds: number): Piece => ({ kind: 'zero', seconds });
export const word = (text: string, startSeconds: number, endSeconds: number): SpokenWord => ({ text, startSeconds, endSeconds });

export const noise = (seconds: number, db: number): Piece => ({ kind: 'noise', seconds, db });
