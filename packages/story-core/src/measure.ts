/**
 * The text measurer seam: how wide a line of text is and how it wraps, in a given text style and project font.
 * The measurer is passed in (never global); without one the engine uses `estimateMeasurer`, which gives the
 * numbers the estimate gave before the seam existed, exactly. Text-and-fonts doc: `story/text-and-fonts.md`.
 */
import { DEFAULT_FONT_ID, FONT_CATALOGUE, drawnWeight, fontOf, isFontId } from './fonts';
import type { FontId } from './fonts';
import { STATEMENT_FONT, TEXT_STYLES, lineHeightOf, textFont, textWeight, twoLineBox } from './text-styles';
import type { LookWeight, TextKind, TextStyleRow } from './text-styles';
import type { LineHeightKeyword, Theme } from './types';
import type { Size } from './verbs/arrange';
import { lineEms, splitLines } from './verbs/letters';

/**
 * How the estimate measures a line. Today's call sites estimate the same text in different ways; each keeps its own,
 * so the estimate gives their numbers exactly. Only `estimateMeasurer` reads it; a real measurer ignores it.
 * - `glyphs`: `textWidth`: letters × an average glyph, with room on both sides, rounded up;
 * - `letters`: the larger of `glyphs` and the letter table with 4% slack, rounded up (`letterWidth`);
 * - `{ slack }`: the letter table × the font size × `slack`, no room, not rounded. With `font: 'box'` the font size is
 *   `textFont(box)` whatever the kind (a fixed `body` too), as the old checks measured every text at its box's font;
 * - `{ fixed }`: `fixed`, whatever the words: a natural size the estimate never measured (a styled text's 560). Room as
 *   `glyphs` and `letters`, so a real measurer gives the words with `STATEMENT_PADDING × box` beside them.
 *
 * `slack` is the estimate's own allowance for its letter table, never room a layout wants: a real measurer ignores it
 * and gives the words alone (`room` 0). Room a layout wants beside the words with every measurer is either `room`
 * (rules `glyphs` and `letters`: `STATEMENT_PADDING × box`) or a factor the caller applies to `lineWidth`'s answer
 * (the compact look: `slack: 1`, then × 1.08), so the estimate's number stays the same and a real measurer keeps the room.
 */
export type EstimateRule = 'glyphs' | 'letters' | { slack: number; font?: 'box' } | { fixed: number };

/** A text style resolved for one text: what a measurer needs. Design pixels. */
export interface MeasureStyle {
  kind: TextKind;
  font: FontId;
  /** Font size. */
  size: number;
  /** The weight the font draws (`drawnWeight` of the asked one). */
  weight: number;
  /** Ems. */
  letterSpacing: number;
  /** A multiple of `size`: the text's keyword, else its row's. */
  lineHeight: number;
  /** How digits are drawn (the row's): a real measurer counts every digit of a `tabular` style as wide. The estimate ignores it. */
  numerals: TextStyleRow['numerals'];
  /** For the estimate only: the height of the box of one line that the size follows (fixed kinds: `size × lineHeight`). */
  box: number;
  /** For the estimate only. */
  estimate: EstimateRule;
  /**
   * Design px the box of one line needs beside the words, both sides together: `STATEMENT_PADDING × box` under the
   * rules `glyphs`, `letters` and `{ fixed }`, 0 under `{ slack }`. The estimate's formulas already hold it and ignore this field;
   * a real measurer adds it in `lineWidth`, never in `wrap`.
   */
  room: number;
}

export interface WrappedText {
  lines: string[];
  /**
   * The widest line as the measurer breaks lines: for the estimate, its `lineWidth` of that line under the style's rule;
   * for a real measurer, the line's words alone, unrounded, without `room`. Equal for both under a `{ slack }` rule (room 0).
   * 0 without lines.
   */
  width: number;
  /** `lines.length × size × lineHeight`. */
  height: number;
  /** A line wider than `maxWidth` (one word that does not fit), or lines cut off by `maxLines`. */
  overflows: boolean;
}

/** Synchronous; the same answer for the same arguments. */
export interface TextMeasurer {
  /** Names the measurer in logs and caches: `estimate` or `canvas`. */
  readonly id: string;
  /** The width of the box one line needs: the words as drawn plus `style.room`. The estimate's formulas hold the same room; a real measurer adds it and rounds up to a whole pixel. */
  lineWidth(text: string, style: MeasureStyle): number;
  /**
   * The words broken into lines no wider than `maxWidth`, at most `maxLines` (omitted: no limit). A real measurer breaks on the words' own widths, without `room`; the estimate breaks on its `lineWidth`.
   * Callers that compare measurers read `lines`, `height` and `overflows` and pass a `{ slack: 1 }` style; never a `{ fixed }` style (the estimate would break every line at `fixed`).
   */
  wrap(text: string, style: MeasureStyle, maxWidth: number, maxLines?: number): WrappedText;
}

/** What the layout of a picture measures with: the measurer and the project's font. */
export interface Measuring {
  measurer: TextMeasurer;
  font: FontId;
}

/** Average glyph width of a statement, in ems, with room to spare. */
const STATEMENT_GLYPH = 0.56;
/** Side padding of a statement, as a share of its height. */
export const STATEMENT_PADDING = 0.4;
/** Room to spare beside a line measured letter by letter. */
const LETTER_SLACK = 1.04;

/** Estimated width of one line of text whose font follows its box `height`, with side padding. */
export function textWidth(text: string, height: number): number {
  return Math.ceil(text.length * STATEMENT_FONT * STATEMENT_GLYPH * height + STATEMENT_PADDING * height);
}

/** `textWidth`, and more for a line of wide letters such as capitals. Only `place`, storyboard specs and the areas path measure so: the other verbs keep their sizes. */
export function letterWidth(text: string, height: number): number {
  return Math.max(textWidth(text, height), Math.ceil((lineEms(text) * LETTER_SLACK * STATEMENT_FONT + STATEMENT_PADDING) * height));
}

/** The style of a text of `kind` in the project's font (a font outside the catalogue, from untyped input, weighs as the default font). `box`: the height of the box of ONE line (box kinds; ignored by fixed kinds), also for a text of two lines. */
export function measureStyle(kind: TextKind, font: FontId, at: { box?: number; look?: LookWeight; lineHeight?: LineHeightKeyword }, estimate: EstimateRule): MeasureStyle {
  const row: TextStyleRow = TEXT_STYLES[kind];
  const id: FontId = isFontId(font) ? font : DEFAULT_FONT_ID;
  const size = row.size === 'box' ? textFont(at.box ?? 0) : row.size;
  const box = at.box ?? size * row.lineHeight;
  return {
    kind,
    font: id,
    size,
    weight: drawnWeight(FONT_CATALOGUE[id], textWeight(kind, at.look)),
    letterSpacing: row.letterSpacing,
    lineHeight: lineHeightOf(kind, at.lineHeight),
    numerals: row.numerals,
    box,
    estimate,
    room: typeof estimate === 'string' || 'fixed' in estimate ? STATEMENT_PADDING * box : 0,
  };
}

/** The estimate's width of one line, by the call site's rule. Reads neither the font nor the weight. */
function estimateWidth(text: string, style: MeasureStyle): number {
  const rule = style.estimate;
  if (rule === 'glyphs') return textWidth(text, style.box);
  if (rule === 'letters') return letterWidth(text, style.box);
  if ('fixed' in rule) return rule.fixed;
  return lineEms(text) * (rule.font === 'box' ? textFont(style.box) : style.size) * rule.slack;
}

/** The estimate: today's numbers, from the letter tables and the box height. */
export const estimateMeasurer: Readonly<TextMeasurer> = Object.freeze({
  id: 'estimate',
  lineWidth: estimateWidth,
  wrap: (text: string, style: MeasureStyle, maxWidth: number, maxLines?: number): WrappedText => wrapText(text, style, maxWidth, (line) => estimateWidth(line, style), maxLines),
});

export const ESTIMATE_MEASURING: Readonly<Measuring> = Object.freeze({ measurer: estimateMeasurer, font: DEFAULT_FONT_ID });

/** The measuring of a project: its font (`fontOf(theme).id`, Inter when omitted or unknown) and the measurer (the estimate by default). */
export function measuringFor(theme: Theme | undefined, measurer: TextMeasurer = estimateMeasurer): Measuring {
  return { measurer, font: fontOf(theme).id };
}

/** One line of `text` in a box `box` high: what `textWidth(text, box)` gives under the estimate (rule `glyphs`). */
export function measuredWidth(measuring: Measuring, text: string, kind: TextKind, box: number, look?: LookWeight): number {
  return measuring.measurer.lineWidth(text, measureStyle(kind, measuring.font, { box, look }, 'glyphs'));
}

/** The box of a text whose one line is `box` high, on one line or split over two: what `textSize(text, box, lines)` gives under the estimate (rule `letters`, the default). */
export function measuredSize(measuring: Measuring, text: string, kind: TextKind, box: number, lines: 1 | 2 = 1, look?: LookWeight, estimate: EstimateRule = 'letters', lineHeight?: LineHeightKeyword): Size {
  const style = measureStyle(kind, measuring.font, { box, look, lineHeight }, estimate);
  const widthOf = (line: string): number => measuring.measurer.lineWidth(line, style);
  if (lines === 1) return { width: widthOf(text), height: box };
  return { width: Math.max(...splitLines(text, widthOf).map(widthOf)), height: box * twoLineBox(lineHeight) };
}

/** Where a line may end: after a space, or after a hyphen between two letters (as browsers break; `3-4` does not). */
const BREAKS = /(?<= )|(?<=\p{L}-)(?=\p{L})/u;

/** Greedy lines of tokens: a token joins the line while the line stays within `maxWidth`. */
function greedyLines(tokens: readonly string[], maxWidth: number, widthOf: (line: string) => number): string[] {
  const { lines, line } = tokens.slice(1).reduce<{ lines: string[]; line: string }>(
    (acc, token) => (widthOf((acc.line + token).trimEnd()) <= maxWidth ? { lines: acc.lines, line: acc.line + token } : { lines: [...acc.lines, acc.line.trimEnd()], line: token }),
    { lines: [], line: tokens[0] },
  );
  return [...lines, line.trimEnd()];
}

/**
 * Greedy line breaking shared by every measurer. `widthOf` is what the lines are broken on: the estimate's `lineWidth`, or a real
 * measurer's words without room; `width` is the widest line by `widthOf`.
 */
export function wrapText(text: string, style: MeasureStyle, maxWidth: number, widthOf: (line: string) => number, maxLines?: number): WrappedText {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  if (collapsed === '') return { lines: [], width: 0, height: 0, overflows: false };
  const all = greedyLines(collapsed.split(BREAKS), maxWidth, widthOf);
  const limit = maxLines === undefined ? all.length : Math.max(1, Math.floor(maxLines));
  const lines = all.slice(0, limit);
  const widths = lines.map(widthOf);
  const width = Math.max(...widths);
  return { lines, width, height: lines.length * style.size * style.lineHeight, overflows: all.length > limit || width > maxWidth };
}
