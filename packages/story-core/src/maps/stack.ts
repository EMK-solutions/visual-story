import type { Element } from '../types';
import { getMap } from './index';
import type { MapPlace } from './types';

/**
 * How the maps of a story lie on each other. A map that shows a region of another one in
 * detail lies over it (`MapIndex.place`), wherever both are in the story.
 */

/** The map elements that stand on their own. Only these can lie on each other. */
const ownMaps = (elements: readonly Element[]): Array<{ id: string; map: string; place: MapPlace | undefined }> =>
  elements.flatMap(({ id, parentId, content }) => (content.kind === 'map' && parentId == null ? [{ id, map: content.map, place: getMap(content.map)?.place }] : []));

/** The map elements under a map element: the one it lies on, the one under that, and so on. */
export function mapsUnder(elements: readonly Element[], id: string): string[] {
  const maps = ownMaps(elements);
  const under = maps.find((each) => each.id === id)?.place?.map;
  return maps.filter(({ map }) => map === under).flatMap((each) => [each.id, ...mapsUnder(elements, each.id)]);
}

/** The map element that shows a region (such as `western-europe/CH`) in its parts. */
export const partsMap = (elements: readonly Element[], region: string): string | undefined => ownMaps(elements).find(({ place }) => place && `${place.map}/${place.region}` === region)?.id;

/** How many levels of other maps of the story lie over a map: 0 for the uppermost, and for a map alone. */
export function levelsOver(elements: readonly Element[], map: string): number {
  return Math.max(0, ...ownMaps(elements).flatMap((each) => (each.place?.map === map ? [1 + levelsOver(elements, each.map)] : [])));
}
