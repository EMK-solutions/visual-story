import { stagingOf } from '../staging/types';
import { isSameSize, type StillView } from '../staging/viewport';
import type { Camera, Element, Snapshot, Transition } from '../types';
import { isDividerId } from './drawn';
import type { ResolvedPicture } from './picture';
import { ROLE_FACTS } from './roles';

/**
 * F5: where the engine sets `anchor: "view"` on the elements of an expanded free scene. A move where the camera
 * does not change is the same in both spaces, so only moves with two different cameras count: an element may move
 * from `main` into the footer and then stand still while the camera moves. A move to or from a picture that the speaker
 * fills does not count: the view stands still under the speaker.
 */

const sameCamera = (a: Camera, b: Camera): boolean => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/**
 * Whether two views show the world from the same place at the same scale. Viewports of one size: the cameras are equal.
 * Otherwise a wider or taller window at the same scale is a change of layout only, not a camera move.
 */
const sameSight = (a: StillView, b: StillView): boolean =>
  isSameSize(a.viewport, b.viewport)
    ? sameCamera(a.camera, b.camera)
    : a.camera.x === b.camera.x && a.camera.y === b.camera.y && a.camera.width * b.viewport.width === b.camera.width * a.viewport.width;

const isSpeaker = (snapshot: Snapshot): boolean => stagingOf(snapshot).kind === 'speaker';

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The stills a `via` passes through. A malformed `via` (not a list, an entry that is not an object with a string
 * `snapshotId`) is skipped here: the project's validation reports it as an invalid project.
 */
export const viaStops = (via: unknown): string[] =>
  Array.isArray(via) ? via.flatMap((stop: unknown) => (isRecord(stop) && typeof stop.snapshotId === 'string' ? [stop.snapshotId] : [])) : [];

/** The pairs of stills each move joins: a `via` gives one move per pair. */
const movesOf = (transition: Transition): Array<[string, string]> => {
  const stops = [transition.fromSnapshotId, ...viaStops(transition.via), transition.toSnapshotId];
  return stops.slice(1).map((to, index): [string, string] => [stops[index] as string, to]);
};

/**
 * The elements of an expanded free scene with `anchor: "view"` where the engine sets it. `anchoredIn(snapshotId, id)`:
 * the picture (a step picture counts as its picture) places the id in a leaf whose role is `anchoredToView`, pins it to a
 * corner, or draws it as the backdrop of such a leaf or as a divider. `keptAcross(fromId, toId, id)`: the move's second
 * picture keeps the leaf that holds the id from the first (D8), so the element is a part of the frame at both ends.
 */
export function viewAnchors(input: {
  elements: readonly Element[];
  /** Expanded, with states and camera. */
  snapshots: readonly Snapshot[];
  /** Expanded; a `via` gives one move per pair. */
  transitions: readonly Transition[];
  /** The view of a picture at rest (`staging/viewport.ts`). */
  viewOf: (snapshot: Snapshot) => StillView;
  anchoredIn: (snapshotId: string, id: string) => boolean;
  keptAcross?: (fromId: string, toId: string, id: string) => boolean;
}): Element[] {
  const byId = new Map(input.snapshots.map((snapshot) => [snapshot.id, snapshot]));
  const moves = input.transitions.flatMap(movesOf).flatMap(([fromId, toId]) => {
    const from = byId.get(fromId);
    const to = byId.get(toId);
    if (from === undefined || to === undefined || isSpeaker(from) || isSpeaker(to)) return [];
    return sameSight(input.viewOf(from), input.viewOf(to)) ? [] : [[from, to] as const];
  });
  if (moves.length === 0) return [...input.elements];
  const isSeen = (snapshot: Snapshot, id: string): boolean => (snapshot.states[id]?.opacity ?? 0) > 0;
  const keptAcross = input.keptAcross ?? (() => false);
  const isAnchored = (id: string): boolean => {
    const seenIn = moves.filter(([from, to]) => isSeen(from, id) || isSeen(to, id));
    const holds = ([from, to]: readonly [Snapshot, Snapshot]): boolean =>
      keptAcross(from.id, to.id, id) || [from, to].filter((end) => isSeen(end, id)).every((end) => input.anchoredIn(end.id, id));
    return seenIn.length > 0 && seenIn.every(holds);
  };
  return input.elements.map((element) => (element.parentId == null && element.anchor === undefined && isAnchored(element.id) ? { ...element, anchor: 'view' } : element));
}

/** The resolved picture of each picture id (a step picture's is its picture's), and the picture before each in the chain (D9). */
export type PictureIndex = { pictureOf: ReadonlyMap<string, ResolvedPicture | null>; beforeOf: ReadonlyMap<ResolvedPicture, ResolvedPicture | undefined> };

/**
 * F5: whether a picture (or a step of it) holds an id where it stands still on screen: in a leaf whose role is anchored
 * to the view, pinned to a corner, as the backdrop of such a leaf, or as a divider (a line of the frame's grid).
 */
export function anchoredIn({ pictureOf }: PictureIndex): (snapshotId: string, id: string) => boolean {
  return (snapshotId, id) => {
    const picture = pictureOf.get(snapshotId);
    if (!picture) return false;
    const isAnchoredArea = (name: string | undefined): boolean => {
      const role = picture.areas.find((area) => area.name === name)?.role;
      return role !== undefined && ROLE_FACTS[role].anchoredToView;
    };
    const isDivider = isDividerId(id) && picture.drawn.states[id] !== undefined;
    return isAnchoredArea(picture.leafOf.get(id)) || picture.pins[id] !== undefined || isDivider || Object.entries(picture.drawn.backdrops).some(([area, backdrop]) => backdrop === id && isAnchoredArea(area));
  };
}

/** Review of P5: an element of a leaf the second picture of a move keeps from the first (a header, nav, footer or aside, D8) is a part of the frame. */
export function keptAcross({ pictureOf, beforeOf }: PictureIndex): (fromId: string, toId: string, id: string) => boolean {
  return (fromId, toId, id) => {
    const [from, to] = [pictureOf.get(fromId), pictureOf.get(toId)];
    if (!from || !to || beforeOf.get(to) !== from) return false;
    const leaf = to.leafOf.get(id);
    return leaf !== undefined && to.kept.includes(leaf) && from.leafOf.get(id) === leaf;
  };
}
