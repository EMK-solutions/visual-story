import { getMap, levelsOver, splitRegionRef, type Element, type ElementState } from '@visual-flow/story-core';

/**
 * Everything on a map lies under the strokes and all other elements, also under a box or
 * a lane, which have the lowest layers of those. So it counts from below 0. By depth, as
 * for other nested elements, a country would cover a title or the legend.
 * A map that another one of the story shows a part of lies wholly under it, with its names.
 */
const MAP_LAYER = -10000;
const baseOf = (elements: readonly Element[], map: string): number => MAP_LAYER * (1 + levelsOver(elements, map));
/** A lit region lies above a quiet one, so that its colour covers the border they share. */
const REGION = { quiet: 3000, lit: 1000 };
const LABEL = 6000;
/** A marker lies above the names of regions, and a small one above a large one that it touches. The labels of markers lie above them all. */
const MARKER = { dot: 7000, mostWidth: 999, label: 8500 };
/** Regions that have gone elsewhere, and above all of them their labels: over boxes, cards and lines, under icons and words (from 40000). */
const LEFT = { region: 30000, mostWidth: 4999, label: 35000 };
/** Boxes this close are at the same place. */
const SAME = 0.01;

/** One end of a move, or the still that is held: its states as stored, and in the world. */
export interface DrawnStill {
  states: Readonly<Record<string, ElementState>>;
  world: Readonly<Record<string, ElementState>>;
}

/**
 * A region that a verb acted on is out of its map (`detached`), but after a `zoom` it still
 * lies in its place there. It has left the map when it lies elsewhere at one end of the move.
 */
function hasLeftMap({ id, parentId, content }: Element, stills: readonly DrawnStill[]): boolean {
  if (content.kind !== 'map-region') return false;
  const { mapId = '', code } = splitRegionRef(content.region) ?? {};
  const index = getMap(mapId);
  const place = index?.regions.find((region) => region.code === code)?.box;
  return stills.some(({ states, world }) => {
    const box = world[id];
    if (!box || states[id]?.detached !== true) return false;
    const map = parentId == null ? undefined : world[parentId];
    if (!index || !place || !map) return true;
    const [across, down] = [map.width / index.width, map.height / index.height];
    const offsets = [map.x + place.x * across - box.x, map.y + place.y * down - box.y, place.width * across - box.width, place.height * down - box.height];
    return offsets.some((offset) => Math.abs(offset) > SAME);
  });
}

/**
 * The layer of a map that stands on its own, of its regions and markers, and of their labels. A label
 * always lies above its region and its neighbours, also when they move away. Undefined for all else.
 * `boxes`: the picture now, with widths on the frame under `frameScale`. `stills`: what it is between, so that no layer changes during a move.
 */
export function mapLayer(elements: readonly Element[], element: Element, boxes: Readonly<Record<string, { width: number; highlight?: number }>>, stills: readonly DrawnStill[], frameScale = 1): number | undefined {
  const { content } = element;
  const { kind } = content;
  const parent = element.parentId == null ? undefined : elements.find(({ id }) => id === element.parentId);
  if (content.kind === 'map') return parent ? undefined : baseOf(elements, content.map);
  const box = boxes[element.id];
  if (kind === 'map-region') {
    if (parent?.content.kind !== 'map' || parent.parentId != null) return undefined;
    return hasLeftMap(element, stills) ? LEFT.region + Math.min(LEFT.mostWidth, Math.round(box?.width ?? 0)) : baseOf(elements, parent.content.map) + REGION.quiet + Math.round(REGION.lit * (box?.highlight ?? 0));
  }
  if (parent?.content.kind === 'map' && parent.parentId == null) {
    const base = baseOf(elements, parent.content.map);
    if (kind === 'marker') return base + MARKER.dot + Math.max(0, MARKER.mostWidth - Math.round((box?.width ?? 0) * frameScale));
    if (kind === 'text') return base + MARKER.label;
  }
  if (parent?.content.kind !== 'map-region' || stills.some(({ states }) => states[element.id]?.detached === true)) return undefined;
  if (mapLayer(elements, parent, boxes, stills) === undefined) return undefined;
  if (hasLeftMap(parent, stills)) return LEFT.label;
  const map = elements.find(({ id }) => id === parent.parentId)?.content;
  return map?.kind === 'map' ? baseOf(elements, map.map) + LABEL : undefined;
}
