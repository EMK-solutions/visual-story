import type { Camera, ElementState, Frame, Project, Snapshot } from '../types';
import type { KeyFramesRead } from './read';
import type { HintMove, KeyFrameHint } from './types';

/**
 * The checks of a storyboard (ADR-010) that only the assembled frames show: key visuals that recur,
 * `keeps` seen on both sides of a move, camera words that fit the cameras and `count` that has a
 * figure to count. Pure; reads the project, never changes it.
 */

/** An element is seen above this opacity (as `areas/move-timing.ts`). */
const SEEN_OPACITY = 0.01;
/** `zoom-in`: the camera's width below this share of the one before; `zoom-out`: above its inverse share. */
const ZOOM_IN_SHARE = 0.95;
const ZOOM_OUT_SHARE = 1.05;
/** `pan`: widths within this share of each other, the centres at least this share of the width apart. */
const PAN_SIZE_SHARE = 0.05;
const PAN_SHIFT_SHARE = 0.1;

type FramesRead = Pick<KeyFramesRead, 'frameIds' | 'hints' | 'keyVisuals'>;

const isSeen = (state: ElementState | undefined): boolean => state !== undefined && state.opacity > SEEN_OPACITY;
const seenIn = (snapshot: Snapshot | undefined, id: string): boolean => isSeen(snapshot?.states[id]);
/** A frame's camera; without one, the whole design frame (1920 × 1080 in a 16:9 project). */
const cameraOf = (snapshot: Snapshot, frame: Frame): Camera => snapshot.camera ?? { x: 0, y: 0, width: frame.designWidth, height: frame.designHeight };

/** Each key visual seen in fewer than two frames. */
function keyVisualFaults(frames: readonly Snapshot[], read: FramesRead): string[] {
  return read.keyVisuals.flatMap((visual) => {
    const count = frames.filter((frame) => seenIn(frame, visual.elementId)).length;
    if (count >= 2) return [];
    return [`Key visual "${visual.id}" (element "${visual.elementId}") is seen in ${count} key frame(s): a key visual recurs in at least two. Show it again, or name another element.`];
  });
}

/** Whether an element stays through a move: seen before it and after it. */
export const keepsHold = (before: Snapshot, after: Snapshot, id: string): boolean => seenIn(before, id) && seenIn(after, id);

/** Each id of a hint's `keeps` that is no element, or not seen on both sides of the move. */
function keepsFaults(before: Snapshot, after: Snapshot, hint: KeyFrameHint, elementIds: ReadonlySet<string>): string[] {
  return hint.keeps.flatMap((id) => {
    const lead = `Key frame "${after.id}": its hint keeps "${id}"`;
    if (!elementIds.has(id)) return [`${lead}, which is no element.`];
    if (keepsHold(before, after, id)) return [];
    const faults: string[] = [];
    if (!seenIn(before, id)) faults.push(`${lead}, which is not seen in "${before.id}".`);
    if (!seenIn(after, id)) faults.push(`${lead}, which is not seen in "${after.id}".`);
    return faults;
  });
}

const centre = (camera: Camera): { x: number; y: number } => ({ x: camera.x + camera.width / 2, y: camera.y + camera.height / 2 });

/** Whether the two cameras show a camera word; true for every other word. */
function cameraHolds(move: HintMove, before: Snapshot, after: Snapshot, frame: Frame): boolean {
  const from = cameraOf(before, frame);
  const to = cameraOf(after, frame);
  if (move === 'zoom-in') return to.width < ZOOM_IN_SHARE * from.width;
  if (move === 'zoom-out') return to.width > ZOOM_OUT_SHARE * from.width;
  if (move !== 'pan') return true;
  const isSameSize = Math.abs(to.width - from.width) <= PAN_SIZE_SHARE * Math.max(from.width, to.width);
  const shift = Math.hypot(centre(to).x - centre(from).x, centre(to).y - centre(from).y);
  return isSameSize && shift >= PAN_SHIFT_SHARE * from.width;
}

/** The fault of one camera word when the two cameras do not show it, or null. */
function cameraFault(move: HintMove, before: Snapshot, after: Snapshot, frame: Frame): string | null {
  if (cameraHolds(move, before, after, frame)) return null;
  const lead = `Key frame "${after.id}": "${move}"`;
  if (move === 'zoom-in') return `${lead} needs a closer camera than "${before.id}" (a smaller "camera" width).`;
  if (move === 'zoom-out') return `${lead} needs a wider camera than "${before.id}" (a larger "camera" width).`;
  return `${lead} moves the camera sideways at the same size; give "${after.id}" a camera of the same width as "${before.id}", in another place.`;
}

/** The value an element shows in a frame: its state's `value`, else its content's when it is a number. */
function valueIn(project: Project, snapshot: Snapshot, id: string): number | undefined {
  const own = snapshot.states[id]?.value;
  if (own !== undefined) return own;
  const content = project.story.elements.find((element) => element.id === id)?.content as { value?: unknown } | undefined;
  return typeof content?.value === 'number' ? content.value : undefined;
}

/** True when some element seen in both frames changes its value, or one seen after counts. */
function hasCount(project: Project, before: Snapshot, after: Snapshot): boolean {
  return Object.keys(after.states).some((id) => {
    if (!seenIn(after, id)) return false;
    if (after.states[id]?.counting === true) return true;
    return seenIn(before, id) && valueIn(project, before, id) !== valueIn(project, after, id);
  });
}

/** Whether a word of a hint holds for a move: a camera word by the two cameras, `count` by a figure that counts; every other word always does. */
export function moveHolds(project: Project, move: HintMove, before: Snapshot, after: Snapshot): boolean {
  return move === 'count' ? hasCount(project, before, after) : cameraHolds(move, before, after, project.frame);
}

/** One move into a frame with a hint that reads. */
interface HintedMove {
  before: Snapshot;
  after: Snapshot;
  hint: KeyFrameHint;
}

/** The moves into frames whose hint reads, in story order. */
function hintedMoves(project: Project, read: FramesRead): HintedMove[] {
  const byId = new Map(project.story.snapshots.map((snapshot) => [snapshot.id, snapshot]));
  return read.frameIds.slice(1).flatMap((id, index) => {
    const before = byId.get(read.frameIds[index] as string);
    const after = byId.get(id);
    const hint = read.hints[id];
    return before && after && hint ? [{ before, after, hint }] : [];
  });
}

function countFault(project: Project, { before, after, hint }: HintedMove): string[] {
  if (!hint.moves.includes('count') || moveHolds(project, 'count', before, after)) return [];
  return [`Key frame "${after.id}": "count" needs a figure that changes its "value" from "${before.id}", or one with "counting": true.`];
}

/**
 * The faults of a storyboard that only the assembled frames show, kind by kind: key visuals seen in fewer than two
 * frames, `keeps` not seen on both sides, camera words the cameras do not show, `count` without a figure to count.
 * `read`: what `readKeyFramesAnswer` gave.
 */
export function keyFrameFaults(project: Project, read: FramesRead): string[] {
  const byId = new Map(project.story.snapshots.map((snapshot) => [snapshot.id, snapshot]));
  const frames = read.frameIds.map((id) => byId.get(id)).filter((frame): frame is Snapshot => frame !== undefined);
  const elementIds = new Set(project.story.elements.map((element) => element.id));
  const moves = hintedMoves(project, read);
  return [
    ...keyVisualFaults(frames, read),
    ...moves.flatMap(({ before, after, hint }) => keepsFaults(before, after, hint, elementIds)),
    ...moves.flatMap(({ before, after, hint }) => hint.moves.map((move) => cameraFault(move, before, after, project.frame)).filter((fault): fault is string => fault !== null)),
    ...moves.flatMap((move) => countFault(project, move)),
  ];
}
