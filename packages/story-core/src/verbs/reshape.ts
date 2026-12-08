import { arrangeInside, bounds, center, type Arrangement } from './arrange';
import { commitStill, isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { assertDistinct, fitCamera, groupSizes, stageIn, stillTitle } from './common';
import type { ElementState, TransitionEase, TransitionPath } from '../types';

/**
 * The same elements travel into a new shape. Nothing enters or leaves, so the
 * audience sees one diagram change instead of a new picture.
 */
export interface ReshapeStep {
  group: string[];
  into: Arrangement;
  /** Element the cycle goes around. It stays where it is. Only for `cycle`. */
  around?: string;
  line: string;
  title?: string;
  seconds?: number;
  ease?: TransitionEase;
  /** Omitted means `arc`, so cards swing past each other instead of colliding. */
  path?: TransitionPath;
}

export function reshape(draft: StoryDraft, step: ReshapeStep): StoryDraft {
  const still = requireStill(draft, 'reshape');
  assertDistinct(step.group, 'reshape');
  for (const id of step.group) {
    requireElement(draft, id);
    if (!isVisible(still, id)) throw new Error(`"reshape": "${id}" is not on screen; bring it in with "grow" or "travel"`);
  }
  const hub = hubBox(draft, step);
  const groupBox = bounds(step.group.map((id) => still.states[id]).filter((box): box is ElementState => box != null));
  const middle = groupBox ? center(groupBox) : center(still.camera);
  const around = {
    x: middle.x - still.camera.width / 2,
    y: middle.y - still.camera.height / 2,
    width: still.camera.width,
    height: still.camera.height,
  };
  const placed = arrangeInside(step.group, step.into, {
    stage: stageIn(around),
    sizes: groupSizes(draft, step.group, still.camera),
    ...(hub ? { hub } : {}),
  });
  const needed = [...Object.values(placed), ...(hub ? [hub] : [])];
  return commitStill(draft, {
    title: stillTitle(draft, step.around ? [step.around] : step.group, draft.title, step.title),
    line: step.line,
    states: { ...still.states, ...placed },
    camera: fitCamera(still.camera, needed, draft.frame, 'reshape'),
    move: { seconds: step.seconds ?? 1.4, ease: step.ease ?? 'settle', path: step.path ?? 'arc' },
  });
}

function hubBox(draft: StoryDraft, step: ReshapeStep): ElementState | undefined {
  if (!step.around) return undefined;
  if (step.into !== 'cycle') throw new Error('"reshape": "around" only applies to a cycle');
  if (step.group.includes(step.around)) throw new Error(`"reshape": the hub "${step.around}" cannot be in the group`);
  requireElement(draft, step.around);
  const box = draft.current?.states[step.around];
  if (!box || box.opacity <= 0.01) throw new Error(`"reshape": the hub "${step.around}" is not on screen`);
  return box;
}
