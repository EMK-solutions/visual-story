import { cameraOrFrame } from '../camera';
import { resolveWorldStates } from '../nesting';
import type { Project } from '../types';
import { mapZoom } from '../verbs/map-sizes';
import { getMap, splitRegionRef } from './index';

/** How detailed the outlines of a map are. */
export type OutlineDetail = 'coarse' | 'fine';

/** A story that shows a map more than this many times as wide as the frame needs its fine outlines. */
const FINE_FROM = 2;
const VISIBLE = 0.01;

/** Ids of the maps a project shows, so a player knows which outlines to load. Each once, in story order. */
export function projectMaps(project: Project): string[] {
  const ids = project.story.elements.flatMap(({ content }) => {
    if (content.kind === 'map') return [content.map];
    if (content.kind === 'region') return splitRegionRef(content.region)?.mapId ?? [];
    return [];
  });
  return [...new Set(ids)];
}

/** Ids of the built-in maps that a still of the project shows so close that the corners of the coarse outlines would be seen. */
function closeMaps({ frame, story: { elements, snapshots } }: Project): ReadonlySet<string> {
  const maps = elements.flatMap(({ id, content }) => (content.kind === 'map' ? [{ id, map: content.map }] : []));
  if (maps.length === 0) return new Set();
  return new Set(
    snapshots.flatMap(({ states, camera }) => {
      const world = resolveWorldStates(elements, states);
      return maps.flatMap(({ id, map }) => {
        const box = world[id];
        return box && box.opacity > VISIBLE && mapZoom(box, cameraOrFrame(frame, camera)) > FINE_FROM ? [map] : [];
      });
    }),
  );
}

/**
 * The outlines a player loads for a project: each map once, in story order. A story that goes
 * close to a map somewhere has the fine ones from its first picture to its last, so the level
 * never changes while it plays and nothing can jump. Coarse also when a map has no fine ones.
 */
export function projectOutlines(project: Project): Array<{ mapId: string; detail: OutlineDetail }> {
  const close = closeMaps(project);
  return projectMaps(project).map((mapId) => ({ mapId, detail: close.has(mapId) && getMap(mapId)?.fineHash !== undefined ? 'fine' : 'coarse' }));
}
