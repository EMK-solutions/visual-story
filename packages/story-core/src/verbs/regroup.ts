import { isStrokeContent } from '../kinds';
import { resolveWorldStates } from '../nesting';
import type { ElementState, TimingWindow, TransitionEase } from '../types';
import { arrangeBoxes, bounds, center, contains, type Arrangement, type Box, type Size } from './arrange';
import { commitStill, fullStates, isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { partId } from './children';
import {
  assertDistinct,
  entryBoxes,
  entrySize,
  exitStates,
  resolveEnter,
  resolveExit,
  stillTitle,
  type EnterFields,
  type ExitFields,
} from './common';
import { freeStage } from './free-space';

/**
 * Regroup many cards at once: each card keeps one part (its icon, by default),
 * the rest of every card fades, and the kept parts gather into a new shape,
 * a ring by default. A `hub` may enter the centre of the ring.
 * Everything else on screen stays (a title on top, say); `drop` sends some away.
 */
export interface RegroupStep extends EnterFields, ExitFields {
  /** Cards (or groups) on screen. */
  group: string[];
  /** Part kept from each, by role or child id. Omitted means `icon`. */
  keep?: string;
  /** Omitted means `cycle`. */
  arrange?: Arrangement;
  /** An element not on screen yet that enters the centre of the shape. */
  hub?: string;
  /** Other elements on screen that leave. */
  drop?: string[];
  line: string;
  title?: string;
  seconds?: number;
  ease?: TransitionEase;
}

const VISIBLE = 0.01;
/** Labels and frames fade first; the kept parts gather after them; the hub lands last. */
const FADE_WINDOW: TimingWindow = { start: 0, end: 0.4 };
const GATHER_WINDOW: TimingWindow = { start: 0.15, end: 0.85 };
const HUB_WINDOW: TimingWindow = { start: 0.55, end: 1 };
/** The kept parts shrink in these steps, down to this share, until the shape and its hub fit the free space. */
const SHRINK_STEP = 0.92;
const MIN_SCALE = 0.45;

export function regroup(draft: StoryDraft, step: RegroupStep): StoryDraft {
  const still = requireStill(draft, 'regroup');
  assertDistinct(step.group, 'regroup');
  const world = resolveWorldStates(draft.elements, fullStates(draft));
  const kept = step.group.map((id) => keptPart(draft, world, id, step.keep ?? 'icon'));
  const hub = step.hub ? requireElement(draft, step.hub) : undefined;
  if (hub && isVisible(still, hub.id)) throw new Error(`"regroup": hub "${hub.id}" is already on screen`);
  const drop = step.drop ?? [];
  for (const id of drop) {
    if (!isVisible(still, id)) throw new Error(`"regroup": "${id}" in "drop" is not on screen`);
  }
  const leaving = [...step.group, ...drop];
  const { stage } = freeStage(draft, still, [...leaving, ...descendants(draft, leaving)]);
  const hubSize: Size | undefined = hub ? entrySize(hub, still.camera, draft.frame, undefined, draft.elements) : undefined;
  const middle = center(stage);
  const hubBox: Box | undefined = hubSize
    ? { x: middle.x - hubSize.width / 2, y: middle.y - hubSize.height / 2, ...hubSize }
    : undefined;
  const sizes: Record<string, Size> = {};
  for (const id of kept) sizes[id] = entrySize(requireElement(draft, id), still.camera, draft.frame, undefined, draft.elements);
  const placed = fitShape(kept, step.arrange ?? 'cycle', stage, sizes, hubBox);
  const landed: Record<string, ElementState> = {};
  for (const id of kept) landed[id] = { ...(placed[id] as ElementState), detached: true };
  const faded = fadedParts(draft, fullStates(draft), step.group, new Set(kept));
  const context = { camera: still.camera, boxOf: (id: string) => world[id] };
  const dropped = exitStates(drop, still.states, resolveExit(step, { to: 'place', style: 'fade' }), context);
  const hubState: Record<string, ElementState> = hub && hubBox ? { [hub.id]: { ...hubBox, opacity: 1 } } : {};
  const states = { ...still.states, ...faded, ...dropped, ...landed, ...hubState };
  const timing: Record<string, TimingWindow> = {};
  for (const id of [...Object.keys(faded), ...drop]) timing[id] = FADE_WINDOW;
  for (const id of kept) timing[id] = GATHER_WINDOW;
  if (hub) timing[hub.id] = HUB_WINDOW;
  return commitStill(draft, {
    title: stillTitle(draft, hub ? [hub.id] : step.group, draft.title, step.title),
    line: step.line,
    states,
    camera: still.camera,
    timing,
    park: hub ? entryBoxes([hub.id], states, resolveEnter(step, { from: 'place', style: 'pop' }), context) : {},
    move: { seconds: step.seconds ?? 1.8, ease: step.ease ?? 'settle', path: 'straight' },
  });
}

/** The shape around the hub, its members shrunk until it fits `stage` (the hub keeps its size). */
function fitShape(ids: readonly string[], shape: Arrangement, stage: Box, sizes: Record<string, Size>, hub: Box | undefined): Record<string, ElementState> {
  let scale = 1;
  for (;;) {
    const scaled: Record<string, Size> = {};
    for (const id of ids) {
      const size = sizes[id] as Size;
      scaled[id] = { width: size.width * scale, height: size.height * scale };
    }
    const placed = arrangeBoxes(ids, shape, { stage, sizes: scaled, ...(hub ? { hub } : {}) });
    const used = bounds([...Object.values(placed), ...(hub ? [hub] : [])]);
    if (!used || contains(stage, used) || scale * SHRINK_STEP < MIN_SCALE) return placed;
    scale *= SHRINK_STEP;
  }
}

function keptPart(draft: StoryDraft, world: Record<string, ElementState>, id: string, part: string): string {
  const composite = requireElement(draft, id);
  const box = world[id];
  if (!box || box.opacity <= VISIBLE) throw new Error(`"regroup": "${id}" is not on screen`);
  const kept = partId(draft.elements, composite, part);
  if (!kept) throw new Error(`"regroup": "${id}" has no ${part} part`);
  const shown = world[kept];
  if (!shown || shown.opacity <= VISIBLE) throw new Error(`"regroup": the ${part} of "${id}" is not showing`);
  return kept;
}

/** Every element nested (at any depth) in `ids`. */
function descendants(draft: StoryDraft, ids: readonly string[]): string[] {
  const parents = new Set(ids);
  const found: string[] = [];
  let grew = true;
  while (grew) {
    grew = false;
    for (const element of draft.elements) {
      if (element.parentId && parents.has(element.parentId) && !parents.has(element.id)) {
        parents.add(element.id);
        found.push(element.id);
        grew = true;
      }
    }
  }
  return found;
}

/** Each card, and each of its parts except the kept one, fades where it stands. */
function fadedParts(
  draft: StoryDraft,
  states: Record<string, ElementState>,
  group: readonly string[],
  kept: ReadonlySet<string>,
): Record<string, ElementState> {
  const faded: Record<string, ElementState> = {};
  for (const id of [...group, ...descendants(draft, group)]) {
    const box = states[id];
    if (kept.has(id) || !box || box.opacity <= VISIBLE) continue;
    if (isStrokeContent(requireElement(draft, id).content)) continue;
    faded[id] = { ...box, opacity: 0 };
  }
  return faded;
}
