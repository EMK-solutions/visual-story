import type { FontId } from './fonts';
import { estimateMeasurer, measureStyle, type MeasureStyle, type Measuring } from './measure';
import { TEXT_STYLES } from './text-styles';
import type { Box } from './verbs/arrange';

/**
 * The lines of a text and the height they need (TM P6). A `body` is drawn at a fixed 30 px with a line height of 1.35 in
 * the units of its resting box, across the whole box, so its height for a width is its wrapped lines × `BODY_LINE`.
 * Product doc: `docs/product-modules/story/text-and-fonts.md`. Imports only the measurer seam and the text styles: never
 * `verbs/children.ts` nor `free/`.
 */

/**
 * Whether a body takes its height from its wrapped lines in arranged cells, at its natural size, in `auto` entries other
 * than a lone body, and in cards: with a real measurer (`scaledMeasurer(1)` counts as real). The estimate keeps today's
 * heights there. A body alone in a leaf takes its wrapped height with every measurer (TM P6, D2, product owner 2026-12-19).
 */
export function hasContentHeights(measuring: Measuring): boolean {
  return measuring.measurer !== estimateMeasurer;
}

/** Height of one line of a body: 30 × 1.35 = 40.5 (world units, as the stage draws it at the resting box). */
export const BODY_LINE: number = TEXT_STYLES.body.size * TEXT_STYLES.body.lineHeight;

/** Natural width of a body (`TEXT_STYLE_SIZES.body.width` in `verbs/children.ts`; a test keeps them equal). */
export const BODY_WIDTH = 560;

/** Rounding allowed when a box's height is counted in whole lines. */
const LINE_ROUNDING = 0.5;

/** The style a body is wrapped with: rule `{ slack: 1 }`, so no room (D1). */
export function bodyStyle(font: FontId): MeasureStyle {
  return measureStyle('body', font, {}, { slack: 1 });
}

/** How many whole lines of a body a box `height` high holds: 0 when it is lower than one line; half a pixel of rounding allowed. */
export function bodyLines(height: number): number {
  return Math.max(0, Math.floor((height + LINE_ROUNDING) / BODY_LINE));
}

/** The lines of a body at `width`: at least 1. */
export function wrappedBodyLines(measuring: Measuring, text: string, width: number): number {
  return Math.max(1, measuring.measurer.wrap(text, bodyStyle(measuring.font), width).lines.length);
}

/** The height a body needs at `width`: its lines × `BODY_LINE`. */
export function bodyHeight(measuring: Measuring, text: string, width: number): number {
  return wrappedBodyLines(measuring, text, width) * BODY_LINE;
}

/** The width a body needs on one line, at most `BODY_WIDTH`. */
export function bodyWidth(measuring: Measuring, text: string): number {
  return Math.min(BODY_WIDTH, measuring.measurer.lineWidth(text, bodyStyle(measuring.font)));
}

const SHARE: Readonly<Record<'start' | 'center' | 'end', number>> = { start: 0, center: 0.5, end: 1 };

/** A body in `cell`: the cell's width, `height` but at most the cell's, placed by `align` (start: top, end: bottom, else centred). */
export function bodyBox(cell: Box, height: number, align: 'start' | 'center' | 'end' = 'center'): Box {
  const placed = Math.min(height, cell.height);
  return { x: cell.x, y: cell.y + (cell.height - placed) * SHARE[align], width: cell.width, height: placed };
}
