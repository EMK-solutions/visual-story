import { MARKER } from '../maps/marker-labels';
import { isAttached, resolveWorldStates, toRelative } from '../nesting';
import type { Camera, Element, ElementState, Frame } from '../types';
import type { Box } from './arrange';
import { HELD_DROP } from './children';
import { mapSize, markerBoxes, regionBox, regionLayout } from './map-layout';

/** How far over its place a marker waits, in frame pixels, so that it drops in. */
const DROP = 40;

/** Width of the whole map on the frame over the frame's width: 1 when it fills the view, 6.5 close to Switzerland. */
export const mapZoom = (map: Pick<Box, 'width'>, camera: Pick<Camera, 'width'>): number => map.width / camera.width;

/**
 * The states with the boxes of markers, of their labels and, when the camera is closer than
 * a view of the whole map, of the labels of regions at their size on the frame, as seen by
 * this camera: a marker is equally large in the whole map and close to a city, and a name
 * has a size that reads. All are in proportion to the width of the camera, so in a move whose
 * boxes and camera follow one curve (`glide`) a marker is exact at every moment.
 *
 * Computed from content, `highlight`, `held` and camera only, never from the boxes that
 * are there, so a second run changes nothing. A story without a map gets its own states back.
 */
export function withMapSizes(
  elements: readonly Element[],
  states: Record<string, ElementState>,
  held: ReadonlySet<string>,
  camera: Camera,
  frame: Frame,
): Record<string, ElementState> {
  const parts = elements.filter(({ id, content }) => (content.kind === 'marker' || content.kind === 'region') && states[id]);
  if (parts.length === 0) return states;
  const world = resolveWorldStates(elements, states);
  return parts.reduce((next, part) => {
    const map = elements.find(({ id }) => id === part.parentId);
    const whole = map && world[map.id];
    if (map?.content.kind !== 'map' || !whole) return next;
    if (part.content.kind === 'marker') return { ...next, ...markerStates(part, elements, states, held, { whole, size: mapSize(map.content), unit: camera.width / frame.designWidth }) };
    const zoom = mapZoom(whole, camera);
    return zoom > 1 ? { ...next, ...regionLabelStates(part, elements, states, held, zoom) } : next;
  }, states);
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
function regionLabelStates(region: Element, elements: readonly Element[], states: Readonly<Record<string, ElementState>>, held: ReadonlySet<string>, zoom: number): Record<string, ElementState> {
  if (region.content.kind !== 'region' || !attached(elements, states, region.id)) return {};
  const { width, height } = regionBox(region.content);
  return Object.fromEntries(
    Object.entries(regionLayout(region, elements, zoom).boxes).flatMap(([id, box]): Array<[string, ElementState]> => {
      const state = attached(elements, states, id);
      if (!state) return [];
      const inRegion = toRelative({ ...state, ...box }, { x: 0, y: 0, width, height });
      // Like every child that waits: a little below its place.
      return [[id, held.has(id) ? { ...inRegion, y: inRegion.y + inRegion.height * HELD_DROP, opacity: 0 } : inRegion]];
    }),
  );
}
