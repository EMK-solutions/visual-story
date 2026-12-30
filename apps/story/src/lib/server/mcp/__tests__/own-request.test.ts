import { describe, expect, it } from 'vitest';
import { REQUEST_PART_CHARS, requestParts, requestText, textHash } from '../own-request';

const system = { role: 'system', content: 'The guide.' } as const;
const user = { role: 'user', content: 'The script.' } as const;
const headingsOf = (text: string): string[] => text.split('\n').filter((line) => line.startsWith('====='));

describe('requestText', () => {
  it('puts two turns under headings and says how to answer', () => {
    const text = requestText([system, user]);
    expect(text.startsWith('===== GUIDE =====\n\nThe guide.\n\n===== REQUEST =====\n\nThe script.\n\n===== HOW TO SEND YOUR ANSWER =====\n\nWrite the JSON object')).toBe(true);
    expect(text.endsWith('You have at most 3 answers.')).toBe(true);
  });

  it('names the base storyboard of four turns', () => {
    const text = requestText([system, user, { role: 'assistant', content: '{"id":"base"}' }, { role: 'user', content: 'Only scene 2.' }]);
    expect(headingsOf(text)).toEqual([
      '===== GUIDE =====',
      '===== REQUEST =====',
      '===== THE STORYBOARD SO FAR, AS YOUR OWN EARLIER ANSWER =====',
      '===== REQUEST =====',
      '===== HOW TO SEND YOUR ANSWER =====',
    ]);
    expect(text).toContain('EARLIER ANSWER =====\n\n{"id":"base"}\n\n===== REQUEST =====\n\nOnly scene 2.');
  });
});

describe('requestParts', () => {
  it('cuts after a line, and the parts joined are the text', () => {
    const text = 'A line of the guide.\n'.repeat(4_000);
    const parts = requestParts(text);
    expect(parts).toHaveLength(3);
    expect(parts.join('')).toBe(text);
    expect(parts.every((part) => part.length <= REQUEST_PART_CHARS && part.endsWith('.\n'))).toBe(true);
  });

  it('cuts after an entry of a JSON object that is one line, and else after a word', () => {
    const json = `[${'{"id":"a","title":"The warehouse of the company"},'.repeat(1_500)}]`;
    const parts = requestParts(json);
    expect(parts.join('')).toBe(json);
    expect(parts.slice(0, -1).every((part) => part.endsWith('},'))).toBe(true);
    const words = requestParts('parcel '.repeat(6_000));
    expect(words.slice(0, -1).every((part) => part.endsWith('parcel '))).toBe(true);
  });

  it('cuts inside a line that is longer than the limit', () => {
    const text = `Short.\n${'x'.repeat(REQUEST_PART_CHARS * 2)}`;
    const parts = requestParts(text);
    expect(parts.map(({ length }) => length)).toEqual([REQUEST_PART_CHARS, REQUEST_PART_CHARS, 7]);
    expect(parts.join('')).toBe(text);
  });

  it('keeps an emoji on the limit whole', () => {
    const text = `${'x'.repeat(REQUEST_PART_CHARS - 1)}😀end`;
    expect(requestParts(text)).toEqual(['x'.repeat(REQUEST_PART_CHARS - 1), '😀end']);
  });

  it('leaves a text of exactly the limit in one part', () => {
    const text = `${'x'.repeat(REQUEST_PART_CHARS - 10)}\n${'y'.repeat(9)}`;
    expect(requestParts(text)).toEqual([text]);
  });
});

it('tells two requests apart', () => {
  expect(textHash('one')).toMatch(/^[0-9a-f]{64}$/);
  expect(textHash('one')).toBe(textHash('one'));
  expect(textHash('one')).not.toBe(textHash('two'));
});
