import { isStrokeContent } from '../kinds';
import { resolveWorldStates } from '../nesting';
import type { ElementState, TimingWindow, TransitionEase } from '../types';
import { arrangeBoxes, bounds, center, contains, type Arrangement, type Box, type Size } from './arrange';
import { commitStill, fullStates, isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { compositeLayout, partId } from './children';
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
import { fadeFirst, type FadeFirstFields } from './fade-first';
import { freeStage } from './free-space';

/**
 * Regroup many cards at once: each card keeps one part (its icon, by default),
 * the rest of every card fades, and the kept parts gather into a new shape,
 * a ring by default. A `hub` may enter the centre of the ring.
 * Everything else on screen stays (a title on top, say); `drop` sends some away.
 */
export interface RegroupStep extends EnterFields, ExitFields, FadeFirstFields {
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
  /** The kept parts and the hub grow by this factor (the shape still shrinks them to fit). Omitted means 1. */
  scale?: number;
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
/** After a fade-first interim, the kept parts gather from the start; the hub still lands last. */
const GATHER_AFTER_FADE: TimingWindow = { start: 0, end: 0.75 };
const HUB_AFTER_FADE: TimingWindow = { start: 0.45, end: 1 };
/** The kept parts and the hub shrink in these steps, down to this share, until they fit the free space. */
const SHRINK_STEP = 0.92;
/** A hub with an icon part shows that icon this much larger than an icon on the ring. */
const HUB_ICON_RATIO = 1.3;
/** A ring in a stage wider than tall is flattened, up to this much, to use the width. */
const MAX_STRETCH = 1.8;
/** Bare icons need less room around them than cards. */
const RING_GAP = 0.4;
const MIN_SCALE = 0.3;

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
  const scale = step.scale ?? 1;
  const sizeOf = (id: string): Size => grown(entrySize(requireElement(draft, id), still.camera, draft.frame, undefined, draft.elements), scale);
  const sizes: Record<string, Size> = {};
  for (const id of kept) sizes[id] = sizeOf(id);
  const hubSize = hub ? (hubForIcons(draft, hub.id, sizes[kept[0] as string] as Size) ?? sizeOf(hub.id)) : undefined;
  const fitted = fitShape(kept, step.arrange ?? 'cycle', stage, sizes, hubSize ? boxAt(center(stage), hubSize) : undefined);
  const { placed, hub: hubBox } = fitted;
  const landed: Record<string, ElementState> = {};
  for (const id of kept) landed[id] = { ...(placed[id] as ElementState), detached: true };
  const faded = fadedParts(draft, world, step.group, new Set(kept));
  const context = { camera: still.camera, boxOf: (id: string) => world[id] };
  const dropped = exitStates(drop, still.states, resolveExit(step, { to: 'place', style: 'fade' }), context);
  const title = stillTitle(draft, hub ? [hub.id] : step.group, draft.title, step.title);
  const base = step.fadeFirst ? fadeFirst(draft, [...Object.keys(faded), ...drop], title, kept) : draft;
  const hubState: Record<string, ElementState> = hub && hubBox ? { [hub.id]: { ...hubBox, opacity: 1 } } : {};
  const states = { ...requireStill(base, 'regroup').states, ...faded, ...dropped, ...landed, ...hubState };
  return commitStill(base, {
    title,
    line: step.line,
    states,
    camera: still.camera,
    timing: regroupTiming(Object.keys(faded), drop, kept, hub?.id, step.fadeFirst === true),
    park: hub ? entryBoxes([hub.id], states, resolveEnter(step, { from: 'place', style: 'pop' }), context) : {},
    move: { seconds: step.seconds ?? (step.fadeFirst ? 1.4 : 1.8), ease: step.ease ?? 'settle', path: 'straight' },
  });
}

const grown = (size: Size, scale: number): Size => ({ width: size.width * scale, height: size.height * scale });
const boxAt = (middle: { x: number; y: number }, size: Size): Box => ({ x: middle.x - size.width / 2, y: middle.y - size.height / 2, ...size });

/** A hub with an icon part, sized so its icon is HUB_ICON_RATIO times an icon on the ring. Null without an icon part. */
function hubForIcons(draft: StoryDraft, hubId: string, member: Size): Size | null {
  const hub = requireElement(draft, hubId);
  const iconId = partId(draft.elements, hub, 'icon');
  if (!iconId) return null;
  const layout = compositeLayout(hub, draft.elements);
  const icon = layout.boxes[iconId];
  if (!icon || icon.width <= 0) return null;
  return grown(layout.size, (member.width * HUB_ICON_RATIO) / icon.width);
}

/** Fades first, then the gather, then the hub. After a fade-first interim, the fades are done already. */
function regroupTiming(faded: string[], drop: string[], kept: string[], hub: string | undefined, afterFade: boolean): Record<string, TimingWindow> {
  const timing: Record<string, TimingWindow> = {};
  if (!afterFade) for (const id of [...faded, ...drop]) timing[id] = FADE_WINDOW;
  for (const id of kept) timing[id] = afterFade ? GATHER_AFTER_FADE : GATHER_WINDOW;
  if (hub) timing[hub] = afterFade ? HUB_AFTER_FADE : HUB_WINDOW;
  return timing;
}

/** The shape and its hub, shrunk together (around the hub's centre) until they fit `stage`. */
export function fitShape(
  ids: readonly string[],
  shape: Arrangement,
  stage: Box,
  sizes: Record<string, Size>,
  hub: Box | undefined,
): { placed: Record<string, ElementState>; hub: Box | undefined } {
  let scale = 1;
  for (;;) {
    const scaled: Record<string, Size> = {};
    for (const id of ids) scaled[id] = grown(sizes[id] as Size, scale);
    const hubBox = hub ? boxAt(center(hub), grown(hub, scale)) : undefined;
    const stretch = Math.min(MAX_STRETCH, Math.max(1, stage.width / Math.max(stage.height, 1) / 1.2));
    const placed = arrangeBoxes(ids, shape, { stage, sizes: scaled, stretch, ringGap: RING_GAP, ...(hubBox ? { hub: hubBox } : {}) });
    const used = bounds([...Object.values(placed), ...(hubBox ? [hubBox] : [])]);
    if (!used || contains(stage, used) || scale * SHRINK_STEP < MIN_SCALE) return { placed, hub: hubBox };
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
export function descendants(draft: StoryDraft, ids: readonly string[]): string[] {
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

/** Each card, and each of its parts except the kept one, fades where it stands (world boxes, as parts placed by a verb are detached). */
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
