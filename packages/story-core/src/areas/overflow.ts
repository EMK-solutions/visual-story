import { DESIGN_LIMITS } from '../free/design-faults';
import type { Measuring } from '../measure';
import { resolveWorldStates } from '../nesting';
import { labelFits } from '../text-lines';
import { readableHeight } from '../text-styles';
import { TEXT_FITS, type Element, type ElementState, type TextFit } from '../types';
import { ROLE_FACTS } from './roles';
import type { Box } from '../verbs/arrange';
import type { AreaRole } from './types';

/**
 * What a title, caption or statement does when its words do not fit its box (TM P6.4, the product owner's answer A): its
 * type follows its box height, so it shrinks by a lower box about its middle, written into the snapshot states. A text
 * alone in a leaf shrinks down to its role's least readable height (`minTextHeight`, used by `loneTextBox`); a label in a
 * panel in steps of 5% down to 70% of its box, never below 56 as seen in its key frame (`shrunkLabels`; an interim snapshot
 * takes its key's seen scale, `free/helpers.ts` `floorScales`, TM P6.fix2). The labels of the copies of one template part
 * share one size in a picture, the smallest among them (`fit: "same"`, the default for copies, TT P3; one size as seen, not one share, since the TT round); a `none` label is never lowered.
 * Past that it is cut with "…" and the checks say so. A body is never shrunk. Product doc: `docs/product-modules/story/text-and-fonts.md` (Overflow).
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

/** The least share a label of a box `height` high keeps only to stay readable (56 as seen, no 70% floor); 1 when it is seen at 56 or lower. */
function readableShare(element: Element, height: number, seenScale: number): number {
  const seen = readableHeight(element.content, height) * seenScale;
  return seen <= DESIGN_LIMITS.panelTextHeight ? 1 : DESIGN_LIMITS.panelTextHeight / seen;
}

/** The least share of a label `height` high seen at `seenScale`, judged on its letters (`readableHeight`). */
function labelLeast(element: Element, height: number, seenScale: number): number {
  return leastShare(readableHeight(element.content, height), seenScale);
}

/**
 * The share of its height a label keeps so its words fit `box` (world units): 1 when they fit (or it is no label), else
 * the first of 0.95, 0.90, … at which they fit (`labelFits`, the cut check's own measure), down to `leastShare` (70%, or
 * 56 as seen through `seenScale`, the key frame camera's scale; omitted: 1), else that least share: then it is cut, and faulted.
 * The floor is judged on the letters (`readableHeight`): a two-line label with a `lineHeight` has smaller letters in the same box.
 * A label: a text that is not a body.
 */
export function labelShare(element: Element, box: { width: number; height: number }, measuring: Measuring, seenScale = 1): number {
  return fittingShare(element, box, measuring, labelLeast(element, box.height, seenScale));
}

/** 1 when the words fit `box`, else the first step down at which they fit, at least `least`. */
function fittingShare(element: Element, box: { width: number; height: number }, measuring: Measuring, least: number): number {
  if (labelFits(measuring, element, box)) return 1;
  const steps = SHARES.filter((share) => share > least);
  return steps.find((share) => labelFits(measuring, element, { width: box.width, height: box.height * share })) ?? least;
}

/**
 * The box of a one-line text the model placed itself (`free`): its own when the words fit, else lower about its middle, in the
 * steps of a label, down to 70% and never below the least readable height of `role` (`minTextHeight` × `unit`). `fit: "none"`,
 * two lines, a body and any other element keep their box.
 */
export function freeTextBox(element: Element, box: Box, role: AreaRole, unit: number, measuring: Measuring): Box {
  const { content } = element;
  if (content.kind !== 'text' || content.lines === 2 || !isLabel(element) || labelFit(element) === 'none' || box.width <= 0 || box.height <= 0) return box;
  const least = Math.min(1, Math.max(SHRINK_FLOOR, (minTextHeight(role) * unit) / box.height));
  const share = fittingShare(element, box, measuring, least);
  return share === 1 ? box : { ...box, y: box.y + (box.height * (1 - share)) / 2, height: box.height * share };
}

const isLabel = (element: Element): boolean => element.content.kind === 'text' && element.content.style !== 'body';

/** Whether `value` is one of `TEXT_FITS`. */
export function isTextFit(value: unknown): value is TextFit {
  return TEXT_FITS.some((fit) => fit === value);
}

/** The fit of a label: its content's `fit` when it is a `TextFit`; else `same` for an element with a `template`, else `shrink`. Total: an unknown value gives the default. */
export function labelFit(element: Element): TextFit {
  const written = element.content.kind === 'text' ? element.content.fit : undefined;
  if (isTextFit(written)) return written;
  return element.template === undefined ? 'shrink' : 'same';
}

/** The key the `same` labels of one template part share: template id and part (`JSON.stringify([id, part ?? null])`); undefined without a link. */
export function fitGroup(element: Element): string | undefined {
  const link: unknown = element.template;
  if (typeof link !== 'object' || link === null || !('id' in link) || typeof link.id !== 'string') return undefined;
  const part = 'part' in link && typeof link.part === 'string' ? link.part : null;
  return JSON.stringify([link.id, part]);
}

interface LabelShare {
  share: number;
  /** The height of its box in the world: the size of its type follows it. */
  height: number;
  /** The least share it keeps to stay readable when it takes the size of a smaller copy. */
  readable: number;
  group?: string;
}

/** Each label of `ids` with a world box: its own share, height and readable floor, and the group of its fit (`same` with a link); a `none` label is left out. */
function ownShares(world: Record<string, ElementState>, states: Record<string, ElementState>, elements: readonly Element[], ids: ReadonlySet<string>, context: { measuring: Measuring; seenScale: number; compact: ReadonlySet<string> }): Map<string, LabelShare> {
  const out = new Map<string, LabelShare>();
  for (const element of elements) {
    const seen = world[element.id];
    if (!ids.has(element.id) || !isLabel(element) || states[element.id] === undefined || seen === undefined || seen.width <= 0 || seen.height <= 0) continue;
    const fit = labelFit(element);
    if (fit === 'none') continue;
    const key = fit === 'same' ? fitGroup(element) : undefined;
    const group = key === undefined ? undefined : `${key}${context.compact.has(element.id) ? ' compact' : ''}`;
    out.set(element.id, { share: labelShare(element, seen, context.measuring, context.seenScale), height: seen.height, readable: readableShare(element, seen.height, context.seenScale), ...(group === undefined ? {} : { group }) });
  }
  return out;
}

/** `states` with the boxes of `full` for every element but the panel children `ids`, whose places are fractions of their panel. */
const atFullPlaces = (states: Record<string, ElementState>, full: Record<string, ElementState>, ids: ReadonlySet<string>): Record<string, ElementState> => ({
  ...states,
  ...Object.fromEntries(Object.entries(full).filter(([id]) => !ids.has(id))),
});

/**
 * The panel children `ids` of `states` (fractions of their panel) whose words do not fit at their world box, lowered about
 * their middle; the width is kept. A share of the world box applies to the fraction alike. `seenScale`: the scale the camera
 * of their key snapshot shows them at (its viewport's width / its own; omitted: 1), for the readable floor. By its `fit` (`labelFit`): a
 * `shrink` label takes its own share (`labelShare`); the `same` labels of one template part (`fitGroup`) take one size, the
 * smallest among them (box height × share in the world, so as seen in this picture): a copy drawn larger is lowered to it,
 * never below 56 as seen (`readableShare`); a `none` label is never lowered. Every label placed counts, seen or not.
 * `compact`: the ids of the children of panels drawn compact in this picture; they form groups of their own.
 * `full`: states whose boxes the panels are measured at instead of their own (an element that waits small in a slot, at its full place).
 */
export function shrunkLabels(states: Record<string, ElementState>, elements: readonly Element[], ids: ReadonlySet<string>, measuring: Measuring, seenScale = 1, compact: ReadonlySet<string> = new Set(), full: Record<string, ElementState> = {}): Record<string, ElementState> {
  const shares = ownShares(resolveWorldStates(elements, atFullPlaces(states, full, ids)), states, elements, ids, { measuring, seenScale, compact });
  const groups = new Map<string, number>();
  for (const { share, height, group } of shares.values()) if (group !== undefined) groups.set(group, Math.min(groups.get(group) ?? Infinity, share * height));
  const next = { ...states };
  for (const [id, { share: own, height, readable, group }] of shares) {
    const size = group === undefined ? undefined : groups.get(group);
    const share = size === undefined || own * height <= size ? own : Math.min(own, Math.max(size / height, readable));
    const state = next[id];
    if (share < 1 && state !== undefined) next[id] = { ...state, y: state.y + (state.height * (1 - share)) / 2, height: state.height * share };
  }
  return next;
}
