/**
 * Outlines of the maps, loaded only when a story shows them. Boxes, names and
 * anchors are in the map index of `@visual-flow/story-core`.
 */
import { getMap, type OutlineDetail } from '@visual-flow/story-core';
import type { MapOutlines } from './types';

export { isOnRegion } from './inside';
export { bordersOf, sharedBorders } from './borders';
export { ringsOf, type OutlineRing } from './rings';
export type { MapOutlines } from './types';

/**
 * One entry per map and level of detail. Not every map has a fine level. The bundlers copy each file as it is and put its address here. Not
 * `import()`: after a failure Turbopack gives the same failure back until the page is
 * reloaded, without asking the server again.
 */
const FILES: Readonly<Record<string, Readonly<Partial<Record<OutlineDetail, () => URL>>>>> = {
  world: {
    coarse: () => new URL('./generated/world.coarse.json', import.meta.url),
  },
  'western-europe': {
    coarse: () => new URL('./generated/western-europe.coarse.json', import.meta.url),
    fine: () => new URL('./generated/western-europe.fine.json', import.meta.url),
  },
  europe: {
    coarse: () => new URL('./generated/europe.coarse.json', import.meta.url),
    fine: () => new URL('./generated/europe.fine.json', import.meta.url),
  },
  'ch/cantons': {
    coarse: () => new URL('./generated/ch/cantons.coarse.json', import.meta.url),
    fine: () => new URL('./generated/ch/cantons.fine.json', import.meta.url),
  },
  'de/laender': {
    coarse: () => new URL('./generated/de/laender.coarse.json', import.meta.url),
    fine: () => new URL('./generated/de/laender.fine.json', import.meta.url),
  },
};

/** One value per file: a level is loaded, fails and is tried again on its own. */
const keyOf = (mapId: string, detail: OutlineDetail): string => `${mapId} ${detail}`;

const requests = new Map<string, Promise<MapOutlines>>();
const loaded = new Map<string, MapOutlines>();
/** Files whose last try failed. The next one goes past the browser's cache, which may hold what was wrong. */
const failed = new Set<string>();

/** The file is the one the map index was built with. */
function isOutlinesOf(mapId: string, detail: OutlineDetail, value: unknown): value is MapOutlines {
  const index = getMap(mapId);
  const built = detail === 'fine' ? index?.fineHash : index?.hash;
  const { id, detail: level, hash, regions, land } = (value ?? {}) as Partial<Record<keyof MapOutlines, unknown>>;
  return id === mapId && level === detail && built !== undefined && hash === built && typeof regions === 'object' && regions !== null && typeof land === 'string';
}

async function readOutlines(mapId: string, detail: OutlineDetail): Promise<MapOutlines> {
  const addressOf = Object.hasOwn(FILES, mapId) ? FILES[mapId]?.[detail] : undefined;
  if (!addressOf) throw new Error(`no outlines for map "${mapId}"`);
  const response = await fetch(addressOf(), failed.has(keyOf(mapId, detail)) ? { cache: 'reload' } : {});
  if (!response.ok) throw new Error(`the outlines of map "${mapId}" could not be loaded (status ${response.status})`);
  const outlines: unknown = await response.json();
  if (!isOutlinesOf(mapId, detail, outlines)) throw new Error(`the file loaded for map "${mapId}" does not hold its outlines (${detail})`);
  return outlines;
}

/** One request per file, however many stages ask. `detail` omitted: coarse. A failed one is forgotten, and the next call sends a new request. */
export function loadOutlines(mapId: string, detail: OutlineDetail = 'coarse'): Promise<MapOutlines> {
  const key = keyOf(mapId, detail);
  const pending = requests.get(key);
  if (pending) return pending;
  const request = readOutlines(mapId, detail).then(
    (outlines) => {
      failed.delete(key);
      loaded.set(key, outlines);
      return outlines;
    },
    (error: unknown) => {
      failed.add(key);
      requests.delete(key);
      throw error;
    },
  );
  requests.set(key, request);
  return request;
}

/** What is loaded already, for drawing. `detail` omitted: coarse. */
export function outlinesOf(mapId: string, detail: OutlineDetail = 'coarse'): MapOutlines | undefined {
  return loaded.get(keyOf(mapId, detail));
}
