import type { BoardStates } from './frame-states';
import { frameRanges } from './reach-words';
import type { SceneView, StoryboardView } from './storyboard-view';

/** What *Approve all frames* of a scene does, and the line that says it. Pure. */

/** Frame ids in story order. */
export interface SceneApproval {
  /** Not approved, no note of their own. */
  open: string[];
  /** Not approved, with notes of their own. */
  noted: string[];
  approved: string[];
}

export function sceneApproval(scene: SceneView, states: BoardStates): SceneApproval {
  const frames = scene.frames.map(({ snapshotId }) => ({ id: snapshotId, state: states.frames.get(snapshotId) }));
  const open = frames.filter(({ state }) => !state?.isApproved);
  return {
    open: open.filter(({ state }) => !state?.notes).map(({ id }) => id),
    noted: open.filter(({ state }) => state?.notes).map(({ id }) => id),
    approved: frames.filter(({ state }) => state?.isApproved).map(({ id }) => id),
  };
}

/** The line in the scene's menu, with what the button leaves out and why. */
export function sceneApprovalLine(view: StoryboardView, { open, noted }: SceneApproval): string {
  const out = frameRanges(view, noted);
  const why = noted.length === 1 ? 'it has a note of its own.' : 'they have notes of their own.';
  if (open.length === 0) {
    if (noted.length === 0) return 'All frames are approved.';
    return `${out} ${noted.length === 1 ? 'is' : 'are'} left out: ${why}`;
  }
  const approves = `Approves ${open.length === 1 ? 'frame' : 'frames'} ${frameRanges(view, open)}.`;
  return noted.length === 0 ? approves : `${approves} Leaves out ${out}: ${why}`;
}
