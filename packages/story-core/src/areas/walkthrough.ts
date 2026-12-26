import type { ElementState } from '../types';
import type { AreaTree } from './parse';
import { readingOrder } from './roles';
import type { AreaContents, ArrangedContents } from './types';

/**
 * The `walkthrough` preset (F8): a list moves one item after another into an `aside` (or a `nav`), where it stays
 * as a column packed at the top. The preset writes the target's contents and times the move; what `main` shows
 * beside it is the writer's own contents.
 */

export interface WalkthroughSpec {
  ids: string[];
  to?: string;
}

type Json = Readonly<Record<string, unknown>>;
type States = Readonly<Record<string, ElementState>>;
type TimingWindow = { start: number; end: number };

const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The column a walkthrough writes into its target, design pixels. */
const WALKTHROUGH_GAP = 16;
/** The share of the move the items take; what enters comes after them. */
const ITEMS_END = 0.6;
/** Each item starts when the one before is half way. */
const ITEM_OVERLAP = 0.5;
/** A box that changes less than this (world units) on every side stays. */
const LEAST_CHANGE = 1;
const SEEN_OPACITY = 0.01;

const isIdList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length > 0 && value.every((id) => typeof id === 'string' && id.length > 0) && new Set(value).size === value.length;

/** A picture's `walkthrough`: `{ ids, to? }`, the ids a non-empty list of distinct strings. Undefined reads as none. */
export function readWalkthrough(value: unknown, where: string): { walkthrough: WalkthroughSpec | null; faults: string[] } {
  if (value === undefined) return { walkthrough: null, faults: [] };
  const fault = [`${where}: "walkthrough" is { "ids": [ … ], "to"?: "<area>" }.`];
  if (!isRecord(value) || Object.keys(value).some((key) => key !== 'ids' && key !== 'to') || !isIdList(value.ids)) return { walkthrough: null, faults: fault };
  if (value.to !== undefined && (typeof value.to !== 'string' || value.to.length === 0)) return { walkthrough: null, faults: fault };
  return { walkthrough: { ids: value.ids, ...(typeof value.to === 'string' ? { to: value.to } : {}) }, faults: [] };
}

/** The leaf a walkthrough fills: `to`, else the first aside in reading order, else the first nav. */
function targetOf(tree: AreaTree, walkthrough: WalkthroughSpec, where: string): { leaf?: string; faults: string[] } {
  const leaves = readingOrder(tree.leaves);
  if (walkthrough.to === undefined) {
    const leaf = leaves.find((each) => each.role === 'aside') ?? leaves.find((each) => each.role === 'nav');
    return leaf === undefined ? { faults: [`${where}: walkthrough needs an aside or nav area; add one or name it with "to".`] } : { leaf: leaf.name, faults: [] };
  }
  const { to } = walkthrough;
  const leaf = leaves.find((each) => each.name === to);
  if (leaf === undefined) return { faults: [`${where}: walkthrough "to" names "${to}", which is no area of this picture.`] };
  if (leaf.role !== 'aside' && leaf.role !== 'nav') return { faults: [`${where}: walkthrough goes to an aside or nav area; "${to}" is a ${leaf.role}.`] };
  return { leaf: leaf.name, faults: [] };
}

/** The entry a walkthrough writes into its target. */
export const walkthroughEntry = (ids: readonly string[]): ArrangedContents => ({ arrange: 'column', ids: [...ids], align: 'start', gap: WALKTHROUGH_GAP });

/** F8: the contents with the target leaf written; faults when there is none, or it is written already. */
export function withWalkthrough(
  tree: AreaTree,
  contents: Readonly<Record<string, AreaContents>>,
  walkthrough: WalkthroughSpec,
  where: string,
): { contents: Record<string, AreaContents>; faults: string[] } {
  const target = targetOf(tree, walkthrough, where);
  if (target.leaf === undefined) return { contents: { ...contents }, faults: target.faults };
  if (contents[target.leaf] !== undefined) return { contents: { ...contents }, faults: [`${where}: contents.${target.leaf} is written; walkthrough fills it.`] };
  return { contents: { ...contents, [target.leaf]: walkthroughEntry(walkthrough.ids) }, faults: [] };
}

const seen = (state: ElementState | undefined): boolean => state !== undefined && state.opacity > SEEN_OPACITY;
const round = (value: number): number => Math.round(value * 1000) / 1000;
const boxChanged = (before: ElementState, after: ElementState): boolean =>
  (['x', 'y', 'width', 'height'] as const).some((key) => Math.abs(after[key] - before[key]) > LEAST_CHANGE);

/** The item of `windows` an id belongs to: itself, or its nearest ancestor that has a window. */
function itemOf(id: string, windows: ReadonlyMap<string, TimingWindow>, parentOf: (id: string) => string | undefined): TimingWindow | undefined {
  for (let at: string | undefined = id; at !== undefined; at = parentOf(at)) {
    const window = windows.get(at);
    if (window !== undefined) return window;
  }
  return undefined;
}

/**
 * The timing of the move into a picture with a walkthrough: its items go one after another, in `ids` order, over the
 * first 60% of the move, each starting when the one before is half way, whether it moves (its box changes) or enters
 * (it was not seen before); the parts of an item go with it (`parentOf`). What else enters the picture comes after them.
 */
export function walkthroughTiming(ids: readonly string[], before: States, after: States, parentOf: (id: string) => string | undefined = () => undefined): Record<string, TimingWindow> {
  const going = ids.filter((id) => {
    const from = before[id];
    const to = after[id];
    if (!seen(to) || to === undefined) return false;
    return !seen(from) || from === undefined || boxChanged(from, to);
  });
  const length = going.length === 0 ? 0 : ITEMS_END / (1 + ITEM_OVERLAP * (going.length - 1));
  const items = new Map(going.map((id, index): [string, TimingWindow] => {
    const start = ITEM_OVERLAP * index * length;
    return [id, { start: round(start), end: round(start + length) }];
  }));
  const timing: Record<string, TimingWindow> = {};
  for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const window = itemOf(id, items, parentOf);
    if (window !== undefined) timing[id] = { ...window };
    else if (seen(after[id]) && !seen(before[id])) timing[id] = { start: ITEMS_END, end: 1 };
  }
  return timing;
}
