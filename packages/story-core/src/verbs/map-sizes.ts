import { MARKER } from '../maps/marker-labels';
import { childrenOf, isAttached, resolveWorldStates, toRelative } from '../nesting';
import type { Camera, Element, ElementState, Frame } from '../types';
import type { Box } from './arrange';
import { markerBoxes, mapSize } from './map-layout';

/** How far over its place a marker waits, in frame pixels, so that it drops in. */
const DROP = 40;

/**
 * The states with the boxes of markers and their labels at their size on the frame, as
 * seen by this camera: a marker is equally large in the whole map and close to a city.
 * Its size is in proportion to the width of the camera, so in a move whose boxes and
 * camera follow one curve (`glide`) it is exact at every moment.
 *
 * Computed from content, `highlight`, `held` and camera only, never from the boxes that
 * are there, so a second run changes nothing. A story without markers gets its own states back.
 */
export function withMapSizes(
  elements: readonly Element[],
  states: Record<string, ElementState>,
  held: ReadonlySet<string>,
  camera: Camera,
  frame: Frame,
): Record<string, ElementState> {
  const markers = elements.filter(({ id, content }) => content.kind === 'marker' && states[id]);
  if (markers.length === 0) return states;
  const world = resolveWorldStates(elements, states);
  /** World units per frame pixel. */
  const unit = camera.width / frame.designWidth;
  const next = { ...states };
  for (const marker of markers) {
    const map = childMap(elements, marker);
    const whole = map && world[map.id];
    if (!map || map.content.kind !== 'map' || !whole) continue;
    const { width, height } = mapSize(map.content);
    const { at, dot, labels } = markerBoxes(marker, elements);
    const place = { x: whole.x + (at.x / width) * whole.width, y: whole.y + (at.y / height) * whole.height };
    const put = (id: string, box: Box, rise = 0): void => {
      const element = elements.find((each) => each.id === id);
      const state = states[id];
      if (!element || !state || !isAttached(element, state)) return;
      const isHeld = held.has(id);
      const onMap = toRelative(
        { ...state, x: place.x + box.x * unit, y: place.y + (box.y - (isHeld ? rise : 0)) * unit, width: box.width * unit, height: box.height * unit },
        whole,
      );
      next[id] = isHeld ? { ...onMap, opacity: 0 } : onMap;
    };
    const growth = 1 + MARKER.growth * (states[marker.id]?.highlight ?? 0);
    put(marker.id, { x: dot.x * growth, y: dot.y * growth, width: dot.width * growth, height: dot.height * growth }, DROP);
    for (const [id, box] of Object.entries(labels)) put(id, box);
  }
  return next;
}

const childMap = (elements: readonly Element[], { parentId }: Element): Element | undefined => elements.find(({ id }) => id === parentId);
