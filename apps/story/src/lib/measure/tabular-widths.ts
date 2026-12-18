/**
 * Tabular numbers as the page draws them. A 2D canvas has no `font-variant-numeric`, so the canvas measurer measures
 * proportional glyphs; this module reads, once per font and weight after the font loads, the width of each character of
 * a number under `tabular-nums` in the DOM. Tabular glyphs are not kerned, so a number's width is the sum of them
 * (proportional figures are: Inter kerns `1,`, Manrope `11`, Lora and Montserrat `%` and `+`). Text-and-fonts doc: `story/text-and-fonts.md`.
 */
import { DEFAULT_FONT_ID, FONT_CATALOGUE, LOOK_WEIGHTS, TEXT_KINDS, TEXT_STYLES, drawnWeight, fontStack, isFontId } from '@visual-flow/story-core';
import type { FontId, MeasureStyle } from '@visual-flow/story-core';

/**
 * The characters read: the digits and what numbers are written with. Fonts change more than the digits under
 * `tabular-nums` (Lora also widens `,`, `.`, `$`, `+`, the space and narrows `%`; Inter narrows `,`, `.`, `+` and widens
 * the space). A character outside this set is measured by the canvas, as drawn proportional.
 */
export const TABULAR_PROBE_CHARS = '0123456789,.:;+-\u2212\u2013$\u20ac\u00a3\u00a5%\u2030/()# \u00a0\u2007\u2009\u202f';
/** Font size the glyphs are read at; widths are kept in ems. */
export const TABULAR_PROBE_SIZE = 100;

/** Per font key (`tabularFontKey`), per probe character: its width in ems under `tabular-nums`. */
export type TabularWidths = ReadonlyMap<string, ReadonlyMap<string, number>>;

/** One glyph to read with `tabular-nums`: the family stack, weight and the text. */
export interface GlyphProbe {
  family: string;
  weight: number;
  text: string;
}

/** Widths of the probes at `TABULAR_PROBE_SIZE`, in their order; null where there is no layout. */
export type GlyphWidthsFn = (probes: readonly GlyphProbe[]) => number[] | null;

function familyOf(font: FontId): string {
  return fontStack(FONT_CATALOGUE[isFontId(font) ? font : DEFAULT_FONT_ID]);
}

/** The key of a style's table: `<weight> <family stack>` (the canvas font without its size). */
export function tabularFontKey(style: Pick<MeasureStyle, 'font' | 'weight'>): string {
  return `${style.weight} ${familyOf(style.font)}`;
}

/** The weights `fontId` draws texts with tabular numerals in, ascending. */
export function tabularWeights(fontId: FontId): number[] {
  const font = FONT_CATALOGUE[isFontId(fontId) ? fontId : DEFAULT_FONT_ID];
  const asked = TEXT_KINDS.filter((kind) => TEXT_STYLES[kind].numerals === 'tabular').flatMap((kind) =>
    TEXT_STYLES[kind].hasLookWeight ? [TEXT_STYLES[kind].weight, ...Object.values(LOOK_WEIGHTS)] : [TEXT_STYLES[kind].weight],
  );
  return [...new Set(asked.map((weight) => drawnWeight(font, weight)))].sort((a, b) => a - b);
}

/**
 * The table of `fontId`: every tabular weight, every probe character. Null when `widths` is
 * null or gives nothing but zeros (no layout, e.g. jsdom): the measurer then keeps its widest-digit rule.
 */
export function readTabularWidths(fontId: FontId, widths: GlyphWidthsFn | null): TabularWidths | null {
  if (widths === null) return null;
  const family = familyOf(fontId);
  const chars = Array.from(TABULAR_PROBE_CHARS);
  const weights = tabularWeights(fontId);
  const probes = weights.flatMap((weight) => chars.map((text) => ({ family, weight, text })));
  const read = widths(probes);
  if (read === null || read.length !== probes.length || read.every((width) => width === 0)) return null;
  return new Map(
    weights.map((weight, w) => [
      tabularFontKey({ font: fontId, weight }),
      new Map(chars.map((char, c) => [char, (read[w * chars.length + c] ?? 0) / TABULAR_PROBE_SIZE])),
    ]),
  );
}

/**
 * Width of `text` drawn with `tabular-nums`: each probe character at its tabular width, each run of other characters
 * by `runWidth` (the canvas). Null when the table has no row for the style's font and weight.
 */
export function tabularTextWidth(
  text: string,
  style: Pick<MeasureStyle, 'font' | 'weight' | 'size'>,
  table: TabularWidths | undefined,
  runWidth: (run: string) => number,
): number | null {
  const row = table?.get(tabularFontKey(style));
  if (row === undefined) return null;
  let width = 0;
  let run = '';
  for (const char of text) {
    const ems = row.get(char);
    if (ems === undefined) {
      run += char;
      continue;
    }
    if (run !== '') width += runWidth(run);
    run = '';
    width += ems * style.size;
  }
  return run === '' ? width : width + runWidth(run);
}

/**
 * `GlyphWidthsFn` on hidden spans of `doc` (one layout for all): each span `position: absolute`, `white-space: pre`,
 * the family, weight, `TABULAR_PROBE_SIZE` and `tabular-nums`; the width is its bounding box. Null without a document.
 */
export function domGlyphWidths(doc: Document | null = typeof document === 'undefined' ? null : document): GlyphWidthsFn | null {
  if (doc === null || doc.body === null) return null;
  return (probes) => {
    const root = doc.createElement('div');
    root.setAttribute('aria-hidden', 'true');
    root.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden;pointer-events:none';
    const spans = probes.map((probe) => {
      const span = doc.createElement('span');
      span.style.cssText = `position:absolute;white-space:pre;font-size:${TABULAR_PROBE_SIZE}px;font-weight:${probe.weight};font-variant-numeric:tabular-nums`;
      span.style.fontFamily = probe.family;
      span.textContent = probe.text;
      root.appendChild(span);
      return span;
    });
    doc.body.appendChild(root);
    const widths = spans.map((span) => span.getBoundingClientRect().width);
    root.remove();
    return widths;
  };
}

const DIGITS = '0123456789';

/** The fallback without a table read from the page: every digit counted as wide as the widest proportional one. Not an upper bound (Lora's and Montserrat's tabular digits are wider). */
export function widestDigitExtra(text: string, font: string, cached: (font: string, text: string) => number): number {
  let extra = 0;
  let widest: number | null = null;
  for (const char of text) {
    if (!DIGITS.includes(char)) continue;
    widest ??= Math.max(...Array.from(DIGITS, (digit) => cached(font, digit)));
    extra += widest - cached(font, char);
  }
  return extra;
}
