import type { SpokenWord } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { VOICE_SAMPLE_RATE, type VoiceSound } from '@/lib/wav';
import { correctWordEnds, tidyWords } from '../word-ends';

type Piece = { kind: 'tone' | 'noise' | 'zero'; seconds: number; db?: number };

const SPEECH_DB = -20;

function amplitude(db: number): number {
  return 10 ** (db / 20);
}

/** Joins pieces of tone and of noise (fixed seed) into a sound. */
function sound(pieces: Piece[], backgroundDb?: number, gainDb = 0): VoiceSound {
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

const tone = (seconds: number, db = SPEECH_DB): Piece => ({ kind: 'tone', seconds, db });
const quiet = (seconds: number): Piece => ({ kind: 'zero', seconds });
const word = (text: string, startSeconds: number, endSeconds: number): SpokenWord => ({ text, startSeconds, endSeconds });

/** Two words: tone 1 s, pause 2 s, tone 1 s. The first "lasts" until the second. */
const twoWords = [tone(1), quiet(2), tone(1)];
const given = [word('a', 0, 3), word('b', 3, 4)];

describe('correctWordEnds', () => {
  it.each([0, 0.1, 0.5])('finishes when the sound does not end on a whole frame, with %f s of quiet at the end', (seconds) => {
    const cut = sound([tone(2), quiet(seconds), quiet(0.005)]);
    const [only] = correctWordEnds([word('a', 0, cut.durationSeconds)], cut);
    expect(only?.endSeconds).toBeLessThanOrEqual(cut.durationSeconds);
    expect(only?.endSeconds).toBeGreaterThanOrEqual(1.99);
  });

  it('finishes when the last word starts in the silence at the end', () => {
    const cut = sound([tone(2), quiet(0.105)]);
    const words = [word('a', 0, 2.05), word('b', 2.05, cut.durationSeconds)];
    expect(correctWordEnds(words, cut)[1]).toEqual(words[1]);
  });

  it('(a) ends a word at the end of its tone, not at the next word', () => {
    const [first, second] = correctWordEnds(given, sound(twoWords));
    expect(first?.endSeconds).toBeCloseTo(1, 1);
    expect(Math.abs((first?.endSeconds ?? 0) - 1)).toBeLessThanOrEqual(0.02);
    expect(first?.startSeconds).toBe(0);
    expect(second?.startSeconds).toBe(3);
  });

  it('(b) leaves words without a pause as they are', () => {
    const words = [word('a', 0, 1), word('b', 1, 2)];
    expect(correctWordEnds(words, sound([tone(1), tone(1, -22)]))).toEqual(words);
  });

  it('(c) does not cut a gap of 0.12 s inside a word', () => {
    const words = [word('a', 0, 2.12), word('b', 2.12, 3)];
    const result = correctWordEnds(words, sound([tone(1), quiet(0.12), tone(1), tone(0.88)]));
    expect(result[0]?.endSeconds).toBe(2.12);
  });

  it('(d) ends before a breath in the pause', () => {
    const breath: Piece = { kind: 'noise', seconds: 0.3, db: SPEECH_DB - 30 };
    const result = correctWordEnds([word('a', 0, 2.8), word('b', 2.8, 3.8)], sound([tone(1), quiet(0.5), breath, quiet(1), tone(1)]));
    expect(result[0]?.endSeconds).toBeCloseTo(1, 1);
  });

  it('(e) ends the last word with the tone, not with the sound', () => {
    const result = correctWordEnds([word('a', 0, 3)], sound([tone(1), quiet(2)]));
    expect(result[0]?.endSeconds).toBeCloseTo(1, 1);
  });

  it('(f) is not ended by silence before a word that was given too early', () => {
    const result = correctWordEnds([word('a', 0, 1.6), word('b', 0.9, 2.4)], sound([quiet(1), tone(1), quiet(1)]));
    expect(result[1]?.endSeconds).toBeCloseTo(2, 1);
    expect(result[1]?.startSeconds).toBe(0.9);
  });

  it('(g) gives the same ends for a sound 20 dB quieter', () => {
    const loud = correctWordEnds(given, sound(twoWords));
    const soft = correctWordEnds(given, sound(twoWords, undefined, -20));
    expect(soft[0]?.endSeconds).toBeCloseTo(loud[0]?.endSeconds ?? 0, 1);
  });

  it('(h) still works with noise 20 dB below speech', () => {
    const result = correctWordEnds(given, sound(twoWords, SPEECH_DB - 20));
    expect(result[0]?.endSeconds).toBeCloseTo(1, 1);
  });

  it('(i) leaves the words alone with noise 8 dB below speech', () => {
    expect(correctWordEnds(given, sound(twoWords, SPEECH_DB - 8))).toEqual(given);
  });

  it('(j) handles digital silence in the pause', () => {
    const result = correctWordEnds(given, sound([tone(1), { kind: 'zero', seconds: 2 }, tone(1)]));
    expect(result[0]?.endSeconds).toBeCloseTo(1, 1);
  });

  it('(k) never moves an end later', () => {
    const early = correctWordEnds([word('a', 0, 0.6), word('b', 3, 4)], sound(twoWords));
    expect(early[0]?.endSeconds).toBe(0.6);
    const exact = correctWordEnds([word('a', 0, 1), word('b', 3, 4)], sound(twoWords));
    expect(exact[0]?.endSeconds).toBeLessThanOrEqual(1);
  });

  it('(l) handles one word and no words', () => {
    expect(correctWordEnds([], sound(twoWords))).toEqual([]);
    expect(correctWordEnds([word('a', 0, 1)], sound([tone(1)]))).toEqual([word('a', 0, 1)]);
  });

  it('(m) does not change its input', () => {
    const input = given.map((w) => ({ ...w }));
    const copy = structuredClone(input);
    const result = correctWordEnds(input, sound(twoWords));
    expect(input).toEqual(copy);
    expect(result).not.toBe(input);
  });
});

describe('tidyWords', () => {
  it('raises a start to the start before it', () => {
    const [, second] = tidyWords([word('a', 2, 3), word('b', 1, 4)], 10);
    expect(second?.startSeconds).toBe(2);
  });

  it('limits an end to the next start', () => {
    expect(tidyWords([word('a', 0, 5), word('b', 2, 3)], 10)[0]?.endSeconds).toBe(2);
  });

  it('limits times to the length of the sound and keeps an end after its start', () => {
    const result = tidyWords([word('a', 0, 1), word('b', 12, 14)], 10);
    expect(result[1]).toEqual({ text: 'b', startSeconds: 10, endSeconds: 10 });
    expect(tidyWords([word('a', 3, 1)], 10)[0]?.endSeconds).toBe(3);
  });
});
