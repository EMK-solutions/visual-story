import type { ContentOf } from '../kinds';
import { getMap, getRegion } from '../maps';
import { childrenOf } from '../nesting';
import type { Element } from '../types';
import { center, type Box, type Size } from './arrange';
import { textSize, type CompositeLayout } from './children';

/**
 * Where a map's regions and their labels lie. The boxes come from the map index, in
 * map units, so a region keeps its place on the map at every size. Boxes of
 * neighbours overlap; that is expected.
 */

/** Box heights of a region's name and figure, in map units: their type is 28 and 36. */
const NAME_HEIGHT = 54;
const FIGURE_HEIGHT = 70;
/** The boxes of a name and the figure below it share this much, as neither fills its own. */
const LABEL_OVERLAP = 8;
const MAP_ASPECT = 16 / 9;

export function mapSize({ map }: ContentOf<'map'>): Size {
  const index = getMap(map);
  if (!index) throw new Error(`Unknown map "${map}"`);
  return { width: index.width, height: index.height };
}

const indexOf = ({ region }: ContentOf<'region'>) => {
  const found = getRegion(region);
  if (!found) throw new Error(`Unknown region "${region}"`);
  return found;
};

/** A region's box on its map, in map units. */
export function regionBox(content: ContentOf<'region'>): Box {
  return indexOf(content).box;
}

/** A map at its natural size, and the boxes of its regions. */
export function mapLayout(map: Element, elements: readonly Element[]): CompositeLayout {
  if (map.content.kind !== 'map') throw new Error(`"${map.id}" is not a map`);
  const regions = childrenOf(elements, map.id).flatMap(({ id, content }): Array<[string, Box]> => (content.kind === 'region' ? [[id, regionBox(content)]] : []));
  return { size: mapSize(map.content), boxes: Object.fromEntries(regions) };
}

/**
 * A region at its natural size, and the boxes of its labels, centred on its anchor. A
 * region that has a figure keeps the room for it while it is hidden, so its name does not
 * move when the figure appears. Labels may be larger than the region.
 */
export function regionLayout(region: Element, elements: readonly Element[]): CompositeLayout {
  const { content } = region;
  if (content.kind !== 'region') throw new Error(`"${region.id}" is not a region`);
  const { box, anchor } = indexOf(content);
  const children = childrenOf(elements, region.id);
  const labels = [
    { id: content.nameId, height: NAME_HEIGHT },
    { id: content.figureId, height: FIGURE_HEIGHT },
  ].flatMap(({ id, height }) => {
    const label = children.find((child) => child.id === id);
    return label?.content.kind === 'text' ? [{ id: label.id, ...textSize(label.content.text, height) }] : [];
  });
  const boxes: Record<string, Box> = {};
  const block = labels.reduce((sum, { height }) => sum + height, 0) - LABEL_OVERLAP * Math.max(0, labels.length - 1);
  let y = anchor.y - box.y - block / 2;
  for (const { id, width, height } of labels) {
    boxes[id] = { x: anchor.x - box.x - width / 2, y, width, height };
    y += height - LABEL_OVERLAP;
  }
  return { size: { width: box.width, height: box.height }, boxes };
}

/** The largest box of a map's shape (16:9) in a window, in its middle. */
export function mapBoxIn(window: Box): Box {
  const width = Math.min(window.width, window.height * MAP_ASPECT);
  const height = width / MAP_ASPECT;
  const middle = center(window);
  return { x: middle.x - width / 2, y: middle.y - height / 2, width, height };
}
