/** Which items a move brings into the picture, and may therefore wait for their word. */
import { isStrokeContent, type ContentKind } from '../kinds';
import { pictureTilt } from '../maps/tilt';
import { resolveWorldStates } from '../nesting';
import { isSpeakerOnly, sameStaging, stagingOf } from '../staging/types';
import { viewOf } from '../staging/viewport';
import type { Camera, Element, ElementState, Project, Snapshot, TimingWindow } from '../types';

export interface PictureMove {
  fromSnapshotId: string;
  toSnapshotId: string;
  timing?: Record<string, TimingWindow>;
}

const CAMERA_TOLERANCE = 1e-6;
const LEAST_OPACITY = 0.01;
const MAP_KINDS: ReadonlySet<ContentKind> = new Set(['map', 'map-region', 'marker', 'legend']);

/**
 * The items that are new at the end of `move`, in story order. Empty when the
 * move cannot wait for single items: the layout changes, the camera moves, a map tips, a country rises, parts of a map
 * follow the camera, or letters or numbers run in the still that follows.
 * `lastSnapshotId`: the picture held by the listed beat before this one.
 */
export function arrivingItems(project: Project, move: PictureMove, lastSnapshotId: string): Element[] {
  const { elements, snapshots } = project.story;
  const [from, to, last] = [move.fromSnapshotId, move.toSnapshotId, lastSnapshotId].map((id) => snapshots.find((snapshot) => snapshot.id === id));
  if (!from || !to || !last || !canWait(project, move, from, to)) return [];
  const shown = shownIn(project, to);
  const before = [shownIn(project, from), shownIn(project, last)];
  const fresh = new Set([...shown].filter((id) => !before.some((ids) => ids.has(id))));
  const byId = new Map(elements.map((element) => [element.id, element]));
  return elements.filter((element) => {
    if (!fresh.has(element.id) || isStrokeContent(element.content)) return false;
    const [, ...ancestors] = lineage(byId, element.id);
    return !ancestors.some((id) => fresh.has(id)) && ![element.id, ...ancestors].some((id) => isOfMap(byId.get(id)));
  });
}

/** Elements of a still that can be seen: not faded out, and not waiting beside the camera window. None in a still that the speaker fills. */
export function shownIn(project: Project, snapshot: Snapshot): Set<string> {
  if (isSpeakerOnly(snapshot)) return new Set();
  const { camera } = viewOf(project, snapshot);
  const world = resolveWorldStates(project.story.elements, snapshot.states);
  return new Set(Object.keys(world).filter((id) => isSeen(world[id], camera)));
}

/** An element id and those of its ancestors, the nearest first. */
export function lineage(byId: ReadonlyMap<string, Element>, id: string): string[] {
  const ids: string[] = [];
  for (let next: string | undefined = id; next != null && !ids.includes(next); next = byId.get(next)?.parentId) ids.push(next);
  return ids;
}

const isOfMap = (element: Element | undefined): boolean => element !== undefined && MAP_KINDS.has(element.content.kind);

const isSeen = ({ x, y, width, height, opacity }: ElementState, camera: Camera): boolean =>
  opacity > LEAST_OPACITY && x < camera.x + camera.width && x + width > camera.x && y < camera.y + camera.height && y + height > camera.y;

/** Whether a country rises or goes down, on a map that shows in both pictures. */
const isRaising = (elements: readonly Element[], from: Snapshot, to: Snapshot): boolean => {
  const shows = ({ states }: Snapshot, id: string | undefined): boolean => id !== undefined && (states[id]?.opacity ?? 0) > LEAST_OPACITY;
  return elements.some(({ id, parentId, content }) => content.kind === 'map-region' && (from.states[id]?.raise ?? 0) !== (to.states[id]?.raise ?? 0) && shows(from, parentId) && shows(to, parentId));
};

function canWait(project: Project, { timing }: PictureMove, from: Snapshot, to: Snapshot): boolean {
  if (!sameStaging(stagingOf(from), stagingOf(to))) return false;
  const [start, end] = [from, to].map((snapshot) => viewOf(project, snapshot).camera);
  const isStill = (['x', 'y', 'width', 'height'] as const).every((side) => Math.abs(start[side] - end[side]) <= CAMERA_TOLERANCE);
  const [before, after] = [from, to].map(({ states }) => pictureTilt(project.story.elements, states));
  const isTipping = before !== undefined && after !== undefined && before !== after;
  if (!isStill || isTipping || isRaising(project.story.elements, from, to) || Object.values(timing ?? {}).some((window) => window.only)) return false;
  // Letters and numbers run in the hold, which is short after a stretched move: the box would stand empty.
  return Object.entries(to.states).every(([id, state]) => {
    const was = from.states[id];
    return !(state.typing === true && was?.typing !== true) && !(state.counting === true && was?.counting !== true);
  });
}
