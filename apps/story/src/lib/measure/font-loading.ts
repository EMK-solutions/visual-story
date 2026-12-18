/**
 * Loading the project font's faces before a measurer reads them. Pure: the font set is passed in, so tests use a fake.
 * Text-and-fonts doc: `story/text-and-fonts.md`.
 */
import { FONT_CATALOGUE, STAGE_FONT_WEIGHTS, drawnWeight } from '@visual-flow/story-core';
import type { FontId } from '@visual-flow/story-core';

/** What the hook needs of `document.fonts` (a `FontFaceSet`). */
export interface FontSet {
  check(font: string, text?: string): boolean;
  load(font: string, text?: string): Promise<unknown>;
}

/** Letters loaded with every sample, so Latin is there even for a story with none. */
export const LATIN_PROBE = 'Ag';

/** The distinct characters of `LATIN_PROBE + text`, white space left out, sorted by UTF-16 code unit. */
export function sampleChars(text: string): string {
  const chars = new Set(Array.from(LATIN_PROBE + text).filter((char) => !/\s/.test(char)));
  return [...chars].sort().join('');
}

/** One CSS font per weight the stage draws in this font, ascending. The family alone, no fallback stack. */
export function fontLoads(fontId: FontId): string[] {
  const font = FONT_CATALOGUE[fontId];
  const weights = new Set(STAGE_FONT_WEIGHTS.map((weight) => drawnWeight(font, weight)));
  return [...weights].sort((a, b) => a - b).map((weight) => `${weight} 16px '${font.family}'`);
}

/** Every face of `fontLoads(fontId)` is loaded for `chars`. */
export function isFontLoaded(fonts: FontSet, fontId: FontId, chars: string): boolean {
  return fontLoads(fontId).every((font) => fonts.check(font, chars));
}

/** Loads every face of `fontLoads(fontId)` for `chars`; rejects as the font set does. */
export async function loadFont(fonts: FontSet, fontId: FontId, chars: string): Promise<void> {
  await Promise.all(fontLoads(fontId).map((font) => fonts.load(font, chars)));
}

/** `document.fonts` in a browser that has it; null on the server and in jsdom. */
export function browserFonts(): FontSet | null {
  if (typeof document === 'undefined') return null;
  const fonts: unknown = (document as { fonts?: unknown }).fonts;
  return fonts ? (fonts as FontSet) : null;
}
