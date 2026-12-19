import type { Box } from '../verbs/arrange';
import type { ArrangedCell } from '../free/arrange';
import { alignShare, type PanelPlans } from '../free/panel-size';
import { packedBoxes, type PackedEntry } from './leaf-fit';

/**
 * `sizing.match` (TM P8, D6): the panels of one picture's `contents` that name the same match take one width and one
 * height, per axis the largest among them but no longer than the smallest of their cells. Each stays in its own cell,
 * placed by its alignment; a packed entry whose panel changed is packed again. A free picture's `arrange` does not match,
 * and compact panels do not (they have no plan here).
 */

type Size = { width: number; height: number };

const largest = (values: readonly number[]): number => Math.max(...values);
const smallest = (values: readonly number[]): number => Math.min(...values);

/** The ids of each match name among the placed panels, in plan order. */
function matchGroups(boxes: Readonly<Record<string, Box>>, cells: Readonly<Record<string, ArrangedCell>>, plans: PanelPlans): string[][] {
  const groups = new Map<string, string[]>();
  for (const [id, plan] of plans) {
    if (plan.match === undefined || boxes[id] === undefined || cells[id] === undefined) continue;
    groups.set(plan.match, [...(groups.get(plan.match) ?? []), id]);
  }
  return [...groups.values()].filter((ids) => ids.length > 1);
}

/** The size a group takes: per axis, its largest box, at most its smallest cell. */
function matchedSize(ids: readonly string[], boxes: Readonly<Record<string, Box>>, cells: Readonly<Record<string, ArrangedCell>>): Size {
  const along = (axis: keyof Size): number =>
    Math.min(largest(ids.map((id) => (boxes[id] as Box)[axis])), smallest(ids.map((id) => (cells[id] as ArrangedCell).cell[axis])));
  return { width: along('width'), height: along('height') };
}

/** The boxes with every match group at one size (D6); `boxes` itself when no panel changes. */
export function matchedBoxes(boxes: Readonly<Record<string, Box>>, cells: Readonly<Record<string, ArrangedCell>>, plans: PanelPlans, packed: readonly PackedEntry[]): Readonly<Record<string, Box>> {
  const next: Record<string, Box> = { ...boxes };
  const changed = new Set<string>();
  for (const ids of matchGroups(boxes, cells, plans)) {
    const size = matchedSize(ids, boxes, cells);
    for (const id of ids) {
      const box = boxes[id] as Box;
      if (box.width === size.width && box.height === size.height) continue;
      const { cell, align } = cells[id] as ArrangedCell;
      const share = alignShare(align);
      next[id] = { x: cell.x + (cell.width - size.width) * share, y: cell.y + (cell.height - size.height) * share, ...size };
      changed.add(id);
    }
  }
  if (changed.size === 0) return boxes;
  for (const { entry, layout, area, gap } of packed) {
    const { align } = entry;
    if (align === undefined || align === 'spread' || !entry.ids.some((id) => changed.has(id))) continue;
    Object.assign(next, packedBoxes(next, entry.ids, area, layout, align, gap));
  }
  return next;
}
