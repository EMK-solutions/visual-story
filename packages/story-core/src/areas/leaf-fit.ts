import type { Element } from '../types';
import type { Box } from '../verbs/arrange';
import { textSize } from '../verbs/children';
import { ROLE_FACTS } from './roles';
import type { AreaRole, ArrangedContents } from './types';

/**
 * Two placements of a leaf's contents that equal cells get wrong (P4.1b): a text alone in a leaf, which
 * would take its style's small natural box scaled to the leaf's width, and a `row` or `column` packed
 * at one end (`align`), so that a list starts at the top instead of spreading over the whole leaf.
 */

/** How `row` and `column` use their leaf: `spread` gives each element an equal cell (the default); the others pack them at that end. */
export type LineAlign = NonNullable<ArrangedContents['align']>;

/** A height to measure text widths at: large, so the rounding of `textSize` does not count. */
const MEASURE = 1000;

/**
 * The box of a text that stands alone in a leaf: the leaf's width, and one line as high as the leaf allows,
 * at most the role's text height (`autoTextHeight`) and low enough that the words fit across. Centred
 * from top to bottom; the text's own `align` places the words in the box.
 */
export function loneTextBox(element: Element, area: Box, role: AreaRole, unit: number): Box | null {
  const { content } = element;
  if (content.kind !== 'text') return null;
  const lines = content.lines === 2 ? 2 : 1;
  const measured = textSize(content.text, MEASURE, lines);
  const boxPerLine = measured.height / MEASURE;
  const widthPerLine = measured.width / MEASURE;
  const line = Math.min(ROLE_FACTS[role].autoTextHeight * unit, area.height / boxPerLine, widthPerLine > 0 ? area.width / widthPerLine : Infinity);
  const height = line * boxPerLine;
  return { x: area.x, y: area.y + (area.height - height) / 2, width: area.width, height };
}

const SHARE: Readonly<Record<Exclude<LineAlign, 'spread'>, number>> = { start: 0, center: 0.5, end: 1 };

/**
 * The boxes of a `row` or `column` packed at one end of the leaf: each keeps the size it has in its equal
 * cell, the elements follow one another `gap` apart in `ids` order, and stand at the same end across.
 */
export function packedBoxes(boxes: Readonly<Record<string, Box>>, ids: readonly string[], leaf: Box, layout: 'row' | 'column', align: Exclude<LineAlign, 'spread'>, gap: number): Record<string, Box> {
  const placed = ids.filter((id) => boxes[id] !== undefined);
  const along = layout === 'column' ? 'height' : 'width';
  const across = layout === 'column' ? 'width' : 'height';
  const total = placed.reduce((sum, id) => sum + (boxes[id] as Box)[along], 0) + gap * Math.max(0, placed.length - 1);
  const share = SHARE[align];
  let at = (layout === 'column' ? leaf.y : leaf.x) + (leaf[along] - total) * share;
  const next: Record<string, Box> = {};
  for (const id of placed) {
    const box = boxes[id] as Box;
    const cross = (layout === 'column' ? leaf.x : leaf.y) + (leaf[across] - box[across]) * share;
    next[id] = layout === 'column' ? { ...box, x: cross, y: at } : { ...box, x: at, y: cross };
    at += box[along] + gap;
  }
  return next;
}

/** A leaf's box shrunk by `by` on every side, at most a third of its width and height (as the slots helper's `inset`). */
export function insetBox(box: Box, by: number): Box {
  const step = Math.max(0, Math.min(by, box.width / 3, box.height / 3));
  return { x: box.x + step, y: box.y + step, width: box.width - step * 2, height: box.height - step * 2 };
}
