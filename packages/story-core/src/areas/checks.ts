import { resolveWorldStates } from '../nesting';
import { isSpeakerOnly } from '../staging/types';
import type { ElementState, Project, Snapshot } from '../types';
import { ROLE_FACTS } from './roles';
import type { SnapshotArea } from './types';

/**
 * Checks of the key pictures with areas, from what the project stores (`Snapshot.areas`): a leaf area
 * with nothing seen in it, and an element that reaches out of its area. The placeholders of a `slots` leaf
 * count as its content: slots shown before anything fills them are not an empty area.
 */

export const AREA_CHECK_LIMITS = {
  /** Share of an element's own area that may lie outside its leaf (rounding, shadows). */
  outside: 0.02,
  /** An element is seen at this opacity or above. */
  seenOpacity: 0.5,
} as const;

const PERCENT = 100;
/** The ids the slots helper gives its placeholders (`placeholderId` of `free/moves.ts`: `<name>--slot-<n>`). */
const PLACEHOLDER_ID = /--slot-\d+$/;
/** Whether an id is one the slots helper gives a placeholder. */
export const isPlaceholderId = (id: string): boolean => PLACEHOLDER_ID.test(id);

type Box = { x: number; y: number; width: number; height: number };

/** The share of `inner`'s area that lies outside `outer`. */
function outsideShare(inner: Box, outer: Box): number {
  const own = inner.width * inner.height;
  if (own <= 0) return 0;
  const width = Math.max(0, Math.min(inner.x + inner.width, outer.x + outer.width) - Math.max(inner.x, outer.x));
  const height = Math.max(0, Math.min(inner.y + inner.height, outer.y + outer.height) - Math.max(inner.y, outer.y));
  return 1 - (width * height) / own;
}

const isSeen = (state: ElementState | undefined): state is ElementState => state !== undefined && state.opacity >= AREA_CHECK_LIMITS.seenOpacity;

/** Whether the centre of a box lies in another, its edges counted. */
export function isCentreIn(inner: Box, outer: Box): boolean {
  const x = inner.x + inner.width / 2;
  const y = inner.y + inner.height / 2;
  return x >= outer.x && x <= outer.x + outer.width && y >= outer.y && y <= outer.y + outer.height;
}

/** Whether a seen placeholder of the slots helper (a `shape` with a placeholder id) stands in the leaf (its centre inside the leaf's box). */
function holdsPlaceholders(area: SnapshotArea, world: Readonly<Record<string, ElementState>>, shapes: ReadonlySet<string>): boolean {
  return Object.entries(world).some(([id, state]) => shapes.has(id) && isPlaceholderId(id) && isSeen(state) && isCentreIn(state, area.box));
}

/** The faults of one leaf: empty, or elements that reach outside it. */
function leafFaults(name: string, area: SnapshotArea, world: Readonly<Record<string, ElementState>>, shapes: ReadonlySet<string>): string[] {
  const seen = (area.ids ?? []).filter((id) => isSeen(world[id]));
  if (seen.length === 0 && holdsPlaceholders(area, world, shapes)) return [];
  if (seen.length === 0) {
    const replaces = !ROLE_FACTS[area.role].keeps;
    return [
      replaces
        ? `${name}: the area "${area.name}" is empty. A ${area.role} replaces what it held: place elements in it, or leave the area out.`
        : `${name}: the area "${area.name}" is empty. Place elements in it, or leave the area out.`,
    ];
  }
  return seen.flatMap((id) => {
    const share = outsideShare(world[id] as ElementState, area.box);
    if (share <= AREA_CHECK_LIMITS.outside) return [];
    return [`${name}: "${id}" reaches ${Math.round(share * PERCENT)}% outside its area "${area.name}". Make it smaller, or give "${area.name}" more room.`];
  });
}

function snapshotFaults(project: Project, snapshot: Snapshot): string[] {
  const leaves = (snapshot.areas ?? []).filter((area) => area.ids !== undefined);
  if (leaves.length === 0) return [];
  const name = `Picture "${snapshot.title || snapshot.id}"`;
  const world = resolveWorldStates(project.story.elements, snapshot.states);
  const shapes = new Set(project.story.elements.filter((element) => element.content.kind === 'shape').map((element) => element.id));
  return leaves.flatMap((area) => leafFaults(name, area, world, shapes));
}

/** Faults of the key snapshots with areas: empty leaf areas, elements outside their area. None where the speaker fills the picture. */
export function areaFaults(project: Project): string[] {
  return project.story.snapshots.filter((snapshot) => (snapshot.kind ?? 'key') === 'key' && !isSpeakerOnly(snapshot)).flatMap((snapshot) => snapshotFaults(project, snapshot));
}
