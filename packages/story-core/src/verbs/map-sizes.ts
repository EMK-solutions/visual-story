import { cameraOrFrame } from '../camera';
import { MAP_CLOSE } from '../maps/colors';
import { MARKER } from '../maps/marker-labels';
import { isAttached, resolveWorldStates, toRelative } from '../nesting';
import type { Camera, Element, ElementState, Frame, Snapshot } from '../types';
import type { Box } from './arrange';
import { HELD_DROP, withChildren, type BoxRoom } from './children';
import { mapSize, markerBoxes, regionBox, regionLayout } from './map-layout';

/** Maps this close, in world units, are in the same place. */
const SAME_PLACE = 0.01;
/** How far over its place a marker waits, in frame pixels, so that it drops in. */
const DROP = 40;

/** Width of the whole map on the frame over the frame's width: 1 when it fills the view, 6.5 close to Switzerland. */
export const mapZoom = (map: Pick<Box, 'width'>, camera: Pick<Camera, 'width'>): number => map.width / camera.width;

/** Whether a still shows a region as a zoom into it leaves it: lit, with the rest of its map as faint as `zoom` makes it, and the camera closer than a view of the whole map. After `others: 'keep'` no region is, and after `clear` the still says so itself. Later steps may change both looks while the camera stays; the still then says so itself (`closeUp`). */
export function isCloseUp(region: Pick<ElementState, 'highlight' | 'closeUp'> | undefined, map: Pick<ElementState, 'dim'> | undefined, zoom: number): boolean {
  return zoom > 1 && (region?.closeUp === true || (region?.highlight === 1 && (map?.dim ?? 0) >= MAP_CLOSE.dim));
}

/**
 * The states with the region marked that the camera is still close to: it was on the still
 * before, the camera has not moved, and the new looks no longer tell. Without the mark its
 * name would get smaller, or go back under a marker, while nothing else moves. Only a region
 * in its place on both stills: one that left its map takes its name along, and on a map that a
 * step made small nobody is close to anything.
 */
export function withCloseUps(elements: readonly Element[], states: Record<string, ElementState>, before: Pick<Snapshot, 'states' | 'camera'> | undefined, camera: Camera, frame: Frame): Record<string, ElementState> {
  if (!before || !isSameView(cameraOrFrame(frame, before.camera), camera)) return states;
  const regions = elements.filter((element) => element.content.kind === 'map-region' && isAttached(element, states[element.id]) && isAttached(element, before.states[element.id]));
  if (regions.length === 0) return states;
  const worlds = { before: resolveWorldStates(elements, before.states), now: resolveWorldStates(elements, states) };
  const zoomIn = (world: Readonly<Record<string, ElementState>>, { parentId }: Element): number => {
    const map = world[parentId as string];
    return map === undefined ? 0 : mapZoom(map, camera);
  };
  /** In one half of the view the map moves, and not the camera. */
  const isSameMap = ({ parentId }: Element): boolean => {
    const [was, is] = [worlds.before[parentId as string], worlds.now[parentId as string]];
    return !is?.half || (was !== undefined && (['x', 'y', 'width'] as const).every((side) => Math.abs(was[side] - is[side]) < SAME_PLACE));
  };
  const isClose = (world: Readonly<Record<string, ElementState>>, region: Element): boolean => isCloseUp(world[region.id], world[region.parentId as string], zoomIn(world, region));
  const kept = regions.filter((region) => isSameMap(region) && isClose(worlds.before, region) && zoomIn(worlds.now, region) > 1 && !isClose(worlds.now, region));
  return kept.length === 0 ? states : { ...states, ...Object.fromEntries(kept.map(({ id }) => [id, { ...(states[id] as ElementState), closeUp: true }])) };
}

const isSameView = (one: Camera, other: Camera): boolean => one.x === other.x && one.y === other.y && one.width === other.width && one.height === other.height;

/**
 * The states with the boxes of markers, of their labels and, when the camera is closer than
 * a view of the whole map, of the labels of regions at their size on the frame, as seen by
 * this camera: a marker is equally large in the whole map and close to a city, and a name
 * has a size that reads. All are in proportion to the width of the camera, so in a move whose
 * boxes and camera follow one curve (`glide`) a marker is exact at every moment.
 *
 * Computed from content, `highlight`, `dim`, `closeUp`, `held` and camera only, never from the boxes that
 * are there, so a second run changes nothing. A story without a map gets its own states back.
 */
export function withMapSizes(
  elements: readonly Element[],
  states: Record<string, ElementState>,
  held: ReadonlySet<string>,
  camera: Camera,
  frame: Frame,
): Record<string, ElementState> {
  const parts = elements.filter(({ id, content }) => (content.kind === 'marker' || content.kind === 'map-region') && states[id]);
  if (parts.length === 0) return states;
  const world = resolveWorldStates(elements, states);
  return parts.reduce((next, part) => {
    const map = elements.find(({ id }) => id === part.parentId);
    const whole = map && world[map.id];
    if (map?.content.kind !== 'map' || !whole) return next;
    if (part.content.kind === 'marker') return { ...next, ...markerStates(part, elements, states, held, { whole, size: mapSize(map.content), unit: camera.width / frame.designWidth }) };
    const zoom = mapZoom(whole, camera);
    return zoom > 1 ? { ...next, ...regionLabelStates(part, elements, states, held, zoom, isCloseUp(states[part.id], states[map.id], zoom)) } : next;
  }, states);
}

/** Ids of what is sized for the camera: markers, their labels, and the labels of regions. */
export function sizedIds(elements: readonly Element[]): ReadonlySet<string> {
  return new Set(
    elements.flatMap(({ id, content }) => {
      if (content.kind !== 'marker' && content.kind !== 'map-region') return [];
      return [...(content.kind === 'marker' ? [id] : []), content.nameId, content.figureId].filter((each) => each !== undefined);
    }),
  );
}

/**
 * The boxes of markers and labels in their place on a still, as large as its camera asks for,
 * with nothing that waits beside its place. For what another still shows: it then comes and
 * goes in one size and on its city, wherever the camera is.
 */
export function partsInPlace(
  { elements, rooms, gone, frame }: { elements: readonly Element[]; rooms: Readonly<Record<string, BoxRoom>>; gone: ReadonlySet<string>; frame: Frame },
  states: Readonly<Record<string, ElementState>>,
  camera: Camera,
): Record<string, Box> {
  const ids = sizedIds(elements);
  if (ids.size === 0) return {};
  const rest = Object.fromEntries(Object.entries(states).filter(([id, { detached }]) => detached || !ids.has(id)));
  const laid = withChildren(elements, rest, undefined, rooms, gone);
  const grown = Object.fromEntries(Object.entries(laid).map(([id, state]) => [id, states[id]?.highlight === undefined ? state : { ...state, highlight: states[id].highlight }]));
  return Object.fromEntries(
    Object.entries(withMapSizes(elements, grown, new Set(), camera, frame)).flatMap(([id, { x, y, width, height, detached }]) => (ids.has(id) && !detached ? [[id, { x, y, width, height }]] : [])),
  );
}

/** The state of an element that is attached to its parent. A step may have taken it elsewhere. */
function attached(elements: readonly Element[], states: Readonly<Record<string, ElementState>>, id: string): ElementState | undefined {
  const element = elements.find((each) => each.id === id);
  return element && isAttached(element, states[id]) ? states[id] : undefined;
}

interface MapView {
  /** The map in the world. */
  whole: ElementState;
  /** Its size in map units. */
  size: { width: number; height: number };
  /** World units per frame pixel. */
  unit: number;
}

/** A marker and its labels around its city. */
function markerStates(marker: Element, elements: readonly Element[], states: Readonly<Record<string, ElementState>>, held: ReadonlySet<string>, { whole, size, unit }: MapView): Record<string, ElementState> {
  const { at, dot, labels } = markerBoxes(marker, elements);
  const place = { x: whole.x + (at.x / size.width) * whole.width, y: whole.y + (at.y / size.height) * whole.height };
  const put = (id: string, box: Box, rise = 0): Array<[string, ElementState]> => {
    const state = attached(elements, states, id);
    if (!state) return [];
    const isHeld = held.has(id);
    const onMap = toRelative(
      { ...state, x: place.x + box.x * unit, y: place.y + (box.y - (isHeld ? rise : 0)) * unit, width: box.width * unit, height: box.height * unit },
      whole,
    );
    return [[id, isHeld ? { ...onMap, opacity: 0 } : onMap]];
  };
  const growth = 1 + MARKER.growth * (states[marker.id]?.highlight ?? 0);
  const grown = { x: dot.x * growth, y: dot.y * growth, width: dot.width * growth, height: dot.height * growth };
  return Object.fromEntries([...put(marker.id, grown, DROP), ...Object.entries(labels).flatMap(([id, box]) => put(id, box))]);
}

/** The labels of a region in its place on the map. One that has left it takes them along as they are. */
function regionLabelStates(region: Element, elements: readonly Element[], states: Readonly<Record<string, ElementState>>, held: ReadonlySet<string>, zoom: number, isZoomedInto: boolean): Record<string, ElementState> {
  if (region.content.kind !== 'map-region' || !attached(elements, states, region.id)) return {};
  const { width, height } = regionBox(region.content);
  return Object.fromEntries(
    Object.entries(regionLayout(region, elements, zoom, isZoomedInto).boxes).flatMap(([id, box]): Array<[string, ElementState]> => {
      const state = attached(elements, states, id);
      if (!state) return [];
      const inRegion = toRelative({ ...state, ...box }, { x: 0, y: 0, width, height });
      // Like every child that waits: a little below its place.
      return [[id, held.has(id) ? { ...inRegion, y: inRegion.y + inRegion.height * HELD_DROP, opacity: 0 } : inRegion]];
    }),
  );
}
