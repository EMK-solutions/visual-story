import type { Camera, Project } from '@visual-flow/story-core';

/** A close-up of a key visual: a camera on the element's box. Pure. */

export const KEY_VISUAL_PAD = 0.15;
/** An element is seen above this opacity. */
const SEEN_OPACITY = 0.01;

/** A camera on the element's box in the snapshot: the box grown by KEY_VISUAL_PAD × its larger side on each side, then widened or heightened around its centre to the frame's ratio. Null when the snapshot or the element's state is missing, the element is unseen or has a `parentId`. */
export function keyVisualCamera(project: Project, snapshotId: string, elementId: string): Camera | null {
  const state = project.story.snapshots.find((one) => one.id === snapshotId)?.states[elementId];
  const element = project.story.elements.find((one) => one.id === elementId);
  if (!state || !element || element.parentId !== undefined || state.opacity <= SEEN_OPACITY) return null;
  const pad = KEY_VISUAL_PAD * Math.max(state.width, state.height);
  const width = state.width + 2 * pad;
  const height = state.height + 2 * pad;
  if (!(width > 0) || !(height > 0)) return null;
  const ratio = project.frame.designWidth / project.frame.designHeight;
  const cx = state.x + state.width / 2;
  const cy = state.y + state.height / 2;
  const camWidth = Math.max(width, height * ratio);
  const camHeight = Math.max(height, width / ratio);
  return { x: cx - camWidth / 2, y: cy - camHeight / 2, width: camWidth, height: camHeight };
}

/** A copy of the project with that snapshot's `camera` set to `keyVisualCamera`; the input is never changed; null as above. */
export function keyVisualProject(project: Project, snapshotId: string, elementId: string): Project | null {
  const camera = keyVisualCamera(project, snapshotId, elementId);
  if (camera === null) return null;
  const snapshots = project.story.snapshots.map((snapshot) => (snapshot.id === snapshotId ? { ...snapshot, camera } : snapshot));
  return { ...project, story: { ...project.story, snapshots } };
}
