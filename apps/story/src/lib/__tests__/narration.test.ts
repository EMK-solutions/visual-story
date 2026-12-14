import { describe, expect, it } from 'vitest';
import { MAX_SCRIPT_CHARS, MAX_SCRIPT_WORDS, scriptProblem } from '../narration';

const words = (count: number): string => Array.from({ length: count }, () => 'a').join(' ');

describe('scriptProblem', () => {
  it('accepts 360 words', () => {
    expect(scriptProblem(words(MAX_SCRIPT_WORDS))).toBeNull();
  });

  it('refuses 361 words and says how many', () => {
    expect(scriptProblem(words(MAX_SCRIPT_WORDS + 1))).toBe('The script has 361 words. At most 360 (about 2 minutes) can be read at once.');
  });

  it('accepts 4,000 characters', () => {
    expect(scriptProblem('a'.repeat(MAX_SCRIPT_CHARS))).toBeNull();
  });

  it('refuses 4,001 characters', () => {
    expect(scriptProblem('a'.repeat(MAX_SCRIPT_CHARS + 1))).toBe('The script is too long. At most 4,000 characters can be read at once.');
  });

  it.each(['', '   ', '\n\n', '---', '--- ... !!!'])('asks for a script when it is %j', (text) => {
    expect(scriptProblem(text)).toBe('Write or paste a script first.');
  });

  it('counts words over line breaks', () => {
    expect(scriptProblem(`${words(200)}\n\n${words(161)}`)).toContain('361 words');
  });
});
