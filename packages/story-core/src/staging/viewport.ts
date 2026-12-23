import { fullFrameCamera, interpolateCamera, interpolateView } from '../camera';
import type { Camera, Frame, Project, Snapshot, TransitionEase, ViewBox } from '../types';
import { outputBox, stagingBoxes } from './boxes';
import { stagingOf } from './types';

/**
 * What a picture's camera fills (ADR-015): the viewport of its staging, and the camera in it. Never imports the
 * timeline, which asks here for every still and move.
 */

export interface StillView {
  viewport: ViewBox;
  camera: Camera;
}

type Still = Pick<Snapshot, 'id' | 'camera' | 'staging'>;

/** What the rules need: a project has it, and so do the written snapshots and beats of an answer. */
export interface ViewSource {
  frame: Frame;
  stills: readonly Still[];
  /** Snapshot ids in playing order, one per beat. Called only when a `speaker` picture is asked for. */
  playback: () => readonly string[];
}

export const projectViews = ({ frame, story }: Project): ViewSource => ({
  frame,
  stills: story.snapshots,
  playback: () => story.sceneIds.flatMap((sceneId) => (story.scenes[sceneId]?.beats ?? []).map(({ snapshotId }) => snapshotId)),
});

const isSpeaker = (still: Still): boolean => stagingOf(still).kind === 'speaker';

/** The view of a picture by its own staging and camera. For `speaker`, which has neither: the whole output. */
function ownView(frame: Frame, still: Still): StillView {
  const viewport = stagingBoxes(stagingOf(still), frame).viewport ?? outputBox(frame);
  return { viewport, camera: still.camera ?? { x: 0, y: 0, width: viewport.width, height: viewport.height } };
}

/** The whole output with the full camera: what shows when there is no picture. */
export const outputView = (frame: Frame): StillView => ({ viewport: outputBox(frame), camera: fullFrameCamera(frame) });

/**
 * The picture whose view a `speaker` picture takes: the nearest one that is not `speaker` before its first use in the
 * story, else after it. Without a beat, the same by its place in the list of stills.
 */
function neighbourOf({ stills, playback }: ViewSource, still: Still): Still | undefined {
  const byId = new Map(stills.map((each) => [each.id, each]));
  const played = playback().flatMap((id) => byId.get(id) ?? []);
  const isPlayed = played.some(({ id }) => id === still.id);
  const order = isPlayed ? played : stills;
  const at = order.findIndex(({ id }) => id === still.id);
  const hasView = (each: Still): boolean => !isSpeaker(each);
  return order.slice(0, Math.max(at, 0)).reverse().find(hasView) ?? order.slice(at + 1).find(hasView);
}

/** The view of a picture at rest. */
export function stillView(source: ViewSource, still: Still): StillView {
  if (!isSpeaker(still)) return ownView(source.frame, still);
  const neighbour = neighbourOf(source, still);
  return neighbour ? ownView(source.frame, neighbour) : outputView(source.frame);
}

export const viewOf = (project: Project, snapshot: Snapshot): StillView => stillView(projectViews(project), snapshot);

export const viewportOf = (project: Project, snapshot: Snapshot): ViewBox => viewOf(project, snapshot).viewport;

/** A viewport as a frame, for code that measures a picture in one. The output itself when it has the output's size. */
export function frameOfViewport({ width, height }: ViewBox, output: Frame): Frame {
  if (width === output.designWidth && height === output.designHeight) return output;
  return { aspectRatio: `${width}:${height}`, designWidth: width, designHeight: height };
}

/** The frame that the camera of a picture fills. */
export const viewFrame = (project: Project, snapshot: Snapshot): Frame => frameOfViewport(viewportOf(project, snapshot), project.frame);

/** Whether two viewports have one size; their places may differ. */
export const isSameSize = (a: ViewBox, b: ViewBox): boolean => a.width === b.width && a.height === b.height;

/** The view of a move at one moment, and the views of its two ends. */
export interface MoveView {
  from: StillView;
  to: StillView;
  now: StillView;
  /** The two viewports differ in size. A change of place alone does not count. */
  isResized: boolean;
}

/**
 * The view at `progress` of a move. A `speaker` end takes the view of the other end, so the animation stands still under
 * the speaker who grows over it; a move between two `speaker` pictures stands still in the view of the first.
 */
export function moveView(source: ViewSource, from: Still, to: Still, progress: number, ease: TransitionEase): MoveView {
  const start = stillView(source, isSpeaker(from) && !isSpeaker(to) ? to : from);
  const end = isSpeaker(to) ? start : stillView(source, to);
  const isResized = !isSameSize(start.viewport, end.viewport);
  const now = isResized
    ? interpolateView(start, end, progress, ease)
    : { viewport: interpolateCamera(start.viewport, end.viewport, progress, ease), camera: interpolateCamera(start.camera, end.camera, progress, ease) };
  return { from: start, to: end, now, isResized };
}

/** The camera's width as if its viewport had the output's width: smaller = closer. Exactly `camera.width` when the widths are equal. */
export const zoomWidth = ({ viewport, camera }: StillView, output: Frame): number =>
  viewport.width === output.designWidth ? camera.width : (camera.width * output.designWidth) / viewport.width;

/** How far the shorter of two spans reaches outside the longer one. */
function reachOutside(startA: number, lengthA: number, startB: number, lengthB: number): number {
  const [shorter, longer] = lengthA <= lengthB ? [[startA, lengthA], [startB, lengthB]] : [[startB, lengthB], [startA, lengthA]];
  const before = longer[0] - shorter[0];
  const after = shorter[0] + shorter[1] - (longer[0] + longer[1]);
  return Math.max(0, before, after);
}

/**
 * How far the view moves, in world units. Viewports of one size: the distance of the camera centres. Otherwise how far
 * the smaller window reaches outside the larger one: 0 when one lies inside the other.
 */
export function windowShift(from: StillView, to: StillView): number {
  const [a, b] = [from.camera, to.camera];
  if (isSameSize(from.viewport, to.viewport)) {
    return Math.hypot(b.x + b.width / 2 - (a.x + a.width / 2), b.y + b.height / 2 - (a.y + a.height / 2));
  }
  return Math.hypot(reachOutside(a.x, a.width, b.x, b.width), reachOutside(a.y, a.height, b.y, b.height));
}
