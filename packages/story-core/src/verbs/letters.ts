/** Estimated widths of letters, in ems: the sans-serif bold the player draws labels in. */
const GLYPHS: ReadonlyArray<{ pattern: RegExp; em: number }> = [
  { pattern: /[mwMW@%]/, em: 0.95 },
  { pattern: /[ilj .,:;'!|]/, em: 0.3 },
  { pattern: /[tfr()-]/, em: 0.42 },
  { pattern: /[A-Z&]/, em: 0.7 },
];
const GLYPH = 0.59;

/** Width of a line of text, in ems. */
export const lineEms = (text: string): number => [...text].reduce((sum, letter) => sum + (GLYPHS.find(({ pattern }) => pattern.test(letter))?.em ?? GLYPH), 0);

/** The text on two lines, split where the longer one is shortest, or on one when it is a single word. */
export function splitLines(text: string, widthOf: (line: string) => number): string[] {
  const words = text.split(' ');
  const widest = (lines: readonly string[]): number => Math.max(...lines.map(widthOf));
  return words.slice(1).reduce<string[]>((best, _word, index) => {
    const lines = [words.slice(0, index + 1).join(' '), words.slice(index + 1).join(' ')];
    return best.length === 1 || widest(lines) < widest(best) ? lines : best;
  }, [text]);
}
