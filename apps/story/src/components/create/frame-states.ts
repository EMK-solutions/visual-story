import type { BoardReview } from './board-review';
import type { SceneView, StoryboardView } from './storyboard-view';

/** What the band and the grid of all frames say about each frame and scene. Pure. */

export interface FrameState {
  isApproved: boolean;
  notes: number;
}

export interface BoardStates {
  frames: ReadonlyMap<string, FrameState>;
  sceneNotes: ReadonlyMap<string, number>;
}

export interface SceneSummary {
  frames: number;
  approved: number;
  /** Those of its frames and its own. */
  notes: number;
}

/** Without a review: no approvals, no notes. `notes` of a frame are its own, not those that reach it. */
export function boardStates(view: StoryboardView, review: BoardReview | undefined): BoardStates {
  const frames = view.scenes.flatMap((scene) => scene.frames);
  return {
    frames: new Map(
      frames.map(({ snapshotId }) => [
        snapshotId,
        { isApproved: review?.isApproved(snapshotId) ?? false, notes: review?.noteCount({ scope: 'frame', target: snapshotId }) ?? 0 },
      ]),
    ),
    sceneNotes: new Map(view.scenes.map(({ sceneId }) => [sceneId, review?.noteCount({ scope: 'scene', target: sceneId }) ?? 0])),
  };
}

export function sceneSummary(scene: SceneView, states: BoardStates): SceneSummary {
  const own = scene.frames.map((frame) => states.frames.get(frame.snapshotId));
  return {
    frames: scene.frames.length,
    approved: own.filter((state) => state?.isApproved).length,
    notes: own.reduce((sum, state) => sum + (state?.notes ?? 0), states.sceneNotes.get(scene.sceneId) ?? 0),
  };
}

/** '', 'approved', '1 note', '2 notes'. */
export function stateWords({ isApproved, notes }: FrameState): string {
  if (isApproved) return 'approved';
  if (notes === 0) return '';
  return notes === 1 ? '1 note' : `${notes} notes`;
}
