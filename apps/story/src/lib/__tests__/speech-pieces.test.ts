import { hasSameWords } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { MAX_SCRIPT_CHARS, MAX_SCRIPT_WORDS } from '../narration';
import { speechPieces, type SpeechPiece } from '../speech-pieces';

const countWords = (text: string): number => text.split(/\s+/).length;
const allText = (pieces: readonly SpeechPiece[]): string => pieces.map(({ text }) => text).join(' ');
const words = (count: number, word = 'apple'): string => Array.from({ length: count }, (_, index) => `${word}${index}`).join(' ');
/** Sentences of 10 words. */
const sentences = (count: number): string[] => Array.from({ length: count }, (_, index) => `Sentence number${index} is here with ten words in it now.`);

describe('speechPieces', () => {
  it('takes a short scene as one piece, with its line breaks and all its lines', () => {
    expect(speechPieces('  Red apples grow. They are sweet.\n\nPears too.\n')).toEqual([
      { text: 'Red apples grow. They are sweet.\n\nPears too.', lines: ['Red apples grow.', 'They are sweet.', 'Pears too.'] },
    ]);
  });

  it.each(['', ' \n\t ', '-', ' – \n…'])('has no piece without a word (%j)', (speech) => {
    expect(speechPieces(speech)).toEqual([]);
  });

  it('leaves out a line that is never spoken', () => {
    const pieces = speechPieces('Red apples grow.\n> a big tree\nPears too.');
    expect(pieces).toHaveLength(1);
    expect(pieces[0].text).not.toContain('tree');
    expect(pieces[0].lines).toEqual(['Red apples grow.', 'Pears too.']);
  });

  it('cuts 800 words between segments only', () => {
    const lines = sentences(80);
    const pieces = speechPieces(lines.join(' '));
    expect(pieces.map(({ text }) => countWords(text))).toEqual([360, 360, 80]);
    expect(pieces.flatMap((piece) => piece.lines)).toEqual(lines);
    expect(pieces.every(({ text, lines: own }) => text === own.join(' '))).toBe(true);
    expect(hasSameWords(allText(pieces), lines.join(' '))).toBe(true);
  });

  it('keeps the limit of characters with few long words', () => {
    const speech = Array.from({ length: 10 }, (_, index) => `Word${index}${'x'.repeat(995)}.`).join('\n');
    const pieces = speechPieces(speech);
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.every(({ text }) => text.length <= MAX_SCRIPT_CHARS)).toBe(true);
    expect(hasSameWords(allText(pieces), speech)).toBe(true);
  });

  it('takes exactly 360 words as one piece, and one more as two', () => {
    const speech = sentences(36).join(' ');
    expect(countWords(speech)).toBe(MAX_SCRIPT_WORDS);
    expect(speechPieces(speech)).toHaveLength(1);
    expect(speechPieces(`${speech} More.`).map(({ text }) => text)).toEqual([speech, 'More.']);
  });

  it('cuts one sentence of 500 words without marks between words', () => {
    const speech = words(500);
    const pieces = speechPieces(speech);
    expect(pieces.map(({ text }) => countWords(text))).toEqual([360, 140]);
    expect(allText(pieces)).toBe(speech);
    expect(pieces.map(({ lines }) => lines)).toEqual(pieces.map(({ text }) => [text]));
  });

  it('keeps one very long word whole', () => {
    const long = 'x'.repeat(5_000);
    expect(speechPieces(`Before ${long} after`).map(({ text }) => text)).toEqual(['Before', long, 'after']);
  });
});
