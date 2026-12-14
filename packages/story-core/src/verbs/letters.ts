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

/** Where a line may end: after a space, and in a name also after a hyphen between two letters, as in a browser. */
const AFTER_SPACE = /(?<= )/;
const AFTER_SPACE_OR_HYPHEN = /(?<= )|(?<=\p{L}-)(?=\p{L})/u;

function splitAt(text: string, widthOf: (line: string) => number, breaks: RegExp): string[] {
  const parts = text.split(breaks);
  const widest = (lines: readonly string[]): number => Math.max(...lines.map(widthOf));
  return parts.slice(1).reduce<string[]>((best, _part, index) => {
    const lines = [parts.slice(0, index + 1).join('').replace(/ $/, ''), parts.slice(index + 1).join('')];
    return best.length === 1 || widest(lines) < widest(best) ? lines : best;
  }, [text]);
}

/** The text on two lines, split where the longer one is shortest, or on one when it is a single word. */
export const splitLines = (text: string, widthOf: (line: string) => number): string[] => splitAt(text, widthOf, AFTER_SPACE);

/** The same for the name of a region, which may also break after a hyphen: "North Rhine-" over "Westphalia". Other texts keep their measured widths. */
export const splitName = (text: string, widthOf: (line: string) => number = lineEms): string[] => splitAt(text, widthOf, AFTER_SPACE_OR_HYPHEN);
