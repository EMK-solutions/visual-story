import { DESIGN_LIMITS } from '../free/design-faults';
import type { Measuring } from '../measure';
import { resolveWorldStates } from '../nesting';
import { labelFits } from '../text-lines';
import { readableHeight } from '../text-styles';
import type { Element, ElementState } from '../types';
import { ROLE_FACTS } from './roles';
import type { AreaRole } from './types';

/**
 * What a title, caption or statement does when its words do not fit its box (TM P6.4, the product owner's answer A): its
 * type follows its box height, so it shrinks by a lower box about its middle, written into the snapshot states. A text
 * alone in a leaf shrinks down to its role's least readable height (`minTextHeight`, used by `loneTextBox`); a label in a
 * panel in steps of 5% down to 70% of its box, never below 56 as seen in its key frame (`shrunkLabels`; an interim snapshot
 * takes its key's seen scale, `free/helpers.ts` `floorScales`, TM P6.fix2). Past that it is cut with "…" and
 * the checks say so. A body is never shrunk. Product doc: `docs/product-modules/story/text-and-fonts.md` (Overflow).
 */

/** The least share of its own height a label in a panel shrinks to: `smallTextHeight / textHeight` (56 / 80); a test keeps them equal. */
export const SHRINK_FLOOR = 0.7;
/** The step of the shrink: shares 0.95, 0.90, … 0.70. */
export const SHRINK_STEP = 0.05;

/** Percent steps from 1 down to `SHRINK_FLOOR`, computed in whole percents so the shares are exact decimals. */
const PERCENT = 100;
const STEPS = Math.round((1 - SHRINK_FLOOR) / SHRINK_STEP);
const SHARES: readonly number[] = Array.from({ length: STEPS }, (_, index) => (PERCENT - SHRINK_STEP * PERCENT * (index + 1)) / PERCENT);

/** The least height of a text alone in a leaf of `role`, as seen: the small text height where the role allows small text (a footer), else the text height. */
export function minTextHeight(role: AreaRole): number {
  return ROLE_FACTS[role].smallText ? DESIGN_LIMITS.smallTextHeight : DESIGN_LIMITS.textHeight;
}

/**
 * The least share of its height a label in a panel shrinks to: 70% (`SHRINK_FLOOR`), but never below the panel label's
 * readable height as seen (`DESIGN_LIMITS.panelTextHeight`, 56): a box `height` high seen at `seenScale` keeps at least
 * 56 / (height × seenScale) of it. 1 when the box is seen at 56 or lower already: it does not shrink (product owner,
 * "never below readable", TM P6.fix).
 */
export function leastShare(height: number, seenScale: number): number {
  const seen = height * seenScale;
  if (seen <= DESIGN_LIMITS.panelTextHeight) return 1;
  return Math.max(SHRINK_FLOOR, DESIGN_LIMITS.panelTextHeight / seen);
}

/**
 * The share of its height a label keeps so its words fit `box` (world units): 1 when they fit (or it is no label), else
 * the first of 0.95, 0.90, … at which they fit (`labelFits`, the cut check's own measure), down to `leastShare` (70%, or
 * 56 as seen through `seenScale`, the key frame camera's scale; omitted: 1), else that least share: then it is cut, and faulted.
 * The floor is judged on the letters (`readableHeight`): a two-line label with a `lineHeight` has smaller letters in the same box.
 * A label: a text that is not a body.
 */
export function labelShare(element: Element, box: { width: number; height: number }, measuring: Measuring, seenScale = 1): number {
  if (labelFits(measuring, element, box)) return 1;
  const least = leastShare(readableHeight(element.content, box.height), seenScale);
  const steps = SHARES.filter((share) => share > least);
  return steps.find((share) => labelFits(measuring, element, { width: box.width, height: box.height * share })) ?? least;
}

const isLabel = (element: Element): boolean => element.content.kind === 'text' && element.content.style !== 'body';

/**
 * The panel children `ids` of `states` (fractions of their panel) whose words do not fit at their world box, lowered about
 * their middle by `labelShare`; the width is kept. A share of the world box applies to the fraction alike. `seenScale`:
 * the scale the camera of their key snapshot shows them at (1920 / its width; omitted: 1), for the readable floor.
 */
export function shrunkLabels(states: Record<string, ElementState>, elements: readonly Element[], ids: ReadonlySet<string>, measuring: Measuring, seenScale = 1): Record<string, ElementState> {
  const world = resolveWorldStates(elements, states);
  const next = { ...states };
  for (const element of elements) {
    const own = next[element.id];
    const seen = world[element.id];
    if (!ids.has(element.id) || !isLabel(element) || own === undefined || seen === undefined || seen.width <= 0 || seen.height <= 0) continue;
    const share = labelShare(element, seen, measuring, seenScale);
    if (share < 1) next[element.id] = { ...own, y: own.y + (own.height * (1 - share)) / 2, height: own.height * share };
  }
  return next;
}
