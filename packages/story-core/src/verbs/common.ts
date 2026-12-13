import { isCardContent } from '../kinds';
import type { Camera, Element, ElementState, Frame, TimingWindow } from '../types';
import { MAX_ZOOM_PER_MOVE, bounds, center, contains, frameWindow, inset, resizeWindow, zoomBetween, type Box, type Size } from './arrange';
import { requireElement, type StoryDraft } from './builder';
import { elementTitle, naturalSize } from './children';

/** Part of the window a group is laid out in. `full` is the whole window. */
export type Area = 'full' | 'top' | 'bottom' | 'left' | 'right';

/** Legacy entrance names: `rise` comes up from below; `fade` appears in place. Same as `enter.style`. */
export type Entrance = 'fade' | 'rise';

/**
 * Where an element comes from or goes to.
 * - `place`: its own box (the default).
 * - `left` / `right` / `top` / `bottom`: past that edge of the view.
 * - `center`: the middle of the view, small.
 * - any other value: the id of an element on screen; it emerges from or collapses into that element.
 */
export type Origin = 'place' | 'left' | 'right' | 'top' | 'bottom' | 'center' | (string & {});

/** `rise` comes up from below; `pop` grows from smaller; `slide` moves in from its origin. */
export type EnterStyle = 'fade' | 'rise' | 'pop' | 'slide';
/** `shrink` gets smaller; `slide` moves out to its target; `scatter` is pushed away from the focus. */
export type ExitStyle = 'fade' | 'shrink' | 'slide' | 'scatter';

export interface Enter {
  from?: Origin;
  style?: EnterStyle;
}

export interface Exit {
  to?: Origin;
  style?: ExitStyle;
}

/** What entrance and exit boxes are measured against. */
export interface MotionContext {
  /** The view of the still being entered. */
  camera: Camera;
  /** Box of an element used as an origin or target. */
  boxOf: (id: string) => ElementState | undefined;
  /** Point that `scatter` pushes away from. Omitted: the view's centre. */
  focus?: { x: number; y: number };
}

const SIDES: ReadonlySet<string> = new Set(['left', 'right', 'top', 'bottom']);
const POINT_ORIGINS: ReadonlySet<string> = new Set(['place', 'center', ...SIDES]);
/** Size of an element that emerges from a point, as a share of its own box. */
const SEED_SCALE = 0.3;
/** Size a `pop` starts from and a `shrink` ends at. */
const POP_SCALE = 0.6;
/** Distance past the view's edge for side origins, as a share of the view. */
const OFFSTAGE_GAP = 0.04;
/** How far `scatter` pushes an element, as a share of the view's width. */
const SCATTER_DISTANCE = 0.35;
/** Margin kept inside a window, as a share of its size. */
const STAGE_MARGIN = 0.1;
/** Room around the content when the camera has to widen. */
const FIT_PADDING = 0.12;
/** How far below its box an element starts when it rises in, as a share of its height. */
const RISE_OFFSET = 0.6;

/** A card is never shrunk below its base size; see `KindSpec.isCard`. */
export function isCard(element: Element): boolean {
  return isCardContent(element.content);
}

/** True when every member may be shrunk to fit its stage. */
export function canShrink(draft: StoryDraft, ids: readonly string[]): boolean {
  return ids.every((id) => !isCard(requireElement(draft, id)));
}

/**
 * Size an element gets when a verb first places it: its natural size (the kind's
 * base size, or what a composite's children need, given `elements`), scaled with
 * the window so it reads the same at any zoom. A card is never smaller than its
 * natural size. `override` wins.
 */
export function entrySize(element: Element, camera: Camera, frame: Frame, override?: Size, elements: readonly Element[] = [element]): Size {
  if (override) return override;
  const base = naturalSize(element, elements);
  const zoom = camera.width / frame.designWidth;
  const scale = isCard(element) ? Math.max(zoom, 1) : zoom;
  return { width: base.width * scale, height: base.height * scale };
}

/** Sizes for a group: an element on screen keeps its size; one entering gets `entrySize`. */
export function groupSizes(
  draft: StoryDraft,
  ids: readonly string[],
  camera: Camera,
  override?: Size,
): Record<string, Size> {
  const sizes: Record<string, Size> = {};
  for (const id of ids) {
    const state = draft.current?.states[id];
    sizes[id] =
      state && state.opacity > 0.01
        ? { width: state.width, height: state.height }
        : entrySize(requireElement(draft, id), camera, draft.frame, override, draft.elements);
  }
  return sizes;
}

/** The box a group is laid out in: `area` of the window, inside its margin. */
export function stageIn(window: Camera, area: Area = 'full'): Box {
  const box = inset(window, STAGE_MARGIN);
  const halfWidth = box.width / 2;
  const halfHeight = box.height / 2;
  switch (area) {
    case 'top':
      return { ...box, height: halfHeight };
    case 'bottom':
      return { ...box, y: box.y + halfHeight, height: halfHeight };
    case 'left':
      return { ...box, width: halfWidth };
    case 'right':
      return { ...box, x: box.x + halfWidth, width: halfWidth };
    case 'full':
      return box;
  }
}

/**
 * Keep the window when `needed` already shows in it. Otherwise frame `needed`,
 * never closer than the full frame, so elements keep their reading size.
 * A move that would zoom more than 4× is refused.
 */
export function fitCamera(current: Camera, needed: readonly Box[], frame: Frame, verb: string): Camera {
  const content = bounds(needed);
  if (!content || contains(inset(current, 0.02), content)) return current;
  const framed = frameWindow(inset(content, -FIT_PADDING), frame);
  const window = framed.width < frame.designWidth ? resizeWindow(framed, frame.designWidth) : framed;
  return assertZoom(current, window, verb);
}

export function assertZoom(from: Camera, to: Camera, verb: string): Camera {
  const zoom = zoomBetween(from, to);
  if (zoom > MAX_ZOOM_PER_MOVE + 1e-6) {
    throw new Error(
      `"${verb}" would zoom ${zoom.toFixed(1)}× in one move; the limit is ${MAX_ZOOM_PER_MOVE}×. Split it into two steps.`,
    );
  }
  return to;
}

/** True when an origin names an element rather than a place in the view. */
export function isElementOrigin(origin: Origin | undefined): origin is string {
  return origin != null && !POINT_ORIGINS.has(origin);
}

/** Entrance fields a step may carry. `entrance` is the legacy name of `enterStyle`. */
/**
 * Which steps of a one-by-one reveal are key snapshots.
 * - `last` (default): only the end state is key; the steps leading to it are interim snapshots,
 *   reviewed under that key snapshot and skipped by step mode.
 * - `each`: every step is a key snapshot (a stop in step mode).
 */
export type RevealKeys = 'last' | 'each';

/** The snapshot kind of reveal step `index` of `count`. */
export function revealKind(keys: RevealKeys | undefined, index: number, count: number): 'key' | 'interim' {
  return keys === 'each' || index === count - 1 ? 'key' : 'interim';
}

export interface EnterFields {
  enterFrom?: Origin;
  enterStyle?: EnterStyle;
  entrance?: Entrance;
}

/** Exit fields a step may carry. */
export interface ExitFields {
  exitTo?: Origin;
  exitStyle?: ExitStyle;
}

/** The step's entrance over a verb's default. Naming only a style keeps the default origin. */
export function resolveEnter(step: EnterFields, fallback: Enter): Enter {
  const style = step.enterStyle ?? step.entrance;
  if (step.enterFrom == null && style == null) return fallback;
  if (step.enterFrom != null) return { from: step.enterFrom, ...(style ? { style } : {}) };
  return { ...fallback, ...(style ? { style } : {}) };
}

export function resolveExit(step: ExitFields, fallback: Exit): Exit {
  if (step.exitTo == null && step.exitStyle == null) return fallback;
  if (step.exitTo != null) return { to: step.exitTo, ...(step.exitStyle ? { style: step.exitStyle } : {}) };
  return { ...fallback, ...(step.exitStyle ? { style: step.exitStyle } : {}) };
}

/** An element origin or target must be on screen in `states`. */
export function assertOrigin(states: Record<string, ElementState>, origin: Origin | undefined, verb: string): void {
  if (!isElementOrigin(origin)) return;
  const box = states[origin];
  if (!box || box.opacity <= 0.01) throw new Error(`"${verb}": origin "${origin}" is not on screen`);
}

/** Box on the previous still that an element enters from, given its resting box. */
export function entryBox(box: ElementState, enter: Enter, context: MotionContext): ElementState {
  const from = enter.from ?? 'place';
  const style = enter.style ?? (SIDES.has(from) ? 'slide' : 'rise');
  if (SIDES.has(from)) return { ...offstage(box, from, context.camera), opacity: style === 'fade' ? 0 : 1 };
  if (from === 'center') return { ...scaled(box, SEED_SCALE, center(context.camera)), opacity: 0 };
  if (isElementOrigin(from)) {
    const origin = context.boxOf(from);
    return origin ? { ...scaled(box, SEED_SCALE, center(origin)), opacity: 0 } : { ...box, opacity: 0 };
  }
  switch (style) {
    case 'pop':
      return { ...scaled(box, POP_SCALE, center(box)), opacity: 0 };
    case 'rise':
    case 'slide':
      return { ...box, y: box.y + box.height * RISE_OFFSET, opacity: 0 };
    case 'fade':
      return { ...box, opacity: 0 };
  }
}

/** Box on the next still that a leaving element ends on, given its box now. */
export function exitBox(box: ElementState, exit: Exit, context: MotionContext): ElementState {
  const to = exit.to ?? 'place';
  const style = exit.style ?? (SIDES.has(to) ? 'slide' : 'fade');
  if (SIDES.has(to)) return { ...offstage(box, to, context.camera), opacity: style === 'fade' ? 0 : 1 };
  if (to === 'center') return { ...scaled(box, SEED_SCALE, center(context.camera)), opacity: 0 };
  if (isElementOrigin(to)) {
    const target = context.boxOf(to);
    return target ? { ...scaled(box, SEED_SCALE, center(target)), opacity: 0 } : { ...box, opacity: 0 };
  }
  switch (style) {
    case 'shrink':
      return { ...scaled(box, POP_SCALE, center(box)), opacity: 0 };
    case 'slide':
      return { ...box, y: box.y + box.height * RISE_OFFSET, opacity: 0 };
    case 'scatter':
      return { ...scattered(box, context), opacity: 0 };
    case 'fade':
      return { ...box, opacity: 0 };
  }
}

/** Entry boxes on the previous still for elements that enter now. */
export function entryBoxes(
  ids: readonly string[],
  states: Record<string, ElementState>,
  enter: Enter,
  context: MotionContext,
): Record<string, ElementState> {
  const park: Record<string, ElementState> = {};
  for (const id of ids) {
    const box = states[id];
    if (box) park[id] = entryBox(box, enter, context);
  }
  return park;
}

/** Boxes on the next still for elements that leave now. */
export function exitStates(
  ids: readonly string[],
  states: Record<string, ElementState>,
  exit: Exit,
  context: MotionContext,
): Record<string, ElementState> {
  const gone: Record<string, ElementState> = {};
  for (const id of ids) {
    const box = states[id];
    if (box) gone[id] = exitBox(box, exit, context);
  }
  return gone;
}

/**
 * Overlapping windows for elements that move one after another inside a single
 * move, spread over `from`..`to`. `overlap` is how much of one window the next
 * one shares (0: strictly one after another; 1: all at once).
 */
export function staggerWindows(
  ids: readonly string[],
  options: { from?: number; to?: number; overlap?: number } = {},
): Record<string, TimingWindow> {
  const from = options.from ?? 0;
  const to = options.to ?? 1;
  const overlap = Math.min(Math.max(options.overlap ?? 0.5, 0), 1);
  const count = ids.length;
  if (count === 0) return {};
  const length = (to - from) / (1 + (count - 1) * (1 - overlap));
  const windows: Record<string, TimingWindow> = {};
  ids.forEach((id, index) => {
    const start = from + index * length * (1 - overlap);
    windows[id] = { start, end: Math.min(to, start + length) };
  });
  return windows;
}

function scaled(box: ElementState, factor: number, around: { x: number; y: number }): ElementState {
  const width = box.width * factor;
  const height = box.height * factor;
  return { ...box, x: around.x - width / 2, y: around.y - height / 2, width, height };
}

function offstage(box: ElementState, side: string, camera: Camera): ElementState {
  const gapX = camera.width * OFFSTAGE_GAP;
  const gapY = camera.height * OFFSTAGE_GAP;
  switch (side) {
    case 'left':
      return { ...box, x: camera.x - box.width - gapX };
    case 'right':
      return { ...box, x: camera.x + camera.width + gapX };
    case 'top':
      return { ...box, y: camera.y - box.height - gapY };
    default:
      return { ...box, y: camera.y + camera.height + gapY };
  }
}

function scattered(box: ElementState, context: MotionContext): ElementState {
  const focus = context.focus ?? center(context.camera);
  const middle = center(box);
  const dx = middle.x - focus.x;
  const dy = middle.y - focus.y;
  const length = Math.hypot(dx, dy);
  const push = context.camera.width * SCATTER_DISTANCE;
  const ux = length === 0 ? 0 : dx / length;
  const uy = length === 0 ? 1 : dy / length;
  return { ...box, x: box.x + ux * push, y: box.y + uy * push };
}

/** A still's title: the author's, or the first named element's own title. */
export function stillTitle(draft: StoryDraft, ids: readonly string[], fallback: string, title?: string): string {
  if (title) return title;
  for (const id of ids) {
    const name = elementTitle(draft.elements, requireElement(draft, id));
    if (name && !name.includes(':')) return name;
  }
  return fallback;
}

export function assertDistinct(ids: readonly string[], verb: string): void {
  if (ids.length === 0) throw new Error(`"${verb}" needs at least one element`);
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) throw new Error(`"${verb}" names "${id}" twice`);
    seen.add(id);
  }
}

/** In a zoom that clears the picture the others are gone before the camera gets far: a curve that starts slowly. */
export const FADE_WHILE_LEAVING: TimingWindow = { start: 0, end: 0.4 };
/** When the camera goes back: what only the picture it leaves has is gone before it is far. */
export const LEAVING: TimingWindow = { start: 0, end: 0.45 };
