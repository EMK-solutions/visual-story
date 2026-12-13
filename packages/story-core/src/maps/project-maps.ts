import type { Project } from '../types';
import { splitRegionRef } from './index';

/** Ids of the maps a project shows, so a player knows which outlines to load. Each once, in story order. */
export function projectMaps(project: Project): string[] {
  const ids = project.story.elements.flatMap(({ content }) => {
    if (content.kind === 'map') return [content.map];
    if (content.kind === 'region') return splitRegionRef(content.region)?.mapId ?? [];
    return [];
  });
  return [...new Set(ids)];
}
