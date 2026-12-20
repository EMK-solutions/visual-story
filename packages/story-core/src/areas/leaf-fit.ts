import type { Element } from '../types';
import type { Box } from '../verbs/arrange';
import { ESTIMATE_MEASURING, measuredSize, type Measuring } from '../measure';
import { boxForReadable, textKindOf } from '../text-styles';
import { bodyHeight } from '../text-lines';
import { minTextHeight } from './overflow';
import { TITLE_CARD_LINE, textHeightOf } from './roles';
import type { KnownSizes } from '../free/arrange';
import type { AreaRole, ArrangedContents, ResolvedArea } from './types';

/**
 * Two placements of a leaf's contents that equal cells get wrong (P4.1b): a text alone in a leaf, which
 * would take its style's small natural box scaled to the leaf's width, and a `row` or `column` packed
 * at one end (`align`), so that a list starts at the top instead of spreading over the whole leaf.
 */

/** How `row` and `column` use their leaf: `spread` gives each element an equal cell (the default); the others pack them at that end. */
export type LineAlign = NonNullable<ArrangedContents['align']>;

/** A height to measure text widths at: large, so the rounding of the estimate does not count. */
const MEASURE = 1000;

/**
 * The box of a text that stands alone in a leaf: the leaf's width, and one line as high as the leaf allows,
 * at most the role's text height at the leaf's level (`textHeightOf`) and low enough that the words fit across. Centred
 * from top to bottom; the text's own `align` places the words in the box. A title card (`isTitleCard`: a `main` leaf
 * that is the whole view) has a line of `TITLE_CARD_LINE` instead. The words are measured with `measuring` (omitted: the estimate).
 * Never below `minTextHeight(role)` as seen on the letters (`readableHeight` ≥ the floor; 80, 56 in a footer; × `unit`; the box itself is taller or lower with a `lineHeight`), except a body, unless the leaf is lower: past
 * that floor a long text keeps it and is cut with "…", and the cut check names it (TM P6.4).
 * A body takes the height its wrapped lines need at the leaf's width, at most the leaf's, with every measurer (TM P6.2b, product owner 2026-12-19).
 */
export function loneTextBox(element: Element, area: Box, role: AreaRole, unit: number, level: 1 | 2 | 3 = 1, isTitleCard = false, measuring: Measuring = ESTIMATE_MEASURING): Box | null {
  const { content } = element;
  if (content.kind !== 'text') return null;
  if (content.style === 'body') return centredBody(area, bodyHeight(measuring, content.text, area.width, content.lineHeight));
  const lines = content.lines === 2 ? 2 : 1;
  const measured = measuredSize(measuring, content.text, textKindOf(content), MEASURE, lines, element.look?.weight, undefined, content.lineHeight);
  const boxPerLine = measured.height / MEASURE;
  const widthPerLine = measured.width / MEASURE;
  const roleLine = (isTitleCard ? TITLE_CARD_LINE : textHeightOf(role, level)) * unit;
  const widthLine = widthPerLine > 0 ? area.width / widthPerLine : Infinity;
  // The floor is on the letters: the box that reads as `minTextHeight` (a keyword makes a two-line box taller for the same letters).
  const floorLine = Math.min(roleLine, boxForReadable(content, minTextHeight(role) * unit) / boxPerLine);
  const line = Math.min(roleLine, area.height / boxPerLine, Math.max(widthLine, floorLine));
  const height = line * boxPerLine;
  return { x: area.x, y: area.y + (area.height - height) / 2, width: area.width, height };
}

/** A body across `area`, `height` high but at most the area's, centred from top to bottom. */
function centredBody(area: Box, height: number): Box {
  const placed = Math.min(area.height, height);
  return { x: area.x, y: area.y + (area.height - placed) / 2, width: area.width, height: placed };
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

/** A `row` or `column` entry packed at one end, as placed: its leaf, the box it was packed in, and its gap (world units). */
export interface PackedEntry {
  leaf: ResolvedArea;
  entry: ArrangedContents;
  layout: 'row' | 'column';
  area: Box;
  gap: number;
}

/** Shrunk to `share` of its width and height about its centre. */
const shrunkBy = (box: Box, share: number): Box => ({
  x: box.x + (box.width * (1 - share)) / 2,
  y: box.y + (box.height * (1 - share)) / 2,
  width: box.width * share,
  height: box.height * share,
});

/** The key of a known size: items with equal ones come from one template (or are drawn alike). */
const sizeKey = (size: { width: number; height: number }): string => `${size.width}x${size.height}`;

/**
 * G10: the items of packed `row` and `column` entries that have equal `KnownSizes` entries take the smallest scale among
 * them (`box.width / size.width`), so the tiles of one template have one size in every leaf; each such box shrinks about
 * its centre, and its leaf is packed again.
 */
export function sharedPackedSizes(boxes: Readonly<Record<string, Box>>, packed: readonly PackedEntry[], sizes: KnownSizes): Record<string, Box> {
  const scales = new Map<string, number>();
  const placedIds = packed.flatMap(({ entry }) => entry.ids.filter((id) => boxes[id] !== undefined && sizes.has(id)));
  for (const id of placedIds) {
    const size = sizes.get(id) as { width: number; height: number };
    const scale = (boxes[id] as Box).width / size.width;
    const key = sizeKey(size);
    scales.set(key, Math.min(scales.get(key) ?? Infinity, scale));
  }
  const next: Record<string, Box> = { ...boxes };
  for (const { entry, layout, area, gap } of packed) {
    let isChanged = false;
    for (const id of entry.ids) {
      const size = sizes.get(id);
      const box = next[id];
      if (size === undefined || box === undefined) continue;
      const share = (scales.get(sizeKey(size)) ?? Infinity) / (box.width / size.width);
      if (share >= 1 - 1e-9) continue;
      next[id] = shrunkBy(box, share);
      isChanged = true;
    }
    const align = entry.align;
    if (!isChanged || align === undefined || align === 'spread') continue;
    Object.assign(next, packedBoxes(next, entry.ids, area, layout, align, gap));
  }
  return next;
}
