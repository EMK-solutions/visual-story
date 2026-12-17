import { cameraOrFrame } from '../camera';
import type { Camera, Element, Frame, Snapshot, Transition } from '../types';

/**
 * F5: where the engine sets `anchor: "view"` on the elements of an expanded free scene. A move where the camera
 * does not change is the same in both spaces, so only moves with two different cameras count: an element may move
 * from `main` into the footer and then stand still while the camera moves.
 */

const sameCamera = (a: Camera, b: Camera): boolean => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/** The pairs of stills each move joins: a `via` gives one move per pair. */
const movesOf = (transition: Transition): Array<[string, string]> => {
  const stops = [transition.fromSnapshotId, ...(transition.via ?? []).map((via) => via.snapshotId), transition.toSnapshotId];
  return stops.slice(1).map((to, index): [string, string] => [stops[index] as string, to]);
};

/**
 * The elements of an expanded free scene with `anchor: "view"` where the engine sets it. `anchoredIn(snapshotId, id)`:
 * the picture (a step picture counts as its picture) places the id in a leaf whose role is `anchoredToView`, pins it to a
 * corner, or draws it as the backdrop of such a leaf.
 */
export function viewAnchors(input: {
  elements: readonly Element[];
  /** Expanded, with states and camera. */
  snapshots: readonly Snapshot[];
  /** Expanded; a `via` gives one move per pair. */
  transitions: readonly Transition[];
  frame: Frame;
  anchoredIn: (snapshotId: string, id: string) => boolean;
}): Element[] {
  const byId = new Map(input.snapshots.map((snapshot) => [snapshot.id, snapshot]));
  const moves = input.transitions.flatMap(movesOf).flatMap(([fromId, toId]) => {
    const from = byId.get(fromId);
    const to = byId.get(toId);
    if (from === undefined || to === undefined) return [];
    return sameCamera(cameraOrFrame(input.frame, from.camera), cameraOrFrame(input.frame, to.camera)) ? [] : [[from, to] as const];
  });
  if (moves.length === 0) return [...input.elements];
  const isSeen = (snapshot: Snapshot, id: string): boolean => (snapshot.states[id]?.opacity ?? 0) > 0;
  const isAnchored = (id: string): boolean => {
    const ends = moves.filter(([from, to]) => isSeen(from, id) || isSeen(to, id)).flatMap((ends) => ends.filter((end) => isSeen(end, id)));
    return ends.length > 0 && ends.every((end) => input.anchoredIn(end.id, id));
  };
  return input.elements.map((element) => (element.parentId == null && element.anchor === undefined && isAnchored(element.id) ? { ...element, anchor: 'view' } : element));
}
