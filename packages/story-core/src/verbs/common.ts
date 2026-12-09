import { contentTitle } from '../preset';
import type { Camera, Element, ElementState, Frame } from '../types';
import { MAX_ZOOM_PER_MOVE, bounds, contains, frameWindow, inset, resizeWindow, zoomBetween, type Box, type Size } from './arrange';
import { requireElement, type StoryDraft } from './builder';

/** Part of the window a group is laid out in. `full` is the whole window. */
export type Area = 'full' | 'top' | 'bottom' | 'left' | 'right';

/** How elements that were not on screen come in. `rise` comes up from below; `fade` appears in place. */
export type Entrance = 'fade' | 'rise';

/** Margin kept inside a window, as a share of its size. */
const STAGE_MARGIN = 0.1;
/** Room around the content when the camera has to widen. */
const FIT_PADDING = 0.12;
/** How far below its box an element starts when it rises in, as a share of its height. */
const RISE_OFFSET = 0.6;

/** Resting size of an element at full-frame zoom, by kind. Text is wide; icons are square. */
const BASE_SIZES: Record<Element['content']['kind'], Size> = {
  icon: { width: 200, height: 200 },
  shape: { width: 200, height: 200 },
  'icon-label': { width: 440, height: 140 },
  detail: { width: 960, height: 460 },
  text: { width: 720, height: 110 },
  copy: { width: 520, height: 300 },
  plate: { width: 480, height: 320 },
  chapter: { width: 560, height: 320 },
  connector: { width: 0, height: 0 },
  path: { width: 0, height: 0 },
  lane: { width: 900, height: 200 },
};

/**
 * Cards lay their HTML out at their box size with fixed type and icon sizes, so a
 * card smaller than its base size clips its text. Icons, shapes and text scale freely.
 */
const CARD_KINDS: ReadonlySet<Element['content']['kind']> = new Set(['icon-label', 'detail', 'copy', 'plate', 'chapter', 'lane']);

export function isCard(element: Element): boolean {
  return CARD_KINDS.has(element.content.kind);
}

/** True when every member may be shrunk to fit its stage. */
export function canShrink(draft: StoryDraft, ids: readonly string[]): boolean {
  return ids.every((id) => !isCard(requireElement(draft, id)));
}

/**
 * Size an element gets when a verb first places it: the kind's base size, scaled
 * with the window so it reads the same at any zoom. A card is never smaller than
 * its base size. `override` wins.
 */
export function entrySize(element: Element, camera: Camera, frame: Frame, override?: Size): Size {
  if (override) return override;
  const base = BASE_SIZES[element.content.kind];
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
        : entrySize(requireElement(draft, id), camera, draft.frame, override);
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

/** Entry boxes on the previous still for elements that enter now. */
export function entryBoxes(
  ids: readonly string[],
  states: Record<string, ElementState>,
  entrance: Entrance,
): Record<string, ElementState> {
  const park: Record<string, ElementState> = {};
  for (const id of ids) {
    const box = states[id];
    if (!box) continue;
    park[id] = entrance === 'rise' ? { ...box, y: box.y + box.height * RISE_OFFSET, opacity: 0 } : { ...box, opacity: 0 };
  }
  return park;
}

/** A still's title: the author's, or the first named element's own title. */
export function stillTitle(draft: StoryDraft, ids: readonly string[], fallback: string, title?: string): string {
  if (title) return title;
  for (const id of ids) {
    const name = contentTitle(requireElement(draft, id).content);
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
