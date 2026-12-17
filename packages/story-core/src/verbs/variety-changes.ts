import type { Camera, Element } from '../types';
import { areaOf, SEEN_OPACITY, type VarietyItem, type VarietySample } from './variety-items';

/** An item moved if its place on the frame changed by more than this share of the frame width. */
const MOVED_SHARE = 0.05;
/** The size of an item changed by this factor or more (or its inverse): it was resized. */
const RESIZE_FACTOR = 1.5;
/** The camera moved or zoomed by more than this share of its width. */
const CAMERA_SHARE = 0.1;
/** A camera is "roughly" an earlier one when its centre and width are within this share of its width. */
const RETURN_SHARE = 0.1;
/** Opacity or highlight that differs by this much changes the emphasis of an item. */
const EMPHASIS_STEP = 0.25;
/** An item emerges from another one when it came from that far beside its own place, as a share of the frame width. Up and down do not count: every plain entrance rises. */
const EMERGE_DISTANCE = 0.05;
/** ... or from a box smaller than this share of its own area. */
const EMERGE_SMALLER = 0.67;

export type ChangeKind = 'build' | 'carry' | 'transform' | 'camera' | 'replace';
export type CameraMove = 'zoomIn' | 'zoomOut' | 'pan';

/** What one move from a spoken hold to the next one did. */
export interface VarietyChange {
  fromSnapshotId: string;
  toSnapshotId: string;
  fromTitle: string;
  toTitle: string;
  /** Empty: nothing changed (a still). */
  kinds: ChangeKind[];
  stayed: string[];
  arrived: string[];
  left: string[];
  resized: number;
  counted: number;
  opened: number;
  emerged: number;
  emphasised: number;
  /** Stats that enter counting up from 0: an entrance, not a transform. */
  countUps: number;
  camera?: CameraMove;
  isReturn: boolean;
}

export interface TransformCounts {
  resized: number;
  counted: number;
  opened: number;
  emerged: number;
  emphasised: number;
}

const centreOf = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }): { x: number; y: number } => ({ x: x + width / 2, y: y + height / 2 });

/** Where a camera's centre stands compared with another one, as a share of the other's width, and how its width changed. */
function shift(from: Camera, to: Camera): { distance: number; zoom: number } {
  const [a, b] = [centreOf(from), centreOf(to)];
  return { distance: Math.hypot(b.x - a.x, b.y - a.y) / from.width, zoom: to.width / from.width - 1 };
}

const isFar = (from: Camera, to: Camera): boolean => {
  const { distance, zoom } = shift(from, to);
  return distance > CAMERA_SHARE || Math.abs(zoom) > CAMERA_SHARE;
};

/** How the camera moved between two holds, looking at every camera in between: the one that went the furthest decides. Undefined when it stayed. */
export function cameraMove(cameras: readonly Camera[]): CameraMove | undefined {
  const [first, last] = [cameras[0], cameras[cameras.length - 1]];
  if (!first || !last) return undefined;
  const far = cameras.filter((camera) => isFar(first, camera));
  if (far.length === 0) return undefined;
  const farthest = isFar(first, last) ? last : far.reduce((best, camera) => (score(first, camera) > score(first, best) ? camera : best));
  const { zoom } = shift(first, farthest);
  if (Math.abs(zoom) <= CAMERA_SHARE) return 'pan';
  return zoom < 0 ? 'zoomIn' : 'zoomOut';
}

const score = (from: Camera, to: Camera): number => {
  const { distance, zoom } = shift(from, to);
  return Math.max(distance, Math.abs(zoom));
};

/** Whether `camera` is roughly `earlier`. */
export const isNear = (camera: Camera, earlier: Camera): boolean => {
  const { distance, zoom } = shift(earlier, camera);
  return distance <= RETURN_SHARE && Math.abs(zoom) <= RETURN_SHARE;
};

const byId = (items: readonly VarietyItem[]): ReadonlyMap<string, VarietyItem> => new Map(items.map((item) => [item.id, item]));

/** Place on the frame, as shares of its width. */
function framePlace(item: VarietyItem, camera: Camera): { x: number; y: number } {
  const { x, y } = centreOf(item.box);
  return { x: (x - camera.x) / camera.width, y: ((y - camera.y) / camera.width) };
}

function hasMoved(before: VarietyItem, after: VarietyItem, cameras: { from: Camera; to: Camera }): boolean {
  const [a, b] = [framePlace(before, cameras.from), framePlace(after, cameras.to)];
  return Math.hypot(b.x - a.x, b.y - a.y) > MOVED_SHARE;
}

/** The size of an item changed by a factor of 1.5 or more, either way. */
function isResized(before: VarietyItem, after: VarietyItem): boolean {
  const [a, b] = [areaOf(before.box), areaOf(after.box)];
  if (a <= 0 || b <= 0) return false;
  return b / a >= RESIZE_FACTOR || b / a <= 1 / RESIZE_FACTOR;
}

/** The number a stat shows in a sample. */
function shownValue(sample: VarietySample, element: Element | undefined): number | undefined {
  if (element?.content.kind !== 'stat') return undefined;
  return sample.states.get(element.id)?.value ?? element.content.value;
}

function isEmphasised(first: VarietySample, second: VarietySample, id: string): boolean {
  const [a, b] = [first.states.get(id), second.states.get(id)];
  if (!a || !b) return false;
  return Math.abs(a.opacity - b.opacity) >= EMPHASIS_STEP || Math.abs((a.highlight ?? 0) - (b.highlight ?? 0)) >= 0.5 || Math.abs((a.dim ?? 0) - (b.dim ?? 0)) >= 0.5;
}

/** Parents that were whole and now have a part that stands off, seen. Such a parent goes on as its parts: it has not left. */
function openedIds(elements: readonly Element[], from: VarietySample, to: VarietySample): Set<string> {
  const parents = new Set<string>();
  for (const { id, parentId } of elements) {
    if (parentId === undefined) continue;
    const after = to.states.get(id);
    if (to.detached.has(id) && !from.detached.has(id) && (after?.opacity ?? 0) >= SEEN_OPACITY) parents.add(parentId);
  }
  return parents;
}

/** New items that come out of an item that was seen: their stored box in the first picture has its centre in that item, and stands beside their final one or is smaller. */
function emergedItems(from: VarietySample, to: VarietySample, arrived: readonly VarietyItem[]): number {
  return arrived.filter((item) => {
    const start = from.states.get(item.id);
    if (!start || start.width <= 0 || start.height <= 0) return false;
    const centre = centreOf(start);
    const host = from.items.find(({ box }) => centre.x > box.x && centre.x < box.x + box.width && centre.y > box.y && centre.y < box.y + box.height);
    if (!host) return false;
    const end = centreOf(item.box);
    const far = Math.abs(end.x - centre.x) / to.camera.width > EMERGE_DISTANCE;
    return far || areaOf(start) < EMERGE_SMALLER * areaOf(item.box);
  }).length;
}

/** Parts of the change that come from items seen on both sides. */
function transformCounts(elements: readonly Element[], from: VarietySample, to: VarietySample, arrived: readonly VarietyItem[]): TransformCounts {
  const [before, after] = [byId(from.items), byId(to.items)];
  const both = [...after.values()].flatMap((item) => {
    const first = before.get(item.id);
    return first ? [{ first, item }] : [];
  });
  const kindOf = new Map(elements.map((element) => [element.id, element]));
  return {
    resized: both.filter(({ first, item }) => isResized(first, item)).length,
    counted: both.filter(({ item }) => {
      const [a, b] = [shownValue(from, kindOf.get(item.id)), shownValue(to, kindOf.get(item.id))];
      return a !== undefined && b !== undefined && Math.abs(a - b) > 1e-9;
    }).length,
    opened: openedIds(elements, from, to).size,
    emerged: emergedItems(from, to, arrived),
    emphasised: both.filter(({ item }) => isEmphasised(from, to, item.id)).length,
  };
}

const sum = (counts: TransformCounts): number => counts.resized + counts.counted + counts.opened + counts.emerged + counts.emphasised;

/** The kinds of a change, from what stayed, came and went. */
function kindsOf(from: VarietySample, to: VarietySample, parts: { stayed: string[]; arrived: string[]; left: string[]; counts: TransformCounts; camera?: CameraMove }): ChangeKind[] {
  const { stayed, arrived, left, counts, camera } = parts;
  const kinds: ChangeKind[] = [];
  const isBuild = left.length === 0 && arrived.length > 0 && camera === undefined;
  const [before, after] = [byId(from.items), byId(to.items)];
  const moved = stayed.some((id) => hasMoved(before.get(id) as VarietyItem, after.get(id) as VarietyItem, { from: from.camera, to: to.camera }));
  if (isBuild) kinds.push('build');
  else if (stayed.length > 0 && (left.length > 0 || arrived.length > 0 || moved)) kinds.push('carry');
  // What is there gets smaller to make room for more: still no more than a build.
  if (sum(counts) - (isBuild ? counts.resized : 0) > 0) kinds.push('transform');
  if (camera !== undefined) kinds.push('camera');
  if (stayed.length === 0 && counts.opened === 0 && !isBuild && (before.size > 0 || after.size > 0)) kinds.push('replace');
  return kinds;
}

/** What changed between two spoken holds. `cameras`: the cameras of both, and of every moment between. */
export function classify(elements: readonly Element[], from: VarietySample, to: VarietySample, cameras: readonly Camera[]): Omit<VarietyChange, 'fromSnapshotId' | 'toSnapshotId' | 'fromTitle' | 'toTitle' | 'isReturn'> {
  const [before, after] = [byId(from.items), byId(to.items)];
  const stayed = [...after.keys()].filter((id) => before.has(id));
  const arrivedItems = to.items.filter(({ id }) => !before.has(id));
  const arrived = arrivedItems.map(({ id }) => id);
  const counts = transformCounts(elements, from, to, arrivedItems);
  const opening = openedIds(elements, from, to);
  const left = [...before.keys()].filter((id) => !after.has(id) && !opening.has(id));
  const camera = cameraMove(cameras);
  const kinds = kindsOf(from, to, { stayed, arrived, left, counts, camera });
  const countUps = arrivedItems.filter(({ id }) => to.states.get(id)?.counting === true).length;
  return { kinds, stayed, arrived, left, ...counts, countUps, ...(camera ? { camera } : {}) };
}
