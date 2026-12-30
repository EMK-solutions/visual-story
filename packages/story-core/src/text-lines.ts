import type { FontId } from './fonts';
import { estimateMeasurer, measureStyle, type EstimateRule, type MeasureStyle, type Measuring, type TextMeasurer } from './measure';
import { TEXT_STYLES, lineHeightOf, textKindOf, textLineHeight, twoLineBox, type LookWeight, type TextKind } from './text-styles';
import type { Element, LineHeightKeyword } from './types';
import type { Box } from './verbs/arrange';

/**
 * The lines of a text and the height they need (TM P6). A `body` is drawn at a fixed 30 px with a line height of 1.35 (or
 * its `lineHeight` keyword) in the units of its resting box, across the whole box, so its height for a width is its
 * wrapped lines × `bodyLine`.
 * The cut checks of a label (one line, two lines) live here too, shared by the design checks and the shrink.
 * Product doc: `docs/product-modules/story/text-and-fonts.md`. Imports only the measurer seam and the text styles (and
 * types): never `verbs/children.ts` nor `free/`.
 */

/**
 * Whether a body takes its height from its wrapped lines in arranged cells, at its natural size, in `auto` entries other
 * than a lone body, and in cards: with a real measurer (`scaledMeasurer(1)` counts as real). The estimate keeps today's
 * heights there. A body alone in a leaf takes its wrapped height with every measurer (TM P6, D2, product owner 2026-12-19).
 */
export function hasContentHeights(measuring: Measuring): boolean {
  return measuring.measurer !== estimateMeasurer;
}

/** Height of one line of a body: its size (30, or the author's) × its line height (world units, as the stage draws it at the resting box); 40.5 with no keyword. */
export function bodyLine(lineHeight?: LineHeightKeyword, size: number = TEXT_STYLES.body.size): number {
  return size * lineHeightOf('body', lineHeight);
}

/** `bodyLine()`: 30 × 1.35 = 40.5. */
export const BODY_LINE: number = bodyLine();

/** Natural width of a body (`TEXT_STYLE_SIZES.body.width` in `verbs/children.ts`; a test keeps them equal). */
export const BODY_WIDTH = 560;

/** The height of a line's letters, ascenders to descenders, as a share of the font size: Inter's (1.21 em, taken as 1.2). */
const LETTER_EXTENT = 1.2;

/**
 * How much lower than its lines a box may be and still hold the last one: the space under that line's letters in Inter,
 * half of the line height less Inter's letter height (40.5 − 30 × 1.2) / 2 = 2.25 (−3 for `none`). A box 120 high holds 3 lines: their
 * letters end at about 119.4. Other fonts have deeper descenders: in Lora, Manrope, Open Sans and Noto Sans a held last
 * line can lose up to about 1.1 px of its descender tips with no fault (TM P6 phase file, *Risks*).
 */
const lineRounding = (line: number, size: number): number => (line - size * LETTER_EXTENT) / 2;

/** The style a body is wrapped with: rule `{ slack: 1 }`, so no room (D1). */
export function bodyStyle(font: FontId): MeasureStyle {
  return measureStyle('body', font, {}, { slack: 1 });
}

/** How many whole lines of a body a box `height` high holds: a line is held when its letters fit (`lineRounding`); 0 when the box is lower than one line's letters. */
export function bodyLines(height: number, lineHeight?: LineHeightKeyword, size: number = TEXT_STYLES.body.size): number {
  const line = bodyLine(lineHeight, size);
  return Math.max(0, Math.floor((height + lineRounding(line, size)) / line));
}

/** The lines of a body at `width`: at least 1. */
export function wrappedBodyLines(measuring: Measuring, text: string, width: number): number {
  return Math.max(1, measuring.measurer.wrap(text, bodyStyle(measuring.font), width).lines.length);
}

/** The height a body needs at `width`: its lines × `bodyLine`. */
export function bodyHeight(measuring: Measuring, text: string, width: number, lineHeight?: LineHeightKeyword): number {
  return wrappedBodyLines(measuring, text, width) * bodyLine(lineHeight);
}

/** The width a body needs on one line, at most `BODY_WIDTH`. */
export function bodyWidth(measuring: Measuring, text: string): number {
  return Math.min(BODY_WIDTH, measuring.measurer.lineWidth(text, bodyStyle(measuring.font)));
}

/**
 * How much wider than its box a one-line text may measure before it counts as cut, with a real measurer. A real measurer
 * rounds its line up to a whole pixel, at the height seen through the camera, while the layout rounded at the box's own
 * height and the camera then scaled the box: the two can differ by up to a pixel for a box sized exactly to the words. The
 * estimate does not round and grows in step with the box, so it gets no tolerance (P4.fix).
 */
export const CUT_TOLERANCE = 1;

/** The pixels a text may exceed its box by before it counts as cut: 0 for the estimate, `CUT_TOLERANCE` for a real measurer. */
export function cutTolerance(measurer: TextMeasurer): number {
  return measurer === estimateMeasurer ? 0 : CUT_TOLERANCE;
}

/** A caption is drawn in regular letters, narrower than the bold of the per-letter estimate: the caption's slack. Not lower: a link in Inter measures 0.944 of the table, and was cut unseen by the checks at 0.94. */
export const CAPTION_LETTERS = 0.96;

/** The rule a label is measured with for a cut: the letter table at the box's font, with the caption's slack. */
export function labelRule(kind: TextKind): EstimateRule {
  return { slack: kind === 'caption' ? CAPTION_LETTERS : 1, font: 'box' };
}

/**
 * The width a one-line text needs at the player's font size for its box `height`, by the measurer in the project's font.
 * The estimate measures letter by letter at the box's font (`font: 'box'`), as before the measurer.
 */
export function oneLineNeed(measuring: Measuring, text: string, height: number, kind: TextKind, look?: LookWeight): number {
  return measuring.measurer.lineWidth(text, measureStyle(kind, measuring.font, { box: height, look }, labelRule(kind)));
}

/** Whether a two-line text `height` high fits its words on two lines at `width` (the cut tolerance allowed). */
export function twoLineFits(measuring: Measuring, text: string, height: number, kind: TextKind, look: LookWeight | undefined, width: number, lineHeight?: LineHeightKeyword): boolean {
  const style = measureStyle(kind, measuring.font, { box: height / twoLineBox(lineHeight), look, lineHeight }, labelRule(kind));
  return !measuring.measurer.wrap(text, style, width + cutTolerance(measuring.measurer), 2).overflows;
}

/** Whether a one- or two-line label fits its box. `true` for an element that is no text, and for a body (it wraps). */
export function labelFits(measuring: Measuring, element: Element, box: { width: number; height: number }): boolean {
  const { content } = element;
  if (content.kind !== 'text' || content.style === 'body') return true;
  const kind = textKindOf(content);
  const look = element.look?.text?.weight ?? element.look?.weight;
  if (content.lines === 2) return twoLineFits(measuring, content.text, box.height, kind, look, box.width, textLineHeight(content));
  return oneLineNeed(measuring, content.text, box.height, kind, look) <= box.width + cutTolerance(measuring.measurer);
}

const SHARE: Readonly<Record<'start' | 'center' | 'end', number>> = { start: 0, center: 0.5, end: 1 };

/** A body in `cell`: the cell's width, `height` but at most the cell's, placed by `align` (start: top, end: bottom, else centred). */
export function bodyBox(cell: Box, height: number, align: 'start' | 'center' | 'end' = 'center'): Box {
  const placed = Math.min(height, cell.height);
  return { x: cell.x, y: cell.y + (cell.height - placed) * SHARE[align], width: cell.width, height: placed };
}
