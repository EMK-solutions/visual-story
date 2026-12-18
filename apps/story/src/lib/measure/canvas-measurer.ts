/**
 * The browser text measurer: canvas `measureText` in the project's web font behind story-core's `TextMeasurer`.
 * The canvas call is passed in (`TextWidthFn`), so tests use a fake. Text-and-fonts doc: `story/text-and-fonts.md`.
 */
import { DEFAULT_FONT_ID, FONT_CATALOGUE, fontStack, isFontId, wrapText } from '@visual-flow/story-core';
import type { MeasureStyle, TextMeasurer, WrappedText } from '@visual-flow/story-core';
import { tabularTextWidth } from './tabular-widths';
import type { TabularWidths } from './tabular-widths';

/** The advance width of `text` in the CSS `font`, as a 2D canvas measures it. The one call to the canvas; tests pass a fake. */
export type TextWidthFn = (font: string, text: string) => number;

/** What `contextTextWidth` needs of a 2D context (`CanvasRenderingContext2D` and `OffscreenCanvasRenderingContext2D` both have it). */
export interface TextContext {
  font: string;
  measureText(text: string): { width: number };
}

export type CanvasBackend = 'offscreen' | 'element';

export interface CanvasMeasurerOptions {
  /** Omitted: `browserTextWidth()`. */
  textWidth?: TextWidthFn;
  /** Most widths kept; omitted: `MAX_CACHE_ENTRIES`. */
  maxEntries?: number;
  /** How tabular numbers differ from proportional ones, read from the page (`readTabularWidths`). Omitted, null or without the style's font: the widest-digit rule. */
  tabular?: TabularWidths | null;
}

export interface CanvasMeasurer extends TextMeasurer {
  /** The words alone on one line, as drawn: spaces collapsed as CSS does, plus letter spacing; no room, not rounded. */
  wordsWidth(text: string, style: MeasureStyle): number;
  /** Widths in the cache now. */
  readonly cacheSize: number;
}

export const CANVAS_MEASURER_ID = 'canvas';
export const MAX_CACHE_ENTRIES = 5000;
const DIGITS = '0123456789';

/** The fallback without a table read from the page: every digit counted as wide as the widest proportional one. Not an upper bound (Lora's and Montserrat's tabular digits are wider). */
function widestDigitExtra(text: string, font: string, cached: (font: string, text: string) => number): number {
  let extra = 0;
  let widest: number | null = null;
  for (const char of text) {
    if (!DIGITS.includes(char)) continue;
    widest ??= Math.max(...Array.from(DIGITS, (digit) => cached(font, digit)));
    extra += widest - cached(font, char);
  }
  return extra;
}

/** CSS `font` shorthand of a style: `<weight> <size>px <fontStack>`. A font outside the catalogue draws as the default font. */
export function canvasFont(style: MeasureStyle): string {
  const family = fontStack(FONT_CATALOGUE[isFontId(style.font) ? style.font : DEFAULT_FONT_ID]);
  return `${style.weight} ${style.size}px ${family}`;
}

/** White space as CSS `white-space: normal` and `nowrap` collapse it: runs of space, tab, LF, CR and FF become one space, none at either end. No-break spaces stay. */
export function collapseSpaces(text: string): string {
  return text.replace(/[ \t\n\r\f]+/g, ' ').replace(/^ | $/g, '');
}

/** A `TextWidthFn` on one context: sets `font` only when it changes, returns `measureText(text).width`. */
export function contextTextWidth(context: TextContext): TextWidthFn {
  let current: string | null = null;
  return (font, text) => {
    if (font !== current) {
      context.font = font;
      current = font;
    }
    return context.measureText(text).width;
  };
}

/** Which canvas `browserTextWidth(prefer)` uses: `offscreen` when asked for and `OffscreenCanvas` exists; else `element` when `document` exists; else null (the server). */
export function canvasBackend(prefer: CanvasBackend = 'offscreen'): CanvasBackend | null {
  if (prefer === 'offscreen' && typeof OffscreenCanvas !== 'undefined') return 'offscreen';
  return typeof document !== 'undefined' ? 'element' : null;
}

function makeContext(backend: CanvasBackend): TextContext | null {
  return backend === 'offscreen' ? new OffscreenCanvas(1, 1).getContext('2d') : document.createElement('canvas').getContext('2d');
}

/** A `TextWidthFn` on a 1 × 1 canvas of `canvasBackend(prefer)`, made on the first call (never at import or construction). Throws when there is no 2D canvas. */
export function browserTextWidth(prefer: CanvasBackend = 'offscreen'): TextWidthFn {
  let measure: TextWidthFn | null = null;
  return (font, text) => {
    if (measure === null) {
      const backend = canvasBackend(prefer);
      const context = backend === null ? null : makeContext(backend);
      if (context === null) throw new Error('No 2D canvas to measure text on');
      measure = contextTextWidth(context);
    }
    return measure(font, text);
  };
}

export function createCanvasMeasurer(options: CanvasMeasurerOptions = {}): CanvasMeasurer {
  const textWidth = options.textWidth ?? browserTextWidth();
  const maxEntries = options.maxEntries ?? MAX_CACHE_ENTRIES;
  const tabular = options.tabular ?? undefined;
  // Holds raw canvas widths only, keyed by CSS font (with size) and text: all they depend on. The tabular table is fixed per measurer.
  const cache = new Map<string, number>();

  const cached = (font: string, text: string): number => {
    const key = `${font}\n${text}`;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    if (cache.size >= maxEntries) {
      const oldest = cache.keys().next();
      if (!oldest.done) cache.delete(oldest.value);
    }
    const width = textWidth(font, text);
    cache.set(key, width);
    return width;
  };

  /** The glyphs' advance: tabular numbers from the page's table where it has the style's font and weight, else the widest-digit rule. */
  const glyphsWidth = (text: string, style: MeasureStyle, font: string): number => {
    if (style.numerals !== 'tabular') return cached(font, text);
    const fromPage = tabularTextWidth(text, style, tabular, (run) => cached(font, run));
    return fromPage ?? cached(font, text) + widestDigitExtra(text, font, cached);
  };

  const wordsWidth = (text: string, style: MeasureStyle): number => {
    if (!Number.isFinite(style.size) || style.size < 0) return 0;
    const collapsed = collapseSpaces(text);
    if (collapsed === '') return 0;
    const font = canvasFont(style);
    return glyphsWidth(collapsed, style, font) + style.letterSpacing * style.size * Array.from(collapsed).length;
  };

  return Object.freeze({
    id: CANVAS_MEASURER_ID,
    wordsWidth,
    get cacheSize(): number {
      return cache.size;
    },
    lineWidth: (text: string, style: MeasureStyle): number => Math.ceil(wordsWidth(text, style) + style.room),
    wrap: (text: string, style: MeasureStyle, maxWidth: number, maxLines?: number): WrappedText =>
      wrapText(text, style, maxWidth, (line) => wordsWidth(line, style), maxLines),
  });
}
