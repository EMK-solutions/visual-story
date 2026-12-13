/**
 * Outlines of the maps, loaded only when a story shows them. Boxes, names and
 * anchors are in the map index of `@visual-flow/story-core`.
 */
import { getMap } from '@visual-flow/story-core';
import type { MapOutlines } from './types';

export { isOnRegion } from './inside';
export { bordersOf, sharedBorders } from './borders';
export type { MapOutlines } from './types';

/**
 * One entry per map. The bundlers copy each file as it is and put its address here. Not
 * `import()`: after a failure Turbopack gives the same failure back until the page is
 * reloaded, without asking the server again.
 */
const FILES: Readonly<Record<string, () => URL>> = {
  'western-europe': () => new URL('./generated/western-europe.coarse.json', import.meta.url),
};

const requests = new Map<string, Promise<MapOutlines>>();
const loaded = new Map<string, MapOutlines>();
/** Maps whose last try failed. The next one goes past the browser's cache, which may hold what was wrong. */
const failed = new Set<string>();

/** The file is the one the map index was built with. */
function isOutlinesOf(mapId: string, value: unknown): value is MapOutlines {
  const { id, hash, regions, land } = (value ?? {}) as Partial<Record<keyof MapOutlines, unknown>>;
  return id === mapId && hash === getMap(mapId)?.hash && typeof regions === 'object' && regions !== null && typeof land === 'string';
}

async function readOutlines(mapId: string): Promise<MapOutlines> {
  const addressOf = Object.hasOwn(FILES, mapId) ? FILES[mapId] : undefined;
  if (!addressOf) throw new Error(`no outlines for map "${mapId}"`);
  const response = await fetch(addressOf(), failed.has(mapId) ? { cache: 'reload' } : {});
  if (!response.ok) throw new Error(`the outlines of map "${mapId}" could not be loaded (status ${response.status})`);
  const outlines: unknown = await response.json();
  if (!isOutlinesOf(mapId, outlines)) throw new Error(`the file loaded for map "${mapId}" does not hold its outlines`);
  return outlines;
}

/** One request per map, however many stages ask. A failed one is forgotten, and the next call sends a new request. */
export function loadOutlines(mapId: string): Promise<MapOutlines> {
  const pending = requests.get(mapId);
  if (pending) return pending;
  const request = readOutlines(mapId).then(
    (outlines) => {
      failed.delete(mapId);
      loaded.set(mapId, outlines);
      return outlines;
    },
    (error: unknown) => {
      failed.add(mapId);
      requests.delete(mapId);
      throw error;
    },
  );
  requests.set(mapId, request);
  return request;
}

/** What is loaded already, for drawing. */
export function outlinesOf(mapId: string): MapOutlines | undefined {
  return loaded.get(mapId);
}
