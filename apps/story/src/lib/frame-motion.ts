import { readRenamedField, sameStaging, stagingOf, viewOf, windowShift, zoomWidth, type ElementState, type Project, type Snapshot } from '@visual-flow/story-core';
import { keySnapshotIds, type FrameOrigin } from './frame-origins';

/**
 * What moves on the way into one key frame, for the player's inspector: what enters, leaves,
 * moves, grows or shrinks, counts or is drawn, what the camera does, and the move itself.
 * Compared with the key frame before it; children are compared within their parent.
 */
export interface FrameMotion {
  /** The key frame it comes from; null for the first. */
  fromId: string | null;
  enters: string[];
  exits: string[];
  moves: string[];
  resizes: string[];
  counts: string[];
  draws: string[];
  /** What the camera does: still, pans, zooms in or out. */
  camera: 'still' | 'pans' | 'zooms in' | 'zooms out';
  /** The move into it as written: length, ease, path, interim pictures it passes, elements given their own window. */
  move: { seconds: number; ease: string; path: string; via: number; staggered: number } | null;
  /** A picture that builds up while it is spoken (free scenes): steps and how each enters. */
  build: { steps: number; enter: string } | null;
  /** Texts typed and numbers counting up while the line is spoken. */
  typed: string[];
  counting: string[];
}

/** Share of a size or place below which a change is not counted as a move. */
const STILL = 0.01;

const seen = (state: ElementState | undefined): boolean => (state?.opacity ?? 0) > 0;

export function frameMotion(project: Project, snapshotId: string, origin?: FrameOrigin): FrameMotion | null {
  const { story } = project;
  const keys = keySnapshotIds(project);
  const index = keys.indexOf(snapshotId);
  const to = story.snapshots.find((each) => each.id === snapshotId);
  if (index < 0 || !to) return null;
  const fromId = index > 0 ? keys[index - 1] : null;
  const from = fromId === null ? undefined : story.snapshots.find((each) => each.id === fromId);
  const motion: FrameMotion = { fromId, enters: [], exits: [], moves: [], resizes: [], counts: [], draws: [], camera: 'still', move: null, build: null, typed: [], counting: [] };
  for (const element of story.elements) {
    const [before, after] = [from?.states[element.id], to.states[element.id]];
    if (after?.typing) motion.typed.push(element.id);
    if (after?.counting) motion.counting.push(element.id);
    // A child that comes or goes with its parent is not named again (parents come first).
    const withParent = (ids: readonly string[]) => element.parentId !== undefined && ids.includes(element.parentId);
    if (!seen(before) && seen(after)) {
      if (!withParent(motion.enters)) motion.enters.push(element.id);
    } else if (seen(before) && !seen(after)) {
      if (!withParent(motion.exits)) motion.exits.push(element.id);
    }
    else if (before && after && seen(after)) compare(element.id, before, after, motion);
  }
  motion.camera = cameraMove(project, from, to);
  const into = story.transitions.find((transition) => transition.toSnapshotId === snapshotId && transition.fromSnapshotId === fromId) ?? story.transitions.find((transition) => transition.toSnapshotId === snapshotId);
  if (into) motion.move = { seconds: into.durationSeconds, ease: into.ease ?? 'settle', path: into.path ?? 'straight', via: into.via?.length ?? 0, staggered: Object.keys(into.timing ?? {}).length };
  motion.build = writtenBuild(origin);
  return motion;
}

function compare(id: string, before: ElementState, after: ElementState, motion: FrameMotion): void {
  const scale = Math.max(before.width, before.height, 1);
  if (Math.abs(before.x - after.x) / scale > STILL || Math.abs(before.y - after.y) / scale > STILL) motion.moves.push(id);
  if (Math.abs(before.width - after.width) / Math.max(before.width, 1) > STILL || Math.abs(before.height - after.height) / Math.max(before.height, 1) > STILL) motion.resizes.push(id);
  if (before.value !== undefined && after.value !== undefined && before.value !== after.value) motion.counts.push(id);
  if ((before.draw ?? 1) !== (after.draw ?? 1)) motion.draws.push(id);
}

/** Between two layouts the camera is measured in its own viewport: one that only gets more room does not move. */
function layoutCameraMove(project: Project, from: Snapshot, to: Snapshot): FrameMotion['camera'] {
  const [a, b] = [viewOf(project, from), viewOf(project, to)];
  const [before, after] = [zoomWidth(a, project.frame), zoomWidth(b, project.frame)];
  if (Math.abs(before - after) / before > STILL) return after < before ? 'zooms in' : 'zooms out';
  return windowShift(a, b) > a.camera.width * STILL ? 'pans' : 'still';
}

function cameraMove(project: Project, from: Snapshot | undefined, to: Snapshot): FrameMotion['camera'] {
  if (from && !sameStaging(stagingOf(from), stagingOf(to))) return layoutCameraMove(project, from, to);
  const [a, b] = [from?.camera, to.camera];
  if (!a || !b) return 'still';
  if (Math.abs(a.width - b.width) / a.width > STILL) return b.width < a.width ? 'zooms in' : 'zooms out';
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > a.width * STILL ? 'pans' : 'still';
}

function writtenBuild(origin: FrameOrigin | undefined): FrameMotion['build'] {
  if (origin?.mode !== 'free') return null;
  const source = origin.source as { snapshot?: Record<string, unknown> } | null;
  const written = source?.snapshot ? readRenamedField(source.snapshot, 'reveal', '').value : undefined;
  const build = written as { steps?: unknown; enter?: unknown } | null | undefined;
  if (!build || typeof build !== 'object' || !Array.isArray(build.steps)) return null;
  return { steps: build.steps.length, enter: typeof build.enter === 'string' ? build.enter : 'rise' };
}
