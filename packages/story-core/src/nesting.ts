import { fromView, toView, type MoveCameras } from './anchor';
import { easeProgress, interpolateElementState, windowProgress, type MotionSample } from './interpolate';
import { partsMap } from './maps/stack';
import { pictureTilt } from './maps/tilt';
import { stretchAxes } from './child-stretch';
import type { Element, ElementState, TimingWindow } from './types';

/**
 * Nested elements. A child (`Element.parentId`) that is attached stores its box
 * as fractions (0–1) of its parent's box, so a move that changes only the parent
 * carries the whole composite. A detached child (`ElementState.detached`) stores
 * a world box. Playback resolves every state to world boxes here, before anything
 * downstream (connectors, renderers) reads them.
 */

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Shares of a parent's box this close are the same. */
const SAME_SHARE = 1e-6;
const HIDDEN: ElementState = { x: 0, y: 0, width: 0, height: 0, opacity: 0 };

/** Elements with every parent before its children. Throws on an unknown parent or a cycle. */
export function parentOrder(elements: readonly Element[]): Element[] {
  const byId = new Map(elements.map((element) => [element.id, element]));
  const placed = new Set<string>();
  const ordered: Element[] = [];
  const visit = (element: Element, trail: readonly string[]): void => {
    if (placed.has(element.id)) return;
    if (trail.includes(element.id)) {
      throw new Error(`Elements nest in a cycle: ${[...trail, element.id].join(' → ')}`);
    }
    if (element.parentId != null) {
      const parent = byId.get(element.parentId);
      if (!parent) throw new Error(`Element "${element.id}": unknown parent "${element.parentId}"`);
      visit(parent, [...trail, element.id]);
    }
    placed.add(element.id);
    ordered.push(element);
  };
  for (const element of elements) visit(element, []);
  return ordered;
}

/** How deep each element sits: 0 for a top-level element, 1 for its child, and so on. */
export function nestingDepths(elements: readonly Element[]): Record<string, number> {
  const depths: Record<string, number> = {};
  for (const element of parentOrder(elements)) {
    depths[element.id] = element.parentId != null ? (depths[element.parentId] ?? 0) + 1 : 0;
  }
  return depths;
}

/** Children of `parentId`, in story order. */
export function childrenOf(elements: readonly Element[], parentId: string): Element[] {
  return elements.filter((element) => element.parentId === parentId);
}

/** True when `state` is stored relative to the element's parent. */
export function isAttached(element: Element, state: ElementState | undefined): boolean {
  return element.parentId != null && state != null && state.detached !== true;
}

/** A box stored as fractions of `parent`, in world coordinates. Opacity multiplies. */
export function toWorld(relative: ElementState, parent: Rect & { opacity?: number }): ElementState {
  const { detached: _detached, ...rest } = relative;
  return {
    ...rest,
    x: parent.x + relative.x * parent.width,
    y: parent.y + relative.y * parent.height,
    width: relative.width * parent.width,
    height: relative.height * parent.height,
    opacity: relative.opacity * (parent.opacity ?? 1),
  };
}

/** A world box as fractions of `parent`. A parent with no width or height gives 0. */
export function toRelative(world: ElementState, parent: Rect): ElementState {
  const share = (value: number, length: number): number => (length === 0 ? 0 : value / length);
  return {
    ...world,
    x: share(world.x - parent.x, parent.width),
    y: share(world.y - parent.y, parent.height),
    width: share(world.width, parent.width),
    height: share(world.height, parent.height),
  };
}

/**
 * World boxes for one still. An attached child whose parent has no box in the
 * still has none either. A part that stands off its tilted map has `tilt` 0 there,
 * so it can be told from one in its place, which has none of its own.
 */
export function resolveWorldStates(
  elements: readonly Element[],
  states: Readonly<Record<string, ElementState>>,
): Record<string, ElementState> {
  const world: Record<string, ElementState> = {};
  for (const element of parentOrder(elements)) {
    const state = states[element.id];
    if (!state) continue;
    if (!isAttached(element, state)) {
      const isOffMap = element.parentId != null && mapTilt(elements, element, states) > 0;
      world[element.id] = isOffMap ? { ...stripDetached(state), tilt: 0 } : stripDetached(state);
      continue;
    }
    const parent = world[element.parentId as string];
    if (parent) world[element.id] = toWorld(state, parent);
  }
  return world;
}

/** The tilt of the map that an element is a part of, at any depth. 0 for one that is no part of a map. */
function mapTilt(elements: readonly Element[], { parentId }: Element, states: Readonly<Record<string, ElementState>>): number {
  const parent = elements.find(({ id }) => id === parentId);
  if (!parent) return 0;
  return parent.content.kind === 'map' ? (states[parent.id]?.tilt ?? 0) : mapTilt(elements, parent, states);
}

export interface NestedMove {
  from: Readonly<Record<string, ElementState>>;
  to: Readonly<Record<string, ElementState>>;
  /** Progress of one element inside the move, 0 to 1 (its timing window already applied). */
  progressOf: (element: Element) => number;
  /** Progress of the whole move, as the camera has it, without a window: the tilt of the maps follows it. */
  progress: number;
  /** The same for its opacity alone, where that has a window of its own. */
  opacityOf?: (element: Element) => number | undefined;
  motion: MotionSample;
  /** The two cameras of the move and the camera of this moment: an element anchored to the view blends where it is seen (F4). */
  cameras?: MoveCameras;
  /** Replaces a top-level element's two ends, such as the `return` note slide. */
  endsOf?: (element: Element, from: ElementState | undefined, to: ElementState | undefined) => { from: ElementState; to: ElementState } | null;
}

/**
 * World boxes part-way through a move.
 * - A top-level element interpolates its own two ends.
 * - A child attached at both ends interpolates its relative box, then rides its
 *   parent's interpolated box, so it never drifts out of the composite.
 * - A child detached at either end interpolates between its two world boxes, so it
 *   flies out of (or back into) its parent smoothly and may resize.
 * - So do markers and all labels on a map that grows in its half of the view: they keep their size.
 * - So do the labels of a region that leaves its map or comes back, when they stand at
 *   another place by it then: size and place of the name would else follow the product of
 *   two curves, and it would grow beyond both its sizes half-way.
 */
export function blendNested(elements: readonly Element[], move: NestedMove): Record<string, ElementState> {
  const world: Record<string, ElementState> = {};
  let ends: { from: Record<string, ElementState>; to: Record<string, ElementState> } | null = null;
  const worldEnds = (): { from: Record<string, ElementState>; to: Record<string, ElementState> } => {
    ends ??= { from: resolveWorldStates(elements, move.from), to: resolveWorldStates(elements, move.to) };
    return ends;
  };
  const regions = new Set(elements.filter(({ content }) => content.kind === 'map-region').map(({ id }) => id));
  const onMap = sizedOnMaps(elements);
  const keepsSizeIn = sizedOnPanels(elements);
  const byId = new Map(elements.map((element) => [element.id, element]));
  for (const element of parentOrder(elements)) {
    const from = move.from[element.id];
    const to = move.to[element.id];
    if (!from && !to) continue;
    const t = move.progressOf(element);
    const fade = move.opacityOf?.(element);
    if (element.parentId == null) {
      const custom = move.endsOf?.(element, from, to) ?? null;
      const [start, end] = [custom?.from ?? from, custom?.to ?? to];
      const { cameras } = move;
      const blended =
        element.anchor === 'view' && cameras !== undefined
          ? betweenInView(start, end, t, move.motion, cameras, fade)
          : between(start, end, t, move.motion, fade);
      world[element.id] = stripDetached(blended);
      continue;
    }
    if (from?.detached !== true && to?.detached !== true && !changesSide(element, move, regions) && !keepsSizeOnMap(element, move, onMap)) {
      const parent = world[element.parentId];
      if (!parent) continue;
      const relative = toWorld(between(from, to, t, move.motion, fade), parent);
      const kept = keepsSizeIn.get(element.id);
      world[element.id] = (kept ? keptSize(element, kept, relative, worldEnds(), move, byId) : null) ?? relative;
      continue;
    }
    const both = worldEnds();
    const start = both.from[element.id];
    const end = both.to[element.id];
    if (start || end) world[element.id] = between(start, end, t, move.motion, fade);
  }
  return withHeights(elements, move, withTilts(elements, move, world));
}

const VISIBLE = 0.01;
/** A country that opens into its parts lies down before they come over it, and rises when they are gone. */
const DOWN_FIRST: TimingWindow = { start: 0, end: 0.3 };
const UP_LAST: TimingWindow = { start: 0.7, end: 1 };

/**
 * The boxes with the heights of the raised countries, where these don't go along with the colour.
 * On a map that comes or goes a country stands as high as where the map shows, so it never moves
 * while the map fades. Under the map of its parts it lies flat.
 */
function withHeights(elements: readonly Element[], { from, to, progress, motion }: NestedMove, world: Record<string, ElementState>): Record<string, ElementState> {
  const shows = (states: Readonly<Record<string, ElementState>>, id: string): boolean => (states[id]?.opacity ?? 0) > VISIBLE;
  const changed = elements.flatMap(({ id, parentId, content }): Array<[string, ElementState]> => {
    const [state, before, after] = [world[id], from[id], to[id]];
    if (!state || parentId == null || content.kind !== 'map-region' || (before?.raise ?? 0) === (after?.raise ?? 0) || before?.detached || after?.detached) return [];
    const parts = partsMap(elements, content.region);
    if (parts === undefined || shows(from, parts) === shows(to, parts)) {
      return shows(from, parentId) === shows(to, parentId) ? [] : [[id, { ...state, raise: (shows(from, parentId) ? before : after)?.raise ?? 0 }]];
    }
    const share = easeProgress(motion.ease ?? 'settle', windowProgress(progress, shows(to, parts) ? DOWN_FIRST : UP_LAST));
    return [[id, { ...state, raise: (before?.raise ?? 0) + ((after?.raise ?? 0) - (before?.raise ?? 0)) * share }]];
  });
  return changed.length === 0 ? world : { ...world, ...Object.fromEntries(changed) };
}

/**
 * The boxes with the tilt of the maps. All maps share one, which goes along with the camera from
 * that of the one still to that of the other. A still without a map takes that of the other, so a
 * map never tips while it comes or goes. A part that leaves its map or comes back has a tilt of its
 * own, which goes along with the part: it straightens on its way. The same object when both stills are flat.
 */
function withTilts(elements: readonly Element[], { from, to, progress, progressOf, motion }: NestedMove, world: Record<string, ElementState>): Record<string, ElementState> {
  const [start, end] = [pictureTilt(elements, from), pictureTilt(elements, to)];
  const [before, after] = [start ?? end ?? 0, end ?? start ?? 0];
  if (before === 0 && after === 0) return world;
  const along = (first: number, last: number, t: number): number => first + (last - first) * easeProgress(motion.ease ?? 'settle', t);
  const tilt = along(before, after, progress);
  const parents = new Map(elements.map((element) => [element.id, element]));
  const isOfMap = ({ parentId }: Element): boolean => {
    const parent = parentId == null ? undefined : parents.get(parentId);
    return parent !== undefined && (parent.content.kind === 'map' ? parent.parentId == null : isOfMap(parent));
  };
  const tilted = elements.flatMap((element): Array<[string, ElementState]> => {
    const { id, parentId, content } = element;
    const state = world[id];
    if (!state) return [];
    if (content.kind === 'map' && parentId == null) return tilt > 0 ? [[id, { ...state, tilt }]] : [];
    const isOff = [from[id] ?? to[id], to[id] ?? from[id]].map((each) => each?.detached === true);
    if (!isOff.includes(true) || !isOfMap(element)) return [];
    return [[id, { ...state, tilt: along(isOff[0] ? 0 : before, isOff[1] ? 0 : after, progressOf(element)) }]];
  });
  return { ...world, ...Object.fromEntries(tilted) };
}

/** Panel paper (`free/panel.ts`): a light panel is a plate, a dark one a group that lays out nothing itself (a box of the `group` verb has a layout). */
const isPanelPaper = ({ content }: Element): boolean => content.kind === 'plate' || (content.kind === 'group' && content.layout === undefined);

/** The axes on which a child of a panel keeps its length (TM P8, D4). */
interface KeptAxes {
  width: boolean;
  height: boolean;
}

/**
 * The children of panels that keep their length on one axis at least, with those axes (`stretchAxes`): an icon, a figure,
 * a drawing or a circle on both, a text that is not a body on its height (its letters follow its box height).
 */
function sizedOnPanels(elements: readonly Element[]): ReadonlyMap<string, KeptAxes> {
  const panels = new Set(elements.filter(isPanelPaper).map(({ id }) => id));
  return new Map(
    elements.flatMap((element): Array<[string, KeptAxes]> => {
      if (element.parentId == null || !panels.has(element.parentId)) return [];
      const axes = stretchAxes(element);
      return axes.width && axes.height ? [] : [[element.id, { width: !axes.width, height: !axes.height }]];
    }),
  );
}

/** The top-level element a child belongs to. */
function rootOf(element: Element, byId: ReadonlyMap<string, Element>): Element {
  let root = element;
  // `parentOrder` has already refused a cycle.
  for (let parent = byId.get(root.parentId ?? ''); parent !== undefined; parent = byId.get(root.parentId ?? '')) root = parent;
  return root;
}

/**
 * A child that keeps its length on an axis while its panel moves (TM P8.fix B1, P8.fix2): on each such axis its length
 * blends between its two lengths, on its panel's clock, and its centre rides its panel as its relative box does. The
 * relative box alone blends the product of two blends (its share times its panel's length), which swells past both ends
 * when the panel changes its shape: a title's height, which its letters follow, or an icon's side. Under a panel anchored
 * to the view the lengths blend where they are seen, as the panel does, so they follow a camera that zooms. An axis on
 * which the child takes room keeps the relative box. Null when the panel is missing at an end: the relative box then.
 */
function keptSize(element: Element, axes: KeptAxes, relative: ElementState, ends: { from: Record<string, ElementState>; to: Record<string, ElementState> }, move: NestedMove, byId: ReadonlyMap<string, Element>): ElementState | null {
  const parent = byId.get(element.parentId ?? '');
  const [start, end] = [ends.from[element.id], ends.to[element.id]];
  if (!parent || !ends.from[parent.id] || !ends.to[parent.id] || (!start && !end)) return null;
  const { cameras } = move;
  const inView = cameras !== undefined && rootOf(element, byId).anchor === 'view';
  const t = move.progressOf(parent);
  const size = inView ? betweenInView(start, end, t, move.motion, cameras) : between(start, end, t, move.motion);
  const width = axes.width ? size.width : relative.width;
  const height = axes.height ? size.height : relative.height;
  return { ...relative, x: relative.x + (relative.width - width) / 2, y: relative.y + (relative.height - height) / 2, width, height };
}

/** A label of a region that is off its map at one end of the move at least, and has another place by the region at each. */
function changesSide({ id, parentId }: Element, { from, to }: NestedMove, regions: ReadonlySet<string>): boolean {
  if (parentId == null || !regions.has(parentId) || (from[parentId]?.detached !== true && to[parentId]?.detached !== true)) return false;
  const [before, after] = [from[id], to[id]];
  return before !== undefined && after !== undefined && (['x', 'y', 'width', 'height'] as const).some((side) => Math.abs(before[side] - after[side]) > SAME_SHARE);
}

/** What keeps its size while its map grows, as a map does in one half of the view. The box of a map grows in step with the clock of its labels only there (`glide`). */
function keepsSizeOnMap(element: Element, { from, to, motion }: NestedMove, onMap: ReadonlyMap<string, string>): boolean {
  const mapId = onMap.get(element.id);
  const [before, after] = mapId === undefined ? [] : [from[mapId], to[mapId]];
  return motion.ease === 'glide' && before !== undefined && after !== undefined && from[element.id] !== undefined && to[element.id] !== undefined && Boolean(before.half || after.half) && Math.abs(before.width - after.width) > SAME_SHARE;
}

/** Markers and the labels of both markers and regions, with the map they stand on. */
function sizedOnMaps(elements: readonly Element[]): ReadonlyMap<string, string> {
  return new Map(elements.flatMap(({ id, parentId, content }): Array<[string, string]> => (parentId == null || (content.kind !== 'marker' && content.kind !== 'map-region') ? [] : [...(content.kind === 'marker' ? [id] : []), content.nameId, content.figureId].flatMap((each) => (each === undefined ? [] : [[each, parentId]])))));
}

function between(from: ElementState | undefined, to: ElementState | undefined, t: number, motion: MotionSample, fade?: number): ElementState {
  const [start, end] = [from ?? hiddenLike(to), to ?? hiddenLike(from)];
  const state = interpolateElementState(start, end, t, motion);
  return fade === undefined ? state : { ...state, opacity: interpolateElementState(start, end, fade, motion).opacity };
}

/** The same for what is anchored to the view: blended where its ends are seen, and placed through the camera of this moment. */
function betweenInView(from: ElementState | undefined, to: ElementState | undefined, t: number, motion: MotionSample, { from: before, to: after, now, sizes }: MoveCameras, fade?: number): ElementState {
  return fromView(between(from && toView(from, before, sizes?.from), to && toView(to, after, sizes?.to), t, motion, fade), now, sizes?.now);
}

function hiddenLike(state: ElementState | undefined): ElementState {
  return state ? { ...state, opacity: 0 } : HIDDEN;
}

function stripDetached(state: ElementState): ElementState {
  if (state.detached == null) return state;
  const { detached: _detached, ...rest } = state;
  return rest;
}

/** The elements inside `rootId` (their `parentId` chain reaches it), any depth; a cycle stops after `elements.length` steps. */
export function insideOf(elements: readonly Element[], rootId: string): Set<string> {
  const byId = new Map(elements.map((element) => [element.id, element]));
  const inside = new Set<string>();
  for (const element of elements) {
    let parent = element.parentId;
    for (let steps = 0; parent !== undefined && steps < elements.length; steps += 1) {
      if (parent === rootId) {
        inside.add(element.id);
        break;
      }
      parent = byId.get(parent)?.parentId;
    }
  }
  return inside;
}
