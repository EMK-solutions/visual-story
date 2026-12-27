import { toView } from '../anchor';
import { resolveWorldStates } from '../nesting';
import { viewOf, viewportOf } from '../staging/viewport';
import type { Project } from '../types';
import type { TextBox } from './types';

/** Where a text stands in a key frame, in every measure an edit needs (TE). Pure. */

export interface TextPlace {
  /** As its state holds it: what a `box` step changes. */
  local: TextBox;
  /** In the units its letters are measured in. */
  world: TextBox;
  /** In shares of what the camera shows; may reach outside. */
  view: TextBox;
  /** Pixels of the output for one unit of `world`: how large the letters are seen. */
  zoom: number;
  /** Its place is a share of the panel it is in. */
  isInPanel: boolean;
}

const boxOf = ({ x, y, width, height }: TextBox): TextBox => ({ x, y, width, height });

/** Null for a frame or a text that is not there. */
export function textPlace(project: Project, frameId: string, elementId: string): TextPlace | null {
  const snapshot = project.story.snapshots.find(({ id }) => id === frameId);
  const element = project.story.elements.find(({ id }) => id === elementId);
  const state = snapshot?.states[elementId];
  if (snapshot === undefined || element === undefined || state === undefined) return null;
  const world = resolveWorldStates(project.story.elements, snapshot.states)[elementId];
  if (world === undefined || world.width <= 0 || world.height <= 0) return null;
  const view = toView(world, viewOf(project, snapshot).camera);
  return {
    local: boxOf(state),
    world: boxOf(world),
    view: boxOf(view),
    zoom: (view.width * viewportOf(project, snapshot).width) / world.width,
    isInPanel: element.parentId !== undefined && state.detached !== true,
  };
}

/** The box in its state for a box in the view, by how the two compare now. */
export function localBox({ local, view }: Pick<TextPlace, 'local' | 'view'>, to: TextBox): TextBox {
  const [wide, high] = [local.width / view.width, local.height / view.height];
  return { x: local.x + (to.x - view.x) * wide, y: local.y + (to.y - view.y) * high, width: to.width * wide, height: to.height * high };
}
