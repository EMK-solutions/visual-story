import type { TextBox } from '@visual-flow/story-core';

/** Where a text that is dragged comes to rest (TE). Boxes in shares of the view. Pure. */

export type DragKind = 'move' | 'left' | 'right' | 'bottom';

export interface SnapLines {
  x: readonly number[];
  y: readonly number[];
}

export interface Snapped {
  box: TextBox;
  /** The lines it rests on, to be drawn. */
  lines: { x: number | null; y: number | null };
}

/** The smallest box a drag leaves. */
const LEAST = 0.02;

/** The middle of the view, the edges and middles of the boxes around, and of the neighbours. */
export function snapLines(boxes: readonly TextBox[]): SnapLines {
  const lines = (from: 'x' | 'y', size: 'width' | 'height'): number[] => [0.5, ...boxes.flatMap((box) => [box[from], box[from] + box[size] / 2, box[from] + box[size]])];
  return { x: lines('x', 'width'), y: lines('y', 'height') };
}

/** The nearest pair of an edge and a line within reach; null: none. */
function nearest(edges: readonly number[], lines: readonly number[], reach: number): { by: number; line: number } | null {
  const pairs = edges.flatMap((edge) => lines.map((line) => ({ by: line - edge, line }))).filter(({ by }) => Math.abs(by) <= reach);
  return pairs.sort((a, b) => Math.abs(a.by) - Math.abs(b.by))[0] ?? null;
}

const clamp = (value: number, least: number, most: number): number => Math.min(Math.max(value, least), Math.max(least, most));

/** The box dragged by a distance, kept in its room when it has one. */
function dragged(box: TextBox, kind: DragKind, by: { x: number; y: number }, room: TextBox | null): TextBox {
  const right = box.x + box.width;
  const [least, most] = room ? [room.x, room.x + room.width] : [-Infinity, Infinity];
  switch (kind) {
    case 'left': {
      const x = clamp(box.x + by.x, Math.min(least, box.x), right - LEAST);
      return { ...box, x, width: right - x };
    }
    case 'right':
      return { ...box, width: clamp(box.width + by.x, LEAST, Math.max(most, right) - box.x) };
    case 'bottom':
      return { ...box, height: clamp(box.height + by.y, LEAST, room ? Math.max(room.y + room.height, box.y + box.height) - box.y : Infinity) };
    case 'move':
      if (!room) return { ...box, x: box.x + by.x, y: box.y + by.y };
      return {
        ...box,
        x: clamp(box.x + by.x, Math.min(room.x, box.x), Math.max(box.x, most - box.width)),
        y: clamp(box.y + by.y, Math.min(room.y, box.y), Math.max(box.y, room.y + room.height - box.height)),
      };
  }
}

/** The box after a drag, on the lines near it. `reach`: how near, on each axis; 0 for none. */
export function snappedDrag(box: TextBox, kind: DragKind, by: { x: number; y: number }, lines: SnapLines, reach: { x: number; y: number }, room: TextBox | null = null): Snapped {
  const free = dragged(box, kind, by, room);
  const edgesX = kind === 'left' ? [free.x] : kind === 'right' ? [free.x + free.width] : kind === 'move' ? [free.x, free.x + free.width / 2, free.x + free.width] : [];
  const edgesY = kind === 'bottom' ? [free.y + free.height] : kind === 'move' ? [free.y, free.y + free.height / 2, free.y + free.height] : [];
  const x = nearest(edgesX, lines.x, reach.x);
  const y = nearest(edgesY, lines.y, reach.y);
  const pulled = dragged(box, kind, { x: by.x + (x?.by ?? 0), y: by.y + (y?.by ?? 0) }, room);
  return { box: pulled, lines: { x: x?.line ?? null, y: y?.line ?? null } };
}
