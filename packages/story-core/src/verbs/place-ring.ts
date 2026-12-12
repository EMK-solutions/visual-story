import type { ElementState } from '../types';
import type { Box, Size } from './arrange';
import type { ItemSpec } from './place-size';

/**
 * The body layout `ring`: items around a hub, on an ellipse that follows the
 * shape of the area. The hub is larger than the items, so it reads as the centre.
 */

/** The hub's scale, as a multiple of the items'. Crowded rings step down, so their items stay readable. */
const HUB_RATIOS: readonly number[] = [1.3, 1.15, 1];
/** With a `size`, the hub stands out further as long as the items stay this large. */
const PROMINENT_RATIOS: readonly number[] = [1.7, 1.5];
const COMFORTABLE_SCALE = 1;
/** Free space between the hub and each item, in design pixels: enough for a line to show. */
const HUB_GAP_MIN = 64;
/** A wide or tall area does not push the items further than this from the hub. */
const HUB_GAP_MAX = 360;
/** Free space between two items, in design pixels. */
const ITEM_GAP = 32;
const FULL_TURN = 2 * Math.PI;
export const TOP = -Math.PI / 2;
/** The first item stands at the top, unless the ring turned by half a step has room for items this much larger. */
const TURN_GAIN = 1.1;
/** The scales tried, largest first. */
const MAX_SCALE = 3;
const SCALE_STEP = 0.98;
const MIN_SCALE = 0.3;
const EPSILON = 1e-6;

export interface RingOptions {
  unit: number;
  /** The items' scale, given the largest that fits. */
  itemScale: (fit: number) => number;
  /** The hub's own scale when the ring has room for it. Omitted: it follows the items. */
  hubScale?: number;
  /** The hub may stand out further than its usual ratio. */
  isProminent?: boolean;
  /** Largest font size of a label in the ring. */
  textLimit?: number;
  /** An item, or the hub, that is this much larger than it would be. */
  lead?: { id: string; by: number };
}

/** The boxes of the hub and the items, or null when they do not fit at any scale. */
export function placeRing(main: string, items: readonly string[], area: Box, specs: Readonly<Record<string, ItemSpec>>, options: RingOptions): Record<string, ElementState> | null {
  const boxes = fittedRing(main, items, area, specs, options);
  return boxes && options.lead?.id === main ? aroundLargerHub(boxes, main, items, area, specs, options, options.lead.by) : boxes;
}

/** The items keep this much of their size when the hub grows. */
const KEPT_SIZE = 0.6;
/** The free space between a larger hub and each item. */
const LARGER_HUB_GAP = 40;

/** The ring with its hub `by` times larger, and the items as large as that leaves room for; null when they get too small. */
function aroundLargerHub(boxes: Record<string, ElementState>, main: string, items: readonly string[], area: Box, specs: Readonly<Record<string, ItemSpec>>, { unit }: RingOptions, by: number): Record<string, ElementState> | null {
  const scaleOf = (id: string): number => (boxes[id]?.width ?? 0) / (specs[id]?.size.width ?? 1);
  const before = scaleOf(items[0] ?? '');
  const at = (scale: number, start: number) => ringAt(main, items, area, specs, { item: scale, hub: scaleOf(main) * by }, start, unit, () => 1, true);
  const starts = [TOP, turnedBy(items.length)].map((start) => ({ start, scale: Math.min(before, largestFit((scale) => at(scale, start))) }));
  const best = starts.reduce((most, each) => (each.scale > most.scale * TURN_GAIN ? each : most));
  const smallest = Math.max(before * KEPT_SIZE, ...items.map((id) => specs[id]?.min ?? 0));
  return best.scale >= smallest ? at(best.scale, best.start) : null;
}

const turnedBy = (count: number): number => TOP - FULL_TURN / count / 2;

/** The largest ring that fits. An item of `lead` is larger than the others; a hub is not yet. */
function fittedRing(main: string, items: readonly string[], area: Box, specs: Readonly<Record<string, ItemSpec>>, options: RingOptions): Record<string, ElementState> | null {
  const crowded: Array<Record<string, ElementState>> = [];
  const leadOf = (id: string): number => (id !== main && options.lead?.id === id ? options.lead.by : 1);
  const limit = (options.textLimit ?? Infinity) / (specs[main]?.font ?? 1);
  for (const ratio of [...(options.isProminent ? PROMINENT_RATIOS : []), ...HUB_RATIOS]) {
    const at = (scale: number, start: number) => ringAt(main, items, area, specs, { item: scale, hub: hubScale(main, items, specs, scale, ratio, options) }, start, options.unit, leadOf);
    const turned = turnedBy(items.length);
    const [fitTop, fitTurned] = [TOP, turned].map((start) => largestFit((scale) => at(scale, start))) as [number, number];
    const start = fitTurned > fitTop * TURN_GAIN ? turned : TOP;
    const fit = Math.max(fitTop, start === turned ? fitTurned : 0);
    if (fit === 0) continue;
    const smallest = Math.max(0, ...items.map((id) => specs[id]?.min ?? 0));
    const scale = Math.min(fit, options.itemScale(fit), specs[main]?.font ? Math.max(smallest, limit / ratio) : Infinity);
    const boxes = at(scale, start);
    if (!boxes) continue;
    const needed = PROMINENT_RATIOS.includes(ratio) ? Math.max(smallest, COMFORTABLE_SCALE) : smallest;
    if (scale >= needed) return boxes;
    crowded.push(boxes);
  }
  // Nothing readable: the caller names the item that is too small.
  return crowded.at(-1) ?? null;
}

/** The hub follows the items; its icon is never smaller than theirs. A scale of its own only gives way when the items do. */
function hubScale(main: string, items: readonly string[], specs: Readonly<Record<string, ItemSpec>>, scale: number, ratio: number, options: RingOptions): number {
  const hub = specs[main];
  if (options.hubScale !== undefined) return options.hubScale * Math.min(1, scale);
  const largestIcon = Math.max(0, ...items.map((id) => specs[id]?.icon ?? 0));
  const byIcon = hub?.icon ? largestIcon / hub.icon : 0;
  return Math.max(scale * ratio, scale * byIcon, hub?.min ?? 0);
}

/** The largest scale at which the ring fits, or 0. */
export function largestFit(at: (scale: number) => unknown): number {
  for (let scale = MAX_SCALE; scale >= MIN_SCALE; scale *= SCALE_STEP) if (at(scale)) return scale;
  return 0;
}

const grown = (size: Size, scale: number): Size => ({ width: size.width * scale, height: size.height * scale });

/** Where the items stand on a circle of radius 1: evenly and clockwise from the start angle. */
export function directions(count: number, start: number): Array<{ x: number; y: number }> {
  return Array.from({ length: count }, (_, index) => {
    const angle = start + (index * FULL_TURN) / count;
    return { x: Math.cos(angle), y: Math.sin(angle) };
  });
}

/** The ring at one scale, as wide and as high as the area allows, centred in it; null when something is too close or sticks out. `isHubLarger`: the hub is the one element drawn larger. */
function ringAt(main: string, items: readonly string[], area: Box, specs: Readonly<Record<string, ItemSpec>>, scales: { item: number; hub: number }, start: number, unit: number, leadOf: (id: string) => number, isHubLarger = false): Record<string, ElementState> | null {
  const sizeOf = (id: string, scale: number): Size => grown(specs[id]?.size ?? { width: 0, height: 0 }, scale);
  const hub = sizeOf(main, scales.hub);
  const sizes = items.map((id) => sizeOf(id, scales.item * leadOf(id)));
  const cell = { width: Math.max(...sizes.map((size) => size.width)), height: Math.max(...sizes.map((size) => size.height)) };
  const spots = directions(items.length, start);
  const across = axis(spots.map(({ x }) => x), area.width, cell.width, hub.width, unit);
  const down = axis(spots.map(({ y }) => y), area.height, cell.height, hub.height, unit);
  const middle = { x: area.x + area.width / 2 + across.shift, y: area.y + area.height / 2 + down.shift };
  const boxAt = (x: number, y: number, size: Size): ElementState => ({ x: x - size.width / 2, y: y - size.height / 2, ...size, opacity: 1 });
  // A large hub moves up or down as far as it must to stay in the area; three items leave it off the middle.
  const hubY = isHubLarger ? Math.max(area.y + hub.height / 2, Math.min(area.y + area.height - hub.height / 2, middle.y)) : middle.y;
  const hubBox = boxAt(middle.x, hubY, hub);
  const boxes = spots.map((spot, index) => boxAt(middle.x + spot.x * across.radius, middle.y + spot.y * down.radius, sizes[index] as Size));
  const isApart = boxes.every((box, index) => areApart(box, hubBox, (isHubLarger ? LARGER_HUB_GAP : HUB_GAP_MIN) * unit) && boxes.slice(index + 1).every((other) => areApart(box, other, ITEM_GAP * unit)));
  if (!isApart || ![hubBox, ...boxes].every((box) => isInside(box, area))) return null;
  return { [main]: hubBox, ...Object.fromEntries(items.map((id, index) => [id, boxes[index] as ElementState])) };
}

/** The radius along one axis, and how far the hub moves from the middle so that the items are centred in the area. */
export function axis(spots: readonly number[], room: number, cell: number, hub: number, unit: number): { radius: number; shift: number } {
  const [low, high] = [Math.min(...spots), Math.max(...spots)];
  const most = hub / 2 + cell / 2 + HUB_GAP_MAX * unit;
  const radius = high - low > EPSILON ? Math.min(most, Math.max(0, room - cell) / (high - low)) : 0;
  return { radius, shift: (-(low + high) / 2) * radius };
}

/** Free space of at least `gap` between two boxes, to the side or above. */
function areApart(a: Box, b: Box, gap: number): boolean {
  const across = Math.max(a.x, b.x) - Math.min(a.x + a.width, b.x + b.width);
  const down = Math.max(a.y, b.y) - Math.min(a.y + a.height, b.y + b.height);
  return Math.max(across, down) >= gap - EPSILON;
}

function isInside(box: Box, area: Box): boolean {
  return box.x >= area.x - EPSILON && box.y >= area.y - EPSILON && box.x + box.width <= area.x + area.width + EPSILON && box.y + box.height <= area.y + area.height + EPSILON;
}
