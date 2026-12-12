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
