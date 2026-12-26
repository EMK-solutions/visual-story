import type { Element } from '../types';
import type { Box, Size } from '../verbs/arrange';
import { idsOf } from './contents';
import { readingOrder } from './roles';
import { isDiagramContents, isFreeContents, type AreaContents, type AreaRole } from './types';

/**
 * The `pin` preset (F9): elements go to a footer, an aside or a corner of the view and stay. A pin to a leaf adds
 * the ids to the leaf's contents, and D8 keeps them there; a corner pin lasts along the chain until a picture
 * places the id. Pinned panels take the compact look.
 */

export const PIN_CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const;
export type PinCorner = (typeof PIN_CORNERS)[number];

export interface PinSpec {
  ids: string[];
  to?: string;
}

type Json = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const isIdList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length > 0 && value.every((id) => typeof id === 'string' && id.length > 0) && new Set(value).size === value.length;
const isCorner = (value: string): value is PinCorner => (PIN_CORNERS as readonly string[]).includes(value);

/** Design pixels: how far a corner pin stands from the view's edges, and from the pin beside it. */
const CORNER_EDGE = 32;
const CORNER_GAP = 16;
/** A corner pin may cover this share of its own area of another placed element. */
const CORNER_COVER = 0.02;

/** Faults of pinned ids that are no element, or a part of a panel (a child follows its parent; pin the parent). */
function pinnedIdFaults(ids: readonly string[], elements: readonly Element[], where: string): string[] {
  const byId = new Map(elements.map((element) => [element.id, element]));
  const unknown = ids.filter((id) => !byId.has(id));
  if (unknown.length > 0) return [`${where}: pin names elements that do not exist: ${unknown.join(', ')}.`];
  return ids.flatMap((id) => {
    const parent = byId.get(id)?.parentId;
    return parent == null ? [] : [`${where}: pin the panel "${parent}", not its part "${id}".`];
  });
}

/** A picture's `pin`: `{ ids, to? }`, the ids a non-empty list of distinct ids of top-level elements. Undefined reads as none. */
export function readPin(value: unknown, where: string, elements: readonly Element[]): { pin: PinSpec | null; faults: string[] } {
  if (value === undefined) return { pin: null, faults: [] };
  const fault = [`${where}: "pin" is { "ids": [ … ], "to"?: "<area or corner>" }.`];
  if (!isRecord(value) || Object.keys(value).some((key) => key !== 'ids' && key !== 'to') || !isIdList(value.ids)) return { pin: null, faults: fault };
  if (value.to !== undefined && (typeof value.to !== 'string' || value.to.length === 0)) return { pin: null, faults: fault };
  const idFaults = pinnedIdFaults(value.ids, elements, where);
  if (idFaults.length > 0) return { pin: null, faults: idFaults };
  return { pin: { ids: value.ids, ...(typeof value.to === 'string' ? { to: value.to } : {}) }, faults: [] };
}

/** The leaf, or the corner, of this picture's pin (F9); faults when the target is not a footer, aside or corner. */
export function pinTarget(tree: { leaves: ReadonlyArray<{ name: string; role: AreaRole; parent?: string }> }, pin: PinSpec, where: string): { leaf?: string; corner?: PinCorner; faults: string[] } {
  const leaves = readingOrder(tree.leaves);
  if (pin.to === undefined) {
    const leaf = leaves.find((each) => each.role === 'footer') ?? leaves.find((each) => each.role === 'aside');
    return leaf === undefined ? { corner: 'bottom-right', faults: [] } : { leaf: leaf.name, faults: [] };
  }
  const { to } = pin;
  if (isCorner(to)) return { corner: to, faults: [] };
  const leaf = leaves.find((each) => each.name === to);
  if (leaf !== undefined && (leaf.role === 'footer' || leaf.role === 'aside')) return { leaf: leaf.name, faults: [] };
  return { faults: [`${where}: pin goes to a footer or aside area, or to a corner (${PIN_CORNERS.join(', ')}); "${to}" is neither.`] };
}

/** Pinned ids the picture's own contents place in another leaf than the pin's. */
export function pinnedTwice(contents: Readonly<Record<string, AreaContents>>, ids: readonly string[], leaf: string | undefined, where: string): string[] {
  return Object.entries(contents).flatMap(([name, entry]) =>
    name === leaf ? [] : idsOf(entry).filter((id) => ids.includes(id)).map((id) => `${where}: "${id}" is pinned and placed in "${name}"; do one.`),
  );
}

/** The contents with the pinned ids added to the leaf's entry (an arranged one; a free, diagram or slots entry is a fault). */
export function withLeafPins(
  contents: Readonly<Record<string, AreaContents>>,
  leaf: string,
  ids: readonly string[],
  where: string,
): { contents: Record<string, AreaContents>; faults: string[] } {
  const entry = contents[leaf];
  if (entry === undefined) return { contents: { ...contents, [leaf]: { ids: [...ids] } }, faults: [] };
  if (isFreeContents(entry) || isDiagramContents(entry) || entry.arrange === 'slots') {
    const kind = isFreeContents(entry) ? 'free' : isDiagramContents(entry) ? 'a diagram' : 'slots';
    return { contents: { ...contents }, faults: [`${where}: pin adds to contents.${leaf}, which is ${kind}; pin to an area that lists "ids".`] };
  }
  const added = ids.filter((id) => !entry.ids.includes(id));
  return { contents: { ...contents, [leaf]: { ...entry, ids: [...entry.ids, ...added] } }, faults: [] };
}

/**
 * Boxes of the corner pins in the view: compact size for panels, else 110 high at their own proportions (`size`, design
 * pixels); 32 from the view's edges; several in one corner in a row, gap 16, inwards. Design pixels × unit.
 */
export function cornerBoxes(pins: Readonly<Record<string, PinCorner>>, view: Box, unit: number, size: (id: string) => Size): Record<string, Box> {
  const boxes: Record<string, Box> = {};
  const used: Record<PinCorner, number> = { 'top-left': 0, 'top-right': 0, 'bottom-left': 0, 'bottom-right': 0 };
  for (const [id, corner] of Object.entries(pins)) {
    const own = size(id);
    const width = own.width * unit;
    const height = own.height * unit;
    const isRight = corner.endsWith('right');
    const isBottom = corner.startsWith('bottom');
    const along = CORNER_EDGE * unit + used[corner];
    const x = isRight ? view.x + view.width - along - width : view.x + along;
    const y = isBottom ? view.y + view.height - CORNER_EDGE * unit - height : view.y + CORNER_EDGE * unit;
    boxes[id] = { x, y, width, height };
    used[corner] += width + CORNER_GAP * unit;
  }
  return boxes;
}

const overlap = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

/** A corner pin that covers more than 2% of its own area of another placed element. */
export function cornerFaults(corner: Readonly<Record<string, Box>>, placed: Readonly<Record<string, Box>>, where: string): string[] {
  return Object.entries(corner).flatMap(([id, box]) => {
    const covered = Object.entries(placed).filter(([other, each]) => other !== id && corner[other] === undefined && overlap(box, each) > box.width * box.height * CORNER_COVER).map(([other]) => other);
    return covered.length === 0 ? [] : [`${where}: "${id}", pinned to a corner, covers ${covered.map((other) => `"${other}"`).join(', ')}; pin it to another corner or make room.`];
  });
}
