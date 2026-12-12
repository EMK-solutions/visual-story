import type { ElementState } from '../../types';
import { boxEdgePoint } from '../../stroke';
import type { Box, Size } from '../arrange';
import type { ItemSpec } from '../place-size';
import { assertReadable, bodyIds, counted, groupScale, specOf, type GeometryContext, type LayoutWords } from '../place-tracks';
import type { PlaceBody } from '../place-types';
import type { LayoutGeometry, PlaceLink, PlacedBody } from './types';

/**
 * The layout `cycle`: the items stand on a circle, clockwise from the top, as wide and
 * as high as the area allows, with an arrow from each to the next and from the last
 * back to the first.
 */

const LEAST_ITEMS = 3;
const MOST_ITEMS = 8;
/** What shows of an arrow, in design pixels at least: the line between the two boxes it joins. */
const ARROW_MIN = 60;
/** Free space between two items, in design pixels. */
const ITEM_GAP = 32;
/** The items do not spread further than this beyond their own size, in design pixels, in a wide area. */
const SPREAD_MAX = 360;
const TOP = -Math.PI / 2;
const FULL_TURN = 2 * Math.PI;
const MAX_SCALE = 3;
const SCALE_STEP = 0.98;
const MIN_SCALE = 0.3;
const EPSILON = 1e-6;
const WORDS: LayoutWords = { in: 'a cycle', advice: 'fewer items, or a grid' };

type Specs = Readonly<Record<string, ItemSpec>>;
interface Point {
  x: number;
  y: number;
}

/** Where the items stand on a circle of radius 1: evenly and clockwise from the top. */
const directions = (count: number): Point[] =>
  Array.from({ length: count }, (_, index) => ({ x: Math.cos(TOP + (index * FULL_TURN) / count), y: Math.sin(TOP + (index * FULL_TURN) / count) }));

/** The radius along one axis, and how far the circle moves from the middle so that the items are centred in the area. */
function axis(spots: readonly number[], room: number, cell: number, unit: number): { radius: number; shift: number } {
  const [low, high] = [Math.min(...spots), Math.max(...spots)];
  const radius = high - low > EPSILON ? Math.min(cell + SPREAD_MAX * unit, Math.max(0, room - cell) / (high - low)) : 0;
  return { radius, shift: (-(low + high) / 2) * radius };
}

const centreOf = (box: Box): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
const isInside = (box: Box, area: Box): boolean => box.x >= area.x - EPSILON && box.y >= area.y - EPSILON && box.x + box.width <= area.x + area.width + EPSILON && box.y + box.height <= area.y + area.height + EPSILON;

function isApart(a: Box, b: Box, gap: number): boolean {
  const across = Math.max(a.x, b.x) - Math.min(a.x + a.width, b.x + b.width);
  const down = Math.max(a.y, b.y) - Math.min(a.y + a.height, b.y + b.height);
  return Math.max(across, down) >= gap - EPSILON;
}

/** Whether the segment touches the box (Liang-Barsky). */
function crosses(from: Point, to: Point, box: Box): boolean {
  let [low, high] = [0, 1];
  for (const [delta, start, min, max] of [[to.x - from.x, from.x, box.x, box.x + box.width], [to.y - from.y, from.y, box.y, box.y + box.height]] as const) {
    if (Math.abs(delta) < EPSILON) {
      if (start < min || start > max) return false;
      continue;
    }
    const [near, far] = [(min - start) / delta, (max - start) / delta].sort((a, b) => a - b) as [number, number];
    low = Math.max(low, near);
    high = Math.min(high, far);
    if (low > high) return false;
  }
  return true;
}

/** The visible part of the arrow from one box to the next: from edge to edge, on the line through their centres. */
const arrowBetween = (from: Box, to: Box): [Point, Point] => [boxEdgePoint(from as ElementState, centreOf(to)), boxEdgePoint(to as ElementState, centreOf(from))];

/** The boxes at one scale, or null when two are too close, an arrow is too short or runs over a box, or something sticks out. */
function ringAt(ids: readonly string[], area: Box, sizes: readonly Size[], unit: number, isLinked: boolean): Box[] | null {
  const cell = { width: Math.max(...sizes.map(({ width }) => width)), height: Math.max(...sizes.map(({ height }) => height)) };
  const spots = directions(ids.length);
  const across = axis(spots.map(({ x }) => x), area.width, cell.width, unit);
  const down = axis(spots.map(({ y }) => y), area.height, cell.height, unit);
  const middle = { x: area.x + area.width / 2 + across.shift, y: area.y + area.height / 2 + down.shift };
  const boxes = spots.map((spot, index) => {
    const size = sizes[index] as Size;
    return { x: middle.x + spot.x * across.radius - size.width / 2, y: middle.y + spot.y * down.radius - size.height / 2, ...size };
  });
  const isClear = boxes.every((box, index) => isInside(box, area) && boxes.slice(index + 1).every((other) => isApart(box, other, ITEM_GAP * unit)));
  if (!isClear) return null;
  if (!isLinked) return boxes;
  const arrowsFit = boxes.every((box, index) => {
    const next = (index + 1) % boxes.length;
    const [start, end] = arrowBetween(box, boxes[next] as Box);
    const isLong = Math.hypot(end.x - start.x, end.y - start.y) >= ARROW_MIN * unit - EPSILON;
    return isLong && boxes.every((other, at) => at === index || at === next || !crosses(start, end, other));
  });
  return arrowsFit ? boxes : null;
}

/** The largest scale at which the ring fits, or 0. */
function largestFit(at: (scale: number) => unknown): number {
  for (let scale = MAX_SCALE; scale >= MIN_SCALE; scale *= SCALE_STEP) if (at(scale)) return scale;
  return 0;
}

function place(body: PlaceBody, area: Box, { specs, unit, textLimit, factor }: GeometryContext): PlacedBody {
  const { items } = bodyIds(body);
  const isLinked = body.connect ?? true;
  const lead = (id: string): number => (id === body.bigger ? factor : 1);
  const sizesAt = (scale: number): Size[] => items.map((id) => ({ width: specOf(specs, id).size.width * scale * lead(id), height: specOf(specs, id).size.height * scale * lead(id) }));
  const at = (scale: number): Box[] | null => ringAt(items, area, sizesAt(scale), unit, isLinked);
  const fit = largestFit(at);
  if (fit === 0) throw new Error(`"place": ${counted(items.length)} in ${WORDS.in}. Use ${WORDS.advice}`);
  const scale = Math.min(fit, groupScale(body, items, fit, specs, { textLimit, isTiled: false }));
  const boxes = at(scale) ?? at(fit) ?? [];
  assertReadable(WORDS, items.length, Object.fromEntries(items.map((id) => [id, scale * lead(id)])), specs);
  return { boxes: Object.fromEntries(items.map((id, index) => [id, { ...(boxes[index] as Box), opacity: 1 }])), links: isLinked ? links(items) : [] };
}

/** An arrow from each item to the next, and from the last back to the first. */
const links = (items: readonly string[]): PlaceLink[] => items.map((from, index) => ({ from, to: items[(index + 1) % items.length] as string, arrow: 'end' }));

export const CYCLE: LayoutGeometry = {
  reads: ['items', 'connect'],
  needsMain: false,
  words: WORDS,
  assert(body) {
    const { items } = bodyIds(body);
    if (items.length < LEAST_ITEMS) throw new Error('"place": a cycle needs at least three items; use sequence for two');
    if (items.length > MOST_ITEMS) throw new Error(`"place": ${counted(items.length)} in ${WORDS.in}: at most ${MOST_ITEMS} stand on it. Use ${WORDS.advice}`);
  },
  place,
  cells: (body, area) => Object.fromEntries(bodyIds(body).items.map((id) => [id, { width: area.width / 3, height: area.height / 3 }])),
};

