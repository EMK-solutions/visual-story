import { resolveWorldStates } from '../nesting';
import { isSpeakerOnly } from '../staging/types';
import { frameOfViewport, viewOf, zoomWidth } from '../staging/viewport';
import type { ElementState, Project } from '../types';
import { mapZoom } from '../verbs/map-sizes';
import { getMap, getRegion, splitRegionRef } from './index';
import { scaleAtFoot } from './tilt';

/** How detailed the outlines of a map are. */
export type OutlineDetail = 'coarse' | 'fine';

/** A story that shows a map, or a region that left it, more than this many times as wide as the frame needs its fine outlines. The near side of a tilted map counts. */
const FINE_FROM = 2;
const VISIBLE = 0.01;

/** Ids of the maps a project shows, so a player knows which outlines to load. Each once, in story order. */
export function projectMaps(project: Project): string[] {
  const ids = project.story.elements.flatMap(({ content }) => {
    if (content.kind === 'map') return [content.map];
    if (content.kind === 'map-region') return splitRegionRef(content.region)?.mapId ?? [];
    return [];
  });
  return [...new Set(ids)];
}

/** Ids of the built-in maps that a still of the project shows so close that the corners of the coarse outlines would be seen. A region that has left its map counts too: in a corner of the frame a small country is much larger than on the map. A still that the speaker fills shows none. */
function closeMaps(project: Project): ReadonlySet<string> {
  const { elements, snapshots } = project.story;
  const maps = elements.flatMap(({ id, content }) => (content.kind === 'map' ? [{ id, map: content.map }] : []));
  if (maps.length === 0) return new Set();
  return new Set(
    snapshots.filter((snapshot) => !isSpeakerOnly(snapshot)).flatMap((snapshot) => {
      const { states } = snapshot;
      const world = resolveWorldStates(elements, states);
      const view = viewOf(project, snapshot);
      const [zoom, frame] = [{ width: zoomWidth(view, project.frame) }, frameOfViewport(view.viewport, project.frame)];
      const isClose = (box: ElementState | undefined, width: number): boolean => box !== undefined && box.opacity > VISIBLE && mapZoom({ width }, zoom) * scaleAtFoot(frame, box.tilt ?? 0) > FINE_FROM;
      return [
        ...maps.flatMap(({ id, map }) => (isClose(world[id], world[id]?.width ?? 0) ? [map] : [])),
        ...elements.flatMap(({ id, content }) => {
          if (content.kind !== 'map-region' || states[id]?.detached !== true) return [];
          const [mapId, region] = [splitRegionRef(content.region)?.mapId, getRegion(content.region)];
          const whole = mapId === undefined ? undefined : getMap(mapId);
          return mapId !== undefined && whole && region && isClose(world[id], ((world[id]?.width ?? 0) * whole.width) / region.box.width) ? [mapId] : [];
        }),
      ];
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
