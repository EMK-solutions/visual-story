import { isSpeakerOnly } from '../staging/types';
import { isSameSize, viewOf, windowShift, zoomWidth, type StillView } from '../staging/viewport';
import { isVersionOf } from '../areas/texts';
import type { Frame, Project, Snapshot } from '../types';
import type { KeyFramesRead } from './read';
import { isSeenIn } from './seen';
import { CAMERA_MOVES, type HintMove, type KeyFrameHint } from './types';

/**
 * The checks of a storyboard (ADR-010) that only the assembled frames show: key visuals that recur,
 * `keeps` that name elements, camera words that fit the cameras and `count` that has a
 * figure to count. Pure; reads the project, never changes it.
 */

/** `zoom-in`: the zoom width (`zoomWidth`: the camera's width, whatever its viewport) below this share of the one before; `zoom-out`: above its inverse share. */
const ZOOM_IN_SHARE = 0.95;
const ZOOM_OUT_SHARE = 1.05;
/** `pan`: zoom widths within this share of each other, the window moved (`windowShift`) by at least this share of the width. */
const PAN_SIZE_SHARE = 0.05;
const PAN_SHIFT_SHARE = 0.1;

type FramesRead = Pick<KeyFramesRead, 'frameIds' | 'hints' | 'keyVisuals'>;

/** Each key visual seen in fewer than two frames. */
function keyVisualFaults(frames: readonly Snapshot[], read: FramesRead): string[] {
  return read.keyVisuals.flatMap((visual) => {
    const count = frames.filter((frame) => isSeenIn(frame, visual.elementId)).length;
    if (count >= 2) return [];
    return [`Key visual "${visual.id}" (element "${visual.elementId}") is seen in ${count} key frame(s): a key visual recurs in at least two. Show it again, or name another element.`];
  });
}

/** Whether an element stays through a move: seen before it and after it. */
export const keepsHold = (before: Snapshot, after: Snapshot, id: string): boolean => isSeenIn(before, id) && isSeenIn(after, id);

/**
 * Whether what a hint calls `id` stays through a move. A changed title whose new words are on both sides does
 * (`title--text-2`, which the model can only call `title`); an id that is no element does not.
 */
export const staysInMove = (project: Project, before: Snapshot, after: Snapshot, id: string): boolean =>
  project.story.elements.some((one) => isVersionOf(one.id, id) && keepsHold(before, after, one.id));

/** Each id of a hint's `keeps` that is no element. One that does not stay is no fault: `withHeldKeeps` takes it out. */
const keepsFaults = ({ after, hint }: HintedMove, elementIds: ReadonlySet<string>): string[] =>
  hint.keeps.filter((id) => !elementIds.has(id)).map((id) => `Key frame "${after.id}": its hint keeps "${id}", which is no element.`);

/** Whether the two views show a camera word; true for every other word. A change of layout alone is no camera move, and under a speaker there is none. */
function cameraHolds(project: Project, move: HintMove, before: Snapshot, after: Snapshot): boolean {
  if (!CAMERA_MOVES.includes(move)) return true;
  if (isSpeakerOnly(before) || isSpeakerOnly(after)) return false;
  const [from, to] = [viewOf(project, before), viewOf(project, after)];
  const [was, is] = [zoomWidth(from, project.frame), zoomWidth(to, project.frame)];
  if (move === 'zoom-in') return is < ZOOM_IN_SHARE * was;
  if (move === 'zoom-out') return is > ZOOM_OUT_SHARE * was;
  return Math.abs(is - was) <= PAN_SIZE_SHARE * Math.max(was, is) && windowShift(from, to) >= PAN_SHIFT_SHARE * from.camera.width;
}

/** Where the camera of a `pan` stands when the viewport changes its size: as `windowShift` counts it, the smaller window reaches outside the larger one. */
function panPlace(before: Snapshot, { from, to }: { from: StillView; to: StillView }): string {
  const least = Math.ceil(PAN_SHIFT_SHARE * from.camera.width);
  if (to.viewport.width > from.viewport.width) return `leaving out at least ${least} of what "${before.id}" shows on the left or the right`;
  return `reaching at least ${least} beyond what "${before.id}" shows on the left or the right`;
}

/** What a camera word asks for when the viewport changes its size: two cameras do not compare by their widths then, so the width is named. */
function resizedAdvice(move: HintMove, before: Snapshot, after: Snapshot, views: { from: StillView; to: StillView }, frame: Frame): string {
  const same = (zoomWidth(views.from, frame) * views.to.viewport.width) / frame.designWidth;
  const here = `its animation is ${views.to.viewport.width} wide here, so`;
  if (move === 'zoom-in') return `needs a closer camera than "${before.id}": ${here} a "camera" width below ${Math.floor(ZOOM_IN_SHARE * same)}.`;
  if (move === 'zoom-out') return `needs a wider camera than "${before.id}": ${here} a "camera" width above ${Math.ceil(ZOOM_OUT_SHARE * same)}.`;
  return `moves the camera sideways at the same size: ${here} give "${after.id}" a "camera" width of about ${Math.round(same)}, ${panPlace(before, views)}.`;
}

/** The fault of one camera word when the two views do not show it, or null. */
function cameraFault(project: Project, move: HintMove, before: Snapshot, after: Snapshot): string | null {
  if (cameraHolds(project, move, before, after)) return null;
  const lead = `Key frame "${after.id}": "${move}"`;
  const covered = [before, after].find(isSpeakerOnly);
  if (covered !== undefined) return `${lead} has no camera to move: the speaker fills "${covered.id}". Use another word, such as "fade" or "move".`;
  const views = { from: viewOf(project, before), to: viewOf(project, after) };
  if (!isSameSize(views.from.viewport, views.to.viewport)) return `${lead} ${resizedAdvice(move, before, after, views, project.frame)}`;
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
    if (!isSeenIn(after, id)) return false;
    if (after.states[id]?.counting === true) return true;
    return isSeenIn(before, id) && valueIn(project, before, id) !== valueIn(project, after, id);
  });
}

/** Whether a word of a hint holds for a move: a camera word by the two cameras, `count` by a figure that counts; every other word always does. */
export function moveHolds(project: Project, move: HintMove, before: Snapshot, after: Snapshot): boolean {
  return move === 'count' ? hasCount(project, before, after) : cameraHolds(project, move, before, after);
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

/**
 * The hints with only what really stays in `keeps`: an element that is not seen on both sides of the move is taken out,
 * such as a title that gets new words, which is another element. What the move shows is not in question, so the model is
 * not asked again (`staysInMove`). An id that is no element is taken out too: `keyFrameFaults` names it, from the hints as
 * they were written.
 */
export function withHeldKeeps<Read extends FramesRead>(project: Project, read: Read): Read {
  const held = hintedMoves(project, read).map(({ before, after, hint }) => [after.id, { ...hint, keeps: hint.keeps.filter((id) => staysInMove(project, before, after, id)) }] as const);
  return { ...read, hints: { ...read.hints, ...Object.fromEntries(held) } };
}

function countFault(project: Project, { before, after, hint }: HintedMove): string[] {
  if (!hint.moves.includes('count') || moveHolds(project, 'count', before, after)) return [];
  return [`Key frame "${after.id}": "count" needs a figure that changes its "value" from "${before.id}", or one with "counting": true.`];
}

/**
 * The faults of a storyboard that only the assembled frames show, kind by kind: key visuals seen in fewer than two
 * frames, `keeps` that are no elements, camera words the cameras do not show, `count` without a figure to count.
 * `read`: what `readKeyFramesAnswer` gave.
 */
export function keyFrameFaults(project: Project, read: FramesRead): string[] {
  const byId = new Map(project.story.snapshots.map((snapshot) => [snapshot.id, snapshot]));
  const frames = read.frameIds.map((id) => byId.get(id)).filter((frame): frame is Snapshot => frame !== undefined);
  const elementIds = new Set(project.story.elements.map((element) => element.id));
  const moves = hintedMoves(project, read);
  return [
    ...keyVisualFaults(frames, read),
    ...moves.flatMap((move) => keepsFaults(move, elementIds)),
    ...moves.flatMap(({ before, after, hint }) => hint.moves.map((move) => cameraFault(project, move, before, after)).filter((fault): fault is string => fault !== null)),
    ...moves.flatMap((move) => countFault(project, move)),
  ];
}
