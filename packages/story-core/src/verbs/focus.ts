import { isStrokeContent } from '../kinds';
import { center, type Box } from './arrange';
import { commitStill, isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { assertZoom, entrySize, exitStates, fitCamera, isCard, resolveExit, stillTitle, type ExitFields } from './common';
import { fadeFirst, othersOnScreen, type FadeFirstFields } from './fade-first';
import { nextRegion, type Direction } from './travel';
import type { Camera, Element, ElementState, Frame, TimingWindow, TransitionEase } from '../types';

/** The role the focused element takes in the new picture. */
export type FocusRole = 'header' | 'rail' | 'center';

/**
 * Move on to one element: it becomes the header (or left rail, or centre) of a
 * fresh picture while everything else leaves. The next steps then explain it in
 * the free space below the header or right of the rail.
 *
 * Compare `zoom`, where only the camera moves and nothing is re-laid.
 */
export interface FocusStep extends ExitFields, FadeFirstFields {
  on: string;
  /** Omitted means `header`. */
  as?: FocusRole;
  /** `zoom` (default): the same view, the rest pushed outward. `travel`: a fresh view next to this one. */
  mode?: 'zoom' | 'travel';
  /** With `travel`. Omitted means `right`. */
  to?: Direction;
  /** Elements that stay as they are, e.g. a title. */
  keep?: string[];
  line: string;
  title?: string;
  seconds?: number;
  ease?: TransitionEase;
}

/** The focused element's height in the new view, as a share of it: header and rail both read as a title. */
const ROLE_HEIGHT = 0.16;
/** Never wider than this share of the view. */
const ROLE_MAX_WIDTH = 0.84;
const HEADER_TOP = 0.07;
const RAIL_LEFT = 0.05;
/** The rest leaves first; the focused element starts a little later and lands last. */
const EXIT_WINDOW: TimingWindow = { start: 0, end: 0.45 };
const FOCUS_WINDOW: TimingWindow = { start: 0.15, end: 1 };

export function focus(start: StoryDraft, step: FocusStep): StoryDraft {
  const element = requireElement(start, step.on);
  if (!isVisible(requireStill(start, 'focus'), step.on)) throw new Error(`"focus": "${step.on}" is not on screen`);
  const stay = [step.on, ...(step.keep ?? [])];
  const draft = step.fadeFirst ? fadeFirst(start, othersOnScreen(start, stay), stillTitle(start, [step.on], start.title, step.title)) : start;
  const still = requireStill(draft, 'focus');
  const from = still.states[step.on] as ElementState;
  const keep = new Set(step.keep ?? []);
  for (const id of keep) {
    requireElement(draft, id);
    if (id === step.on) throw new Error(`"focus": "${id}" is the focus; do not list it in "keep"`);
    if (!isVisible(still, id)) throw new Error(`"focus": "${id}" in "keep" is not on screen`);
  }
  const mode = step.mode ?? 'zoom';
  const region = mode === 'travel' ? nextRegion(still.camera, step.to ?? 'right') : still.camera;
  const role = step.as ?? 'header';
  const box = roleBox(element, role, region, draft.frame, draft.elements);
  const leaving = leavers(draft, still.states, step.on, keep);
  const exit = resolveExit(step, { to: 'place', style: mode === 'zoom' ? 'scatter' : 'fade' });
  const gone = exitStates(leaving, still.states, exit, {
    camera: still.camera,
    boxOf: (id) => still.states[id],
    focus: center(from),
  });
  const kept = [...keep].map((id) => still.states[id]).filter((item): item is ElementState => item != null);
  const camera = assertZoom(still.camera, fitCamera(region, [box, ...kept], draft.frame, 'focus'), 'focus');
  const timing: Record<string, TimingWindow> = { [step.on]: FOCUS_WINDOW };
  for (const id of leaving) timing[id] = EXIT_WINDOW;
  return commitStill(draft, {
    title: stillTitle(draft, [step.on], draft.title, step.title),
    line: step.line,
    states: { ...still.states, ...gone, [step.on]: box },
    camera,
    timing,
    move: { seconds: step.seconds ?? 1.6, ease: step.ease ?? 'settle', path: 'straight' },
  });
}

/**
 * The focused element's box in `view` for its role. It keeps its own proportions
 * (cards are scaled, never stretched) and is scaled up to read as a title:
 * - `header`: top centre, so its parts go below;
 * - `rail`: left edge, vertically centred, so its parts go to the right;
 * - `center`: its base size in the middle.
 * A card is never smaller than its base size.
 */
export function roleBox(
  element: Element,
  role: FocusRole,
  view: Camera,
  frame: Frame,
  elements: readonly Element[] = [element],
): ElementState {
  const base = entrySize(element, view, frame, undefined, elements);
  const aspect = base.height > 0 ? base.width / base.height : 1;
  let height = role === 'center' ? base.height : Math.max(view.height * ROLE_HEIGHT, isCard(element) ? base.height : 0);
  let width = height * aspect;
  if (width > view.width * ROLE_MAX_WIDTH) {
    width = view.width * ROLE_MAX_WIDTH;
    height = width / aspect;
  }
  const middle = center(view);
  const box: Box =
    role === 'header'
      ? { x: middle.x - width / 2, y: view.y + view.height * HEADER_TOP, width, height }
      : role === 'rail'
        ? { x: view.x + view.width * RAIL_LEFT, y: middle.y - height / 2, width, height }
        : { x: middle.x - width / 2, y: middle.y - height / 2, width, height };
  return { ...box, opacity: 1 };
}

/** Everything on screen except the focus, what is kept, and strokes (lines follow their ends). */
function leavers(draft: StoryDraft, states: Record<string, ElementState>, focusId: string, keep: ReadonlySet<string>): string[] {
  return Object.entries(states)
    .filter(([id, box]) => {
      if (id === focusId || keep.has(id) || box.opacity <= 0.01) return false;
      return !isStrokeContent(requireElement(draft, id).content);
    })
    .map(([id]) => id);
}
