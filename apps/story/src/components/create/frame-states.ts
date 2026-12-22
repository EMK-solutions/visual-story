import type { BoardReview } from './board-review';
import type { VersionComparison } from './storyboard-compare';
import type { SceneView, StoryboardView } from './storyboard-view';

/** What the band and the grid of all frames say about each frame and scene. Pure. */

export type FrameChange = 'changed' | 'new';

export interface FrameState {
  isApproved: boolean;
  notes: number;
  /** Against the version before; absent: the same, or not marked. */
  change?: FrameChange;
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
  changed: number;
  added: number;
}

/** The frames of the shown version that *Compare* calls changed or new. */
export function frameChanges({ rows }: VersionComparison): ReadonlyMap<string, FrameChange> {
  return new Map(rows.flatMap(({ frameId, change }) => (change === 'changed' || change === 'new' ? [[frameId, change] as const] : [])));
}

/** Without a review: no approvals, no notes. `notes` of a frame are its own, not those that reach it. */
export function boardStates(view: StoryboardView, review: BoardReview | undefined, changes?: ReadonlyMap<string, FrameChange>): BoardStates {
  const frames = view.scenes.flatMap((scene) => scene.frames);
  return {
    frames: new Map(
      frames.map(({ snapshotId }) => [
        snapshotId,
        { isApproved: review?.isApproved(snapshotId) ?? false, notes: review?.noteCount({ scope: 'frame', target: snapshotId }) ?? 0, change: changes?.get(snapshotId) },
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
    changed: own.filter((state) => state?.change === 'changed').length,
    added: own.filter((state) => state?.change === 'new').length,
    notes: own.reduce((sum, state) => sum + (state?.notes ?? 0), states.sceneNotes.get(scene.sceneId) ?? 0),
  };
}

/** '5 frames · 2 changed · 1 new · 2 approved · 1 note'; zero parts left out. */
export function summaryWords({ frames, approved, notes, changed, added }: SceneSummary): string {
  const parts = [`${frames} ${frames === 1 ? 'frame' : 'frames'}`];
  if (changed > 0) parts.push(`${changed} changed`);
  if (added > 0) parts.push(`${added} new`);
  if (approved > 0) parts.push(`${approved} approved`);
  if (notes > 0) parts.push(`${notes} ${notes === 1 ? 'note' : 'notes'}`);
  return parts.join(' · ');
}

/** '', 'approved', '1 note', '2 notes'; a change comes first: 'changed, 2 notes'. */
export function stateWords({ isApproved, notes, change }: FrameState): string {
  const count = notes === 0 ? null : notes === 1 ? '1 note' : `${notes} notes`;
  return [change, isApproved ? 'approved' : count].filter(Boolean).join(', ');
}
