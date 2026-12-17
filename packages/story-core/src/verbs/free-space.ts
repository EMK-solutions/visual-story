import { isStrokeContent } from '../kinds';
import type { ElementState } from '../types';
import { seenBoxes } from '../maps/tilt';
import { resolveWorldStates } from '../nesting';
import { bounds, type Box } from './arrange';
import { currentCamera, fullStates, isVisible, requireElement, type Still, type StoryDraft } from './builder';
import { stageIn } from './common';
import { boxWithLabels, isInCorner } from './map-corner';

/**
 * Where a group goes when the author names no `area`: the largest free band of
 * the view beside what is already on screen, so a new group never lands on a heading.
 */

export type Side = 'below' | 'above' | 'right' | 'left';

export interface FreeStage {
  stage: Box;
  /** The band's edge next to the existing content. A group too big for the band starts there. */
  side: Side | null;
}

/** Bands are compared by area; below and right win near-ties, so reading order stays natural. */
const PREFERENCE: readonly Side[] = ['below', 'right', 'above', 'left'];
/** Beside a region in a corner: a band as wide as the view, above or below, so a row keeps its size in each of the four corners. */
const CORNER_PREFERENCE: readonly Side[] = ['below', 'above', 'right', 'left'];
const TIE = 0.75;
/** Space kept between existing content and the band, as a share of the view height. */
export const BAND_GAP = 0.05;

export function freeStage(draft: StoryDraft, still: Still, exclude: readonly string[]): FreeStage {
  const full = stageIn(still.camera);
  const occupied = bounds(othersInView(draft, still, exclude));
  if (!occupied) return { stage: full, side: null };
  return largestBand(full, occupied, still.camera.height * BAND_GAP, hasCornerMapRegion(draft, exclude)) ?? { stage: full, side: null };
}

/** Whether a region stands in a corner, other than those in `exclude`. */
export function hasCornerMapRegion(draft: StoryDraft, exclude: readonly string[] = []): boolean {
  const states = fullStates(draft);
  return draft.elements.some(({ id, content }) => content.kind === 'map-region' && !exclude.includes(id) && isVisible(draft.current, id) && isInCorner(draft.elements, states, id));
}

/** The largest band of `stage` beside `taken`, `gap` away from it, and its side. Null when nothing is left. */
export function largestBand(stage: Box, taken: Box, gap: number, isCorner = false): { stage: Box; side: Side } | null {
  const bands = bandsAround(stage, taken, gap);
  const largest = Math.max(...PREFERENCE.map((side) => area(bands[side])));
  if (largest <= 0) return null;
  const side = (isCorner ? CORNER_PREFERENCE : PREFERENCE).find((item) => area(bands[item]) >= largest * TIE) ?? 'below';
  return { stage: bands[side], side };
}

/** Move a group that overflows its band so it starts at the band's edge next to the content. */
export function anchorToSide(placed: Record<string, ElementState>, free: FreeStage): Record<string, ElementState> {
  const block = bounds(Object.values(placed));
  if (!block || !free.side) return placed;
  const { stage } = free;
  let dx = 0;
  let dy = 0;
  if (free.side === 'below' && block.y < stage.y) dy = stage.y - block.y;
  if (free.side === 'above' && block.y + block.height > stage.y + stage.height) dy = stage.y + stage.height - (block.y + block.height);
  if (free.side === 'right' && block.x < stage.x) dx = stage.x - block.x;
  if (free.side === 'left' && block.x + block.width > stage.x + stage.width) dx = stage.x + stage.width - (block.x + block.width);
  if (dx === 0 && dy === 0) return placed;
  const moved: Record<string, ElementState> = {};
  for (const [id, box] of Object.entries(placed)) moved[id] = { ...box, x: box.x + dx, y: box.y + dy };
  return moved;
}

function othersInView(draft: StoryDraft, still: Still, exclude: readonly string[]): Box[] {
  const skip = new Set(exclude);
  const boxes: Box[] = [];
  const now = fullStates(draft);
  for (const [id, state] of Object.entries(still.states)) {
    const box = requireElement(draft, id).content.kind === 'map-region' ? { ...state, ...boxWithLabels(draft.elements, now, id) } : state;
    if (skip.has(id) || box.opacity <= 0.01 || box.width <= 0) continue;
    if (isStrokeContent(requireElement(draft, id).content)) continue;
    if (overlaps(box, still.camera)) boxes.push(box);
  }
  return boxes;
}

function bandsAround(stage: Box, taken: Box, gap: number): Record<Side, Box> {
  const right = stage.x + stage.width;
  const bottom = stage.y + stage.height;
  return {
    below: { x: stage.x, y: taken.y + taken.height + gap, width: stage.width, height: bottom - (taken.y + taken.height + gap) },
    above: { x: stage.x, y: stage.y, width: stage.width, height: taken.y - gap - stage.y },
    right: { x: taken.x + taken.width + gap, y: stage.y, width: right - (taken.x + taken.width + gap), height: stage.height },
    left: { x: stage.x, y: stage.y, width: taken.x - gap - stage.x, height: stage.height },
  };
}

function area(box: Box): number {
  return box.width > 0 && box.height > 0 ? box.width * box.height : 0;
}

export function overlaps(box: Box, camera: Box): boolean {
  return box.x < camera.x + camera.width && box.x + box.width > camera.x && box.y < camera.y + camera.height && box.y + box.height > camera.y;
}

/** Where an element stands for the viewer now: on a tilted map not where its box lies on the flat one. */
function seenNow(draft: StoryDraft, id: string): Box | undefined {
  const world = resolveWorldStates(draft.elements, fullStates(draft));
  const seen = seenBoxes(draft.elements, world, currentCamera(draft), draft.frame);
  return seen === world ? draft.current?.states[id] : (seen[id] ?? draft.current?.states[id]);
}

/** On screen: it shows, and it reaches into the view. An element the camera has left behind is not. */
export function isOnScreen(draft: StoryDraft, id: string): boolean {
  if (!isVisible(draft.current, id)) return false;
  const box = seenNow(draft, id);
  return box !== undefined && overlaps(box, currentCamera(draft));
}
