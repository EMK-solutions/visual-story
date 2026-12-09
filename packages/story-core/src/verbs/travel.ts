import { arrangeInside, type Arrangement, type Size } from './arrange';
import { commitStill, isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { assertDistinct, assertZoom, canShrink, entryBoxes, fitCamera, groupSizes, stageIn, stillTitle, type Area, type Entrance } from './common';
import type { Camera, ElementState, TransitionEase } from '../types';

export type Direction = 'right' | 'left' | 'below' | 'above';

/**
 * The camera moves to empty canvas next to the current view, and a new group
 * enters there. Everything already placed stays where it is.
 */
export interface TravelStep {
  to: Direction;
  enter?: string[];
  /** Omitted means `row`. */
  arrange?: Exclude<Arrangement, 'cycle'>;
  area?: Area;
  size?: Size;
  /** Elements that must stay in view; the window widens to hold them. */
  keep?: string[];
  /** Omitted means `rise`. */
  entrance?: Entrance;
  line: string;
  title?: string;
  seconds?: number;
  ease?: TransitionEase;
}

/** Space between neighbouring regions, as a share of the window. */
const REGION_GAP = 0.15;

export function travel(draft: StoryDraft, step: TravelStep): StoryDraft {
  const still = requireStill(draft, 'travel');
  const enter = step.enter ?? [];
  if (enter.length > 0) assertDistinct(enter, 'travel');
  for (const id of enter) {
    requireElement(draft, id);
    if (isVisible(still, id)) throw new Error(`"travel": "${id}" is already on screen; list it in "keep" instead`);
  }
  const region = nextRegion(still.camera, step.to);
  const placed = arrangeInside(enter, step.arrange ?? 'row', {
    stage: stageIn(region, step.area),
    sizes: groupSizes(draft, enter, region, step.size),
    shrink: canShrink(draft, enter),
  });
  const kept = (step.keep ?? []).map((id) => keptBox(draft, id));
  const camera = fitCamera(region, [...Object.values(placed), ...kept], draft.frame, 'travel');
  assertZoom(still.camera, camera, 'travel');
  const states = { ...still.states, ...placed };
  return commitStill(draft, {
    title: stillTitle(draft, enter, draft.title, step.title),
    line: step.line,
    states,
    camera,
    park: entryBoxes(enter, states, step.entrance ?? 'rise'),
    move: { seconds: step.seconds ?? 1.6, ease: step.ease ?? 'settle', path: 'straight' },
  });
}

/** A window the same size as `camera`, one step away in `direction`. */
export function nextRegion(camera: Camera, direction: Direction): Camera {
  const dx = camera.width * (1 + REGION_GAP);
  const dy = camera.height * (1 + REGION_GAP);
  switch (direction) {
    case 'right':
      return { ...camera, x: camera.x + dx };
    case 'left':
      return { ...camera, x: camera.x - dx };
    case 'below':
      return { ...camera, y: camera.y + dy };
    case 'above':
      return { ...camera, y: camera.y - dy };
  }
}

function keptBox(draft: StoryDraft, id: string): ElementState {
  requireElement(draft, id);
  const box = draft.current?.states[id];
  if (!box || box.opacity <= 0.01) throw new Error(`"travel": "${id}" in "keep" is not on screen`);
  return box;
}
