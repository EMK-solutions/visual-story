import { describe, expect, it } from 'vitest';
import { counterText, cutNote, fitPaste, normalisePaste, showsCounter } from '../paste-fit';

describe('fitPaste', () => {
  it('inserts a paste that fits at the selection', () => {
    expect(fitPaste('abcdef', 2, 2, 'XY', 20)).toEqual({ value: 'abXYcdef', caret: 4, cut: 0 });
  });

  it('counts the selection as room', () => {
    expect(fitPaste('abcdefgh', 1, 6, 'XXXXX', 8)).toEqual({ value: 'aXXXXXgh', caret: 6, cut: 0 });
  });

  it('cuts at the end and says how much', () => {
    expect(fitPaste('abc', 3, 3, 'defgh', 5)).toEqual({ value: 'abcde', caret: 5, cut: 3 });
  });

  it('keeps the text after the caret', () => {
    expect(fitPaste('abcd', 2, 2, 'XYZ', 6)).toEqual({ value: 'abXYcd', caret: 4, cut: 1 });
  });

  it('inserts nothing into a full field', () => {
    expect(fitPaste('abcde', 5, 5, 'xyz', 5)).toEqual({ value: 'abcde', caret: 5, cut: 3 });
  });

  it('does not split an emoji at the boundary', () => {
    const fit = fitPaste('abc', 3, 3, 'd\u{1F600}e', 5);
    expect(fit).toEqual({ value: 'abcd', caret: 4, cut: 3 });
  });
});

describe('counter and note', () => {
  it('shows the counter from 90 % of the limit', () => {
    expect(showsCounter(179, 200)).toBe(false);
    expect(showsCounter(180, 200)).toBe(true);
  });

  it('formats numbers and sentences', () => {
    expect(counterText(18000, 20000)).toBe('18,000 / 20,000');
    expect(cutNote(20000, 1234)).toBe('The paste was cut at the limit of 20,000 characters: 1,234 characters were left out.');
    expect(cutNote(200, 1)).toBe('The paste was cut at the limit of 200 characters: 1 character was left out.');
  });
});

describe('normalisePaste', () => {
  it('turns CR and CRLF into LF for a textarea', () => {
    expect(normalisePaste('a\r\nb\rc\nd', 'textarea')).toBe('a\nb\nc\nd');
  });

  it('drops trailing line breaks and turns the others into spaces for an input', () => {
    expect(normalisePaste('a\r\nb\rc\nd\r\n', 'input')).toBe('a b c d');
  });
});
