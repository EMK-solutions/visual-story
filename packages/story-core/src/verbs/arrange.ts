import type { Camera, ElementState, Frame } from '../types';

/**
 * Pure geometry for motion verbs: place a group in a shape, and frame a window.
 * No element ever gets a coordinate from the author; these functions compute them.
 */

export type Arrangement = 'row' | 'column' | 'grid' | 'cycle';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

/** Space between cells, as a share of the cell's larger side. */
const GAP_RATIO = 0.3;
/** Neighbours on a ring keep this much of a cell between them. */
const RING_SPACING = 1.4;
/** A ring sits at least this many cells away from its hub's edge. */
const RING_CLEARANCE = 0.9;
/** Most zoom, in or out, one move may make (competitive analysis §8). */
export const MAX_ZOOM_PER_MOVE = 4;
/** How many times as wide as the frame a map may be drawn when the camera goes into one of its regions, and how much closer such a move may come: a small country needs more than 4. */
export const MAX_MAP_ZOOM = 8;

export function center(box: Box): { x: number; y: number } {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export function inset(box: Box, ratio: number): Box {
  const dx = box.width * ratio;
  const dy = box.height * ratio;
  return { x: box.x + dx, y: box.y + dy, width: box.width - dx * 2, height: box.height - dy * 2 };
}

export function bounds(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) return null;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const box of boxes) {
    left = Math.min(left, box.x);
    top = Math.min(top, box.y);
    right = Math.max(right, box.x + box.width);
    bottom = Math.max(bottom, box.y + box.height);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function contains(outer: Box, inner: Box): boolean {
  const slack = 0.5;
  return (
    inner.x >= outer.x - slack &&
    inner.y >= outer.y - slack &&
    inner.x + inner.width <= outer.x + outer.width + slack &&
    inner.y + inner.height <= outer.y + outer.height + slack
  );
}

/** The smallest window with the frame's aspect that holds `box`, centred on it. */
export function frameWindow(box: Box, frame: Frame): Camera {
  const aspect = frame.designWidth / frame.designHeight;
  const width = Math.max(box.width, box.height * aspect);
  const height = width / aspect;
  const middle = center(box);
  return { x: middle.x - width / 2, y: middle.y - height / 2, width, height };
}

/** The same window, grown or shrunk about its centre to `width`. */
export function resizeWindow(window: Camera, width: number): Camera {
  const height = (window.height / window.width) * width;
  const middle = center(window);
  return { x: middle.x - width / 2, y: middle.y - height / 2, width, height };
}

/** The scale one move makes between two windows, always at least 1. */
export function zoomBetween(from: Camera, to: Camera): number {
  if (from.width === 0 || to.width === 0) return 1;
  return Math.max(from.width / to.width, to.width / from.width);
}

interface ArrangeOptions {
  /** Box the shape is centred in, and fitted to for `row`, `column` and `grid`. */
  stage: Box;
  /** Every member's size. Cells are as large as the largest member. */
  sizes: Record<string, Size>;
  /** Centre of a cycle and the size of what sits there. Omitted: the stage centre. */
  hub?: Box;
  /** A cycle's horizontal radius is this many times its fitted one: a flatter ring for a wide stage. Omitted: 1. */
  stretch?: number;
  /** Space around each member of a cycle, as a share of the member's smaller side. Omitted: from RING_SPACING (0.8). */
  ringGap?: number;
}

/** Boxes for `ids` in `shape`. Members keep their own size, centred in uniform cells. */
export function arrangeBoxes(
  ids: readonly string[],
  shape: Arrangement,
  options: ArrangeOptions,
): Record<string, ElementState> {
  if (ids.length === 0) return {};
  const cell = cellSize(ids, options.sizes);
  const cells =
    shape === 'cycle'
      ? ringCells(ids.length, cell, options.hub ?? centreBox(options.stage), options.stretch ?? 1, options.ringGap ?? (RING_SPACING - 1) * 2)
      : gridCells(ids.length, cell, options.stage, tracks(shape, ids.length));
  const states: Record<string, ElementState> = {};
  ids.forEach((id, index) => {
    const slot = cells[index];
    const size = options.sizes[id] ?? cell;
    if (!slot) return;
    states[id] = {
      x: slot.x - size.width / 2,
      y: slot.y - size.height / 2,
      width: size.width,
      height: size.height,
      opacity: 1,
    };
  });
  return states;
}

function cellSize(ids: readonly string[], sizes: Record<string, Size>): Size {
  let width = 0;
  let height = 0;
  for (const id of ids) {
    const size = sizes[id];
    if (!size) throw new Error(`No size for element "${id}"`);
    width = Math.max(width, size.width);
    height = Math.max(height, size.height);
  }
  return { width, height };
}

function tracks(shape: Exclude<Arrangement, 'cycle'>, count: number): { columns: number; rows: number } {
  if (shape === 'row') return { columns: count, rows: 1 };
  if (shape === 'column') return { columns: 1, rows: count };
  const columns = Math.ceil(Math.sqrt(count));
  return { columns, rows: Math.ceil(count / columns) };
}

/** Cell centres, the whole block centred on the stage. A short last row is centred too. */
function gridCells(count: number, cell: Size, stage: Box, grid: { columns: number; rows: number }): Array<{ x: number; y: number }> {
  const gap = Math.max(cell.width, cell.height) * GAP_RATIO;
  const middle = center(stage);
  const blockHeight = grid.rows * cell.height + (grid.rows - 1) * gap;
  const cells: Array<{ x: number; y: number }> = [];
  for (let index = 0; index < count; index += 1) {
    const row = Math.floor(index / grid.columns);
    const inRow = Math.min(grid.columns, count - row * grid.columns);
    const rowWidth = inRow * cell.width + (inRow - 1) * gap;
    const column = index % grid.columns;
    cells.push({
      x: middle.x - rowWidth / 2 + column * (cell.width + gap) + cell.width / 2,
      y: middle.y - blockHeight / 2 + row * (cell.height + gap) + cell.height / 2,
    });
  }
  return cells;
}

/** Most rounds of widening a ring until no cell touches a neighbour or the hub. */
const RING_ROUNDS = 40;
const RING_GROWTH = 1.06;

/**
 * Even angles from the top, clockwise, on an ellipse sized by width and height
 * separately: wide cards around a wide hub make a flat ring that fits a 16:9
 * view; square icons around a square hub make a circle. The ring widens until
 * no cell touches a neighbour or the hub.
 */
function ringCells(count: number, cell: Size, hub: Box, stretch: number, gapShare: number): Array<{ x: number; y: number }> {
  const middle = center(hub);
  const gap = Math.min(cell.width, cell.height) * gapShare;
  let radiusX = (hub.width / 2 + cell.width / 2 + gap) * stretch;
  let radiusY = hub.height / 2 + cell.height / 2 + gap;
  const at = (index: number, rx: number, ry: number) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
    return { x: middle.x + rx * Math.cos(angle), y: middle.y + ry * Math.sin(angle) };
  };
  for (let round = 0; round < RING_ROUNDS; round += 1) {
    const cells = Array.from({ length: count }, (_, index) => at(index, radiusX, radiusY));
    if (!ringTouches(cells, cell, hub, gap)) return cells;
    radiusX *= RING_GROWTH;
    radiusY *= RING_GROWTH;
  }
  return Array.from({ length: count }, (_, index) => at(index, radiusX, radiusY));
}

function ringTouches(cells: Array<{ x: number; y: number }>, cell: Size, hub: Box, gap: number): boolean {
  const box = (point: { x: number; y: number }): Box => ({
    x: point.x - cell.width / 2 - gap / 2,
    y: point.y - cell.height / 2 - gap / 2,
    width: cell.width + gap,
    height: cell.height + gap,
  });
  const hubBox = hub.width > 0 ? hub : null;
  return cells.some((point, index) => {
    const mine = box(point);
    if (hubBox && intersects(mine, hubBox)) return true;
    const next = cells[(index + 1) % cells.length];
    return cells.length > 1 && next !== undefined && next !== point && intersects(mine, box(next));
  });
}

function intersects(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

function centreBox(stage: Box): Box {
  const middle = center(stage);
  return { x: middle.x, y: middle.y, width: 0, height: 0 };
}

/**
 * `arrangeBoxes`, shrunk uniformly when the shape would spill out of `stage`,
 * unless `shrink` is false (the caller widens the camera instead).
 * A cycle is fitted around its hub, which keeps its own size.
 */
export function arrangeInside(
  ids: readonly string[],
  shape: Arrangement,
  options: ArrangeOptions & { shrink?: boolean },
): Record<string, ElementState> {
  const placed = arrangeBoxes(ids, shape, options);
  const used = bounds(Object.values(placed));
  if (options.shrink === false || !used || contains(options.stage, used)) return placed;
  const scale = Math.min(options.stage.width / used.width, options.stage.height / used.height, 1);
  if (scale >= 1) return placed;
  const sizes: Record<string, Size> = {};
  for (const id of ids) {
    const size = options.sizes[id];
    if (size) sizes[id] = { width: size.width * scale, height: size.height * scale };
  }
  return arrangeBoxes(ids, shape, { ...options, sizes });
}
