/**
 * Outlines of the maps, loaded only when a story shows them. Boxes, names and
 * anchors are in the map index of `@visual-flow/story-core`.
 */
import type { MapOutlines } from './types';

export type { MapOutlines } from './types';

/** One entry per map; each file becomes a chunk of its own in the apps. */
const FILES: Readonly<Record<string, () => Promise<{ default: Omit<MapOutlines, 'detail'> & { detail: string } }>>> = {
  'western-europe': () => import('./generated/western-europe.coarse.json'),
};

const requests = new Map<string, Promise<MapOutlines>>();
const loaded = new Map<string, MapOutlines>();

async function readOutlines(mapId: string): Promise<MapOutlines> {
  const read = Object.hasOwn(FILES, mapId) ? FILES[mapId] : undefined;
  if (!read) throw new Error(`no outlines for map "${mapId}"`);
  const outlines: MapOutlines = { ...(await read()).default, detail: 'coarse' };
  loaded.set(mapId, outlines);
  return outlines;
}

/** One request per map, however many stages ask. A failed one is forgotten, so it can be tried again. */
export function loadOutlines(mapId: string): Promise<MapOutlines> {
  const pending = requests.get(mapId);
  if (pending) return pending;
  const request = readOutlines(mapId).catch((error: unknown) => {
    requests.delete(mapId);
    throw error;
  });
  requests.set(mapId, request);
  return request;
}

/** What is loaded already, for drawing. */
export function outlinesOf(mapId: string): MapOutlines | undefined {
  return loaded.get(mapId);
}
