import { arrangeInside, type Arrangement, type Size } from './arrange';
import { commitStill, isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { EMPTY_HOLD_SECONDS, textIds, typeWords, withoutWords, type WordByWordFields } from './words';
import {
  assertDistinct,
  assertOrigin,
  assertZoom,
  canShrink,
  entryBoxes,
  exitStates,
  fitCamera,
  groupSizes,
  resolveEnter,
  resolveExit,
  stageIn,
  stillTitle,
  type Area,
  type EnterFields,
  type ExitFields,
} from './common';
import type { Camera, ElementState, TransitionEase } from '../types';

export type Direction = 'right' | 'left' | 'below' | 'above';

/**
 * The camera moves to empty canvas next to the current view, and a new group
 * enters there. Everything already placed stays where it is.
 */
export interface TravelStep extends EnterFields, ExitFields, WordByWordFields {
  to: Direction;
  enter?: string[];
  /** Omitted means `row`. */
  arrange?: Exclude<Arrangement, 'cycle'>;
  area?: Area;
  size?: Size;
  /** Elements that must stay in view; the window widens to hold them. */
  keep?: string[];
  /** Elements left behind that leave the canvas with `exitTo` / `exitStyle` (default: fade). */
  drop?: string[];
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
  const entering = resolveEnter(step, { from: 'place', style: 'rise' });
  assertOrigin(still.states, entering.from, 'travel');
  const drop = step.drop ?? [];
  for (const id of drop) {
    requireElement(draft, id);
    if (!isVisible(still, id)) throw new Error(`"travel": "${id}" in "drop" is not on screen`);
  }
  const context = { camera: still.camera, boxOf: (id: string) => still.states[id] };
  const dropped = exitStates(drop, still.states, resolveExit(step, { to: 'place', style: 'fade' }), context);
  const states = { ...still.states, ...placed, ...dropped };
  const title = stillTitle(draft, enter, draft.title, step.title);
  const typed = step.wordByWord ? textIds(draft, enter) : [];
  const moved = commitStill(draft, {
    title,
    line: typed.length > 0 ? '' : step.line,
    states: withoutWords(states, typed),
    camera,
    park: entryBoxes(enter, states, entering, { camera, boxOf: (id) => still.states[id] }),
    move: { seconds: step.seconds ?? 1.6, ease: step.ease ?? 'settle', path: 'straight' },
    ...(typed.length > 0 ? { kind: 'interim' as const, hold: EMPTY_HOLD_SECONDS } : {}),
  });
  return typed.length > 0 ? typeWords(moved, typed, step.line, title) : moved;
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
