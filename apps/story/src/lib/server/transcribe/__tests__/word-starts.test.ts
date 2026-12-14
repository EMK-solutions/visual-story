import { describe, expect, it } from 'vitest';
import { correctWordStarts } from '../word-starts';
import { noise, quiet, SPEECH_DB, sound, tone, word } from './synthetic-sound';

const TOLERANCE = 0.02;

function expectStart(actual: number | undefined, expected: number): void {
  expect(Math.abs((actual ?? Number.NaN) - expected)).toBeLessThanOrEqual(TOLERANCE);
}

describe('correctWordStarts', () => {
  it('moves a start in a pause to the end of the pause', () => {
    const words = [word('a', 0, 0.7), word('b', 0.7, 1.5)];
    const [first, second] = correctWordStarts(words, sound([tone(0.5), quiet(0.6), tone(0.4)]));
    expect(first).toEqual(words[0]);
    expectStart(second?.startSeconds, 1.1);
    expect(second?.endSeconds).toBe(1.5);
  });

  it('moves a start that lies in the tail of the word before, behind a breath', () => {
    const words = [word('a', 0, 0.44), word('b', 0.44, 1.11), word('c', 1.11, 1.41)];
    const result = correctWordStarts(words, sound([tone(0.5), quiet(0.05), noise(0.12, -42), quiet(0.17), tone(0.57)]));
    expectStart(result[1]?.startSeconds, 0.84);
    expect(result[0]).toEqual(words[0]);
    expect(result[2]).toEqual(words[2]);
  });

  it('leaves a short word before a pause alone', () => {
    const words = [word('a', 0, 0.4), word('b', 0.4, 0.81), word('c', 0.81, 1.16)];
    expect(correctWordStarts(words, sound([tone(0.46), quiet(0.3), tone(0.4)]))).toEqual(words);
  });

  it('leaves an exact start and a gap of 0.12 s alone', () => {
    const exact = [word('a', 0, 1), word('b', 2, 3)];
    expect(correctWordStarts(exact, sound([tone(1), quiet(1), tone(1)]))).toEqual(exact);
    const gap = [word('a', 0, 0.55), word('b', 0.55, 1.12)];
    expect(correctWordStarts(gap, sound([tone(0.5), quiet(0.12), tone(0.5)]))).toEqual(gap);
  });

  it('leaves a soft word that is all below the limit alone', () => {
    const words = [word('a', 0, 0.5), word('b', 0.5, 1), word('c', 1, 1.5)];
    expect(correctWordStarts(words, sound([tone(0.5), tone(0.5, SPEECH_DB - 40), tone(0.5)]))).toEqual(words);
  });

  it('leaves the last word alone when it starts in the silence at the end', () => {
    const cut = sound([tone(2), quiet(0.105)]);
    const words = [word('a', 0, 2.05), word('b', 2.05, cut.durationSeconds)];
    expect(correctWordStarts(words, cut)).toEqual(words);
  });

  it('works with noise at -45 dB in the room', () => {
    const words = [word('a', 0, 0.7), word('b', 0.7, 1.5)];
    const result = correctWordStarts(words, sound([tone(0.5), quiet(0.6), tone(0.4)], -45));
    expectStart(result[1]?.startSeconds, 1.1);
  });

  it('leaves the words alone with noise 8 dB below speech', () => {
    const words = [word('a', 0, 0.7), word('b', 0.7, 1.5)];
    expect(correctWordStarts(words, sound([tone(0.5), quiet(0.6), tone(0.4)], SPEECH_DB - 8))).toEqual(words);
  });

  it('makes the end the next start when the given end lies before the new start', () => {
    const words = [word('a', 0, 0.7), word('b', 0.7, 0.9), word('c', 1.5, 2)];
    const result = correctWordStarts(words, sound([tone(0.5), quiet(0.6), tone(0.4), quiet(0.1), tone(0.4)]));
    expectStart(result[1]?.startSeconds, 1.1);
    expect(result[1]?.endSeconds).toBe(1.5);
  });

  it('never moves a start down and never past the next start', () => {
    const words = [word('a', 0, 0.44), word('b', 0.44, 1.11), word('c', 1.11, 1.41)];
    const result = correctWordStarts(words, sound([tone(0.5), quiet(0.05), noise(0.12, -42), quiet(0.17), tone(0.57)]));
    result.forEach((item, index) => {
      expect(item.startSeconds).toBeGreaterThanOrEqual(words[index]?.startSeconds ?? 0);
      expect(item.startSeconds).toBeLessThanOrEqual(result[index + 1]?.startSeconds ?? Infinity);
      expect(item.endSeconds).toBeGreaterThanOrEqual(item.startSeconds);
    });
  });

  it('handles no words and does not change its input', () => {
    expect(correctWordStarts([], sound([tone(1)]))).toEqual([]);
    const input = [word('a', 0, 0.7), word('b', 0.7, 1.5)];
    const copy = structuredClone(input);
    const result = correctWordStarts(input, sound([tone(0.5), quiet(0.6), tone(0.4)]));
    expect(input).toEqual(copy);
    expect(result).not.toBe(input);
  });
});
