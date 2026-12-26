import { insideOf, SEEN_OPACITY, type Camera, type ElementState, type Project, type Staging } from '@visual-flow/story-core';

/** A close-up of a key visual or a building block: a camera on the element's box, and with `alone` only the element drawn. Pure. */

export const KEY_VISUAL_PAD = 0.15;
/** A close-up never zooms in more than this many times on the frame. */
export const KEY_VISUAL_MAX_ZOOM = 4;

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
  const minWidth = project.frame.designWidth / KEY_VISUAL_MAX_ZOOM;
  const camWidth = Math.max(width, height * ratio, minWidth);
  const camHeight = Math.max(height, width / ratio, minWidth / ratio);
  return { x: cx - camWidth / 2, y: cy - camHeight / 2, width: camWidth, height: camHeight };
}

const CONTENT_ONLY: Staging = { kind: 'content' };

/** A state without the look a still picks for it (TT P5): the element's own look. */
function ownLook(state: ElementState): ElementState {
  const { look: _look, ...own } = state;
  return own;
}

export interface CloseUpOptions {
  /**
   * Draw the element alone: in that snapshot every other element is at opacity 0; the element and the elements inside it (by
   * `parentId`, any depth) keep their states without `look`, so a building block is drawn in its own look (its design), not in
   * the variant its frame picks (TT P5).
   */
  alone?: boolean;
}

/** A copy of the project with that snapshot's `camera` set to `keyVisualCamera`, without a speaker (the close-up has the output's shape), and, with `alone`, only the element drawn, in its own look (the other states are kept at opacity 0, so the timeline holds the still); without `alone` the frame is shown as it is, its looks too; the input is never changed; null as `keyVisualCamera`. */
export function keyVisualProject(project: Project, snapshotId: string, elementId: string, options: CloseUpOptions = {}): Project | null {
  const camera = keyVisualCamera(project, snapshotId, elementId);
  if (camera === null) return null;
  const kept = options.alone === true ? new Set([elementId, ...insideOf(project.story.elements, elementId)]) : null;
  const hidden = (states: Project['story']['snapshots'][number]['states']): Project['story']['snapshots'][number]['states'] =>
    kept === null ? states : Object.fromEntries(Object.entries(states).map(([id, state]) => [id, kept.has(id) ? ownLook(state) : { ...state, opacity: 0 }]));
  const snapshots = project.story.snapshots.map((snapshot) => (snapshot.id === snapshotId ? { ...snapshot, camera, staging: CONTENT_ONLY, states: hidden(snapshot.states) } : snapshot));
  return { ...project, story: { ...project.story, snapshots } };
}
