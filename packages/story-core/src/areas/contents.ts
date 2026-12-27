import type { Element } from '../types';
import type { Box } from '../verbs/arrange';
import { arrangedWithCells, type ArrangeLayout, type ArrangedCell, type KnownSizes } from '../free/arrange';
import { alignShare, type PanelPlans } from '../free/panel-size';
import { ESTIMATE_MEASURING, type Measuring } from '../measure';
import { COMPACT_HEIGHT } from './compact';
import { insetBox, loneTextBox, packedBoxes, sharedPackedSizes, type LineAlign, type PackedEntry } from './leaf-fit';
import { diagramBoxes, diagramIds, type DiagramLine } from './diagram';
import { freeTextBox } from './overflow';
import { matchedBoxes } from './panel-match';
import { isDiagramContents, isFreeContents, type AreaContents, type ArrangedContents, type FreeContents, type ResolvedArea } from './types';

/**
 * The contents of the leaf areas of a picture turned into world boxes: an arrangement of `free/arrange.ts`
 * in the leaf's box, a stack, free boxes as shares of the leaf, or a `slots` entry for the slots helper (P2).
 * Lengths the contents name are design pixels scaled by `unit` (D4).
 */

export interface Placement {
  /** Computed world boxes of placed elements (D3 is applied later, by `withExplicitBoxes`). */
  boxes: Record<string, Box>;
  /** `slots` entries in the rectangle form, one per leaf that holds `slots`: the slots helper places them (P2). */
  slots: Array<Record<string, unknown>>;
  /** The ids each leaf holds, in its `ids` order (for `free`: key order). */
  idsByLeaf: Record<string, string[]>;
  /** The lines of the diagrams, all leaves, in leaf order (P5.1). */
  lines: DiagramLine[];
  /** The `row` and `column` entries packed at one end, as placed (G10: packed again when their items shrink). */
  packed: PackedEntry[];
  /** The cell each element of a center, row, column, grid or stack was given (TM P8.4). */
  cells: Record<string, ArrangedCell>;
  /** The heights, in their units, the bodies of panels asked for in this placement (D5, TM P8.6): the first key picture that places a panel decides (TM P8.fix, X2). */
  hugHeights: Record<string, number>;
  /** The compact panels whose cell is smaller than their compact size: they take at most the cell (D8, TM P8.9). */
  capped: string[];
  faults: string[];
}

/** Space between the cells of an arrangement, design pixels. */
export const CONTENTS_GAP = 40;
/** Space between slots, design pixels (the slots helper's own default). */
export const SLOTS_GAP = 24;
/** How far each element of a stack lies from the one before, design pixels. */
export const STACK_OFFSET = 24;

export interface PlaceInput {
  /** The leaf areas of the picture; split areas (`isLeaf: false`) may be given too, so that a key naming one gets its own fault. */
  leaves: readonly ResolvedArea[];
  contents: Readonly<Record<string, AreaContents>>;
  elements: readonly Element[];
  sizes: KnownSizes;
  unit: number;
  where: string;
  /** Only these take a cell in center, row, column, grid (the steps of a reveal with `reflow`). */
  shown?: ReadonlySet<string>;
  /** Panels in their compact look (F7): one row high, they never grow past their size (`sizes`) in a cell. */
  compact?: ReadonlySet<string>;
  /** The measurer and font texts are measured with (a lone text, texts in cells); omitted: the estimate. */
  measuring?: Measuring;
  /** The panels' plans (TM P8.4): a panel takes the box its type and `sizing` give it in its cell; a compact panel does not. */
  plans?: PanelPlans;
}

/** The ids an entry places: an arrangement's `ids`, the keys of `free`, a diagram's ids in reading order. */
export const idsOf = (contents: AreaContents): string[] => {
  if (isFreeContents(contents)) return Object.keys(contents.free);
  if (isDiagramContents(contents)) return diagramIds(contents);
  return contents.ids;
};

/** The arrangement an entry without `arrange` gets: `center` for one element; for more, a row in a wide area, else a column. */
export function implicitLayout(count: number, box: Box): ArrangeLayout {
  if (count <= 1) return 'center';
  return box.width >= box.height ? 'row' : 'column';
}

/** A box shrunk to `size` of its width and height about its centre. */
const shrunk = (box: Box, size: number): Box => ({
  x: box.x + (box.width * (1 - size)) / 2,
  y: box.y + (box.height * (1 - size)) / 2,
  width: box.width * size,
  height: box.height * size,
});

const boxesOf = (states: Readonly<Record<string, Box>>, ids: readonly string[]): Record<string, Box> =>
  Object.fromEntries(ids.flatMap((id) => {
    const state = states[id];
    return state === undefined ? [] : [[id, { x: state.x, y: state.y, width: state.width, height: state.height }]];
  }));

/**
 * The compact panels of `boxes` in their cells (F7, D8). In a cell that holds their compact size, they are shrunk about their
 * centre to it (110 high), so a wide cell does not grow them. In a smaller cell, they take at most the cell: as wide as
 * their size or the cell, 110 high or the cell, placed by the cell's alignment, and named in `capped`.
 */
function compactBoxes(boxes: Record<string, Box>, cells: Readonly<Record<string, ArrangedCell>>, input: PlaceInput): { boxes: Record<string, Box>; capped: string[] } {
  const { compact, unit } = input;
  if (compact === undefined || compact.size === 0) return { boxes, capped: [] };
  const capped: string[] = [];
  const next = Object.fromEntries(Object.entries(boxes).map(([id, box]) => {
    const size = compact.has(id) ? input.sizes.get(id) : undefined;
    const placed = cells[id];
    if (size === undefined) return [id, box];
    const own = { width: size.width * unit, height: COMPACT_HEIGHT * unit };
    if (placed === undefined || (placed.cell.width >= own.width && placed.cell.height >= own.height)) {
      const share = box.width <= 0 ? 1 : Math.min(1, own.width / box.width);
      return [id, share < 1 ? shrunk(box, share) : box];
    }
    capped.push(id);
    const { cell, align } = placed;
    const width = Math.min(cell.width, own.width);
    const height = Math.min(cell.height, own.height);
    const share = alignShare(align);
    return [id, { x: cell.x + (cell.width - width) * share, y: cell.y + (cell.height - height) * share, width, height }];
  }));
  return { boxes: next, capped };
}

interface LeafInput {
  leaf: ResolvedArea;
  entry: ArrangedContents;
  input: PlaceInput;
}

/** The cell alignment `free/arrange.ts` reads: `spread` is how `row` and `column` use the leaf, not a cell alignment. */
const cellAlign = (align: LineAlign | undefined): 'start' | 'center' | 'end' | undefined => (align === 'spread' ? undefined : align);

/** A text alone in a `center` (or implicit) leaf, without `fit`: it gets the leaf's box (P4.1b). */
function loneText({ leaf, entry, input }: LeafInput, layout: ArrangeLayout, area: Box): Record<string, Box> | null {
  const [id] = entry.ids;
  if (layout !== 'center' || entry.fit !== undefined || entry.ids.length !== 1 || id === undefined) return null;
  if (input.shown !== undefined && !input.shown.has(id)) return null;
  const element = input.elements.find((each) => each.id === id);
  // A title card: a text alone in a main leaf that is the whole view.
  const isTitleCard = leaf.role === 'main' && input.leaves.filter((each) => each.isLeaf).length === 1;
  const box = element === undefined ? null : loneTextBox(element, area, leaf.role, input.unit, leaf.level, isTitleCard, input.measuring);
  return box === null ? null : { [id]: box };
}

/** The plans of the panels that are not compact: the compact look sizes itself (D8). */
function cellPlans(input: PlaceInput): PanelPlans {
  const { plans = new Map(), compact } = input;
  if (compact === undefined || compact.size === 0) return plans;
  return new Map([...plans].filter(([id]) => !compact.has(id)));
}

/** center, row, column, grid and an entry without `arrange`: the cells of `free/arrange.ts` in the leaf's box, and the entry when it is packed. */
function arrangedBoxes(one: LeafInput): { boxes: Record<string, Box>; cells?: Record<string, ArrangedCell>; packed?: PackedEntry; capped?: string[] } {
  const { leaf, entry, input } = one;
  const layout: ArrangeLayout = entry.arrange === undefined ? implicitLayout(entry.ids.length, leaf.box) : (entry.arrange as ArrangeLayout);
  const isLine = layout === 'row' || layout === 'column';
  const area = layout === 'center' && entry.size !== undefined ? shrunk(leaf.box, entry.size) : isLine && entry.inset !== undefined ? insetBox(leaf.box, entry.inset * input.unit) : leaf.box;
  const lone = loneText(one, layout, area);
  if (lone !== null) return { boxes: lone };
  const align = cellAlign(entry.align);
  const gap = (entry.gap ?? CONTENTS_GAP) * input.unit;
  const spec = {
    ids: entry.ids,
    layout,
    area,
    gap,
    ...(entry.columns === undefined ? {} : { columns: entry.columns }),
    ...(align === undefined ? {} : { align }),
    ...(entry.fit === undefined ? {} : { fit: entry.fit }),
    ...(leaf.auto === undefined ? {} : { auto: { ...leaf.auto, unit: input.unit } }),
  };
  const placed = arrangedWithCells({}, [spec], input.elements, input.shown, input.sizes, input.measuring, cellPlans(input));
  const { boxes, capped } = compactBoxes(boxesOf(placed.states, entry.ids), placed.cells, input);
  if (!isLine || align === undefined) return { boxes, cells: placed.cells, capped };
  return { boxes: packedBoxes(boxes, entry.ids, area, layout, align, gap), cells: placed.cells, packed: { leaf, entry, layout, area, gap }, capped };
}

/** A stack: each element centred in one cell, the cell moved down and to the right by `offset` per element. */
function stackBoxes({ leaf, entry, input }: LeafInput): { boxes: Record<string, Box>; cells?: Record<string, ArrangedCell>; fault?: string } {
  const offset = (entry.offset ?? STACK_OFFSET) * input.unit;
  const count = entry.ids.length;
  const width = leaf.box.width - offset * (count - 1);
  const height = leaf.box.height - offset * (count - 1);
  if (width <= 0 || height <= 0) {
    return { boxes: {}, fault: `${input.where}: contents.${leaf.name}: ${count} elements do not fit in a stack in this area; use fewer or a smaller "offset".` };
  }
  const placed = entry.ids.map((id, index) => {
    const cell = { x: leaf.box.x + index * offset, y: leaf.box.y + index * offset, width, height };
    const align = cellAlign(entry.align);
    const spec = { ids: [id], layout: 'center' as const, area: cell, ...(align === undefined ? {} : { align }), ...(entry.fit === undefined ? {} : { fit: entry.fit }), ...(leaf.auto === undefined ? {} : { auto: { ...leaf.auto, unit: input.unit } }) };
    const one = arrangedWithCells({}, [spec], input.elements, undefined, input.sizes, input.measuring, cellPlans(input));
    return { boxes: boxesOf(one.states, [id]), cells: one.cells };
  });
  return { boxes: Object.assign({}, ...placed.map((one) => one.boxes)) as Record<string, Box>, cells: Object.assign({}, ...placed.map((one) => one.cells)) as Record<string, ArrangedCell> };
}

/** A `slots` entry in the rectangle form of the slots helper: the leaf's box, its lengths scaled. */
function slotsEntry({ leaf, entry, input }: LeafInput): Record<string, unknown> {
  const { arrange: _arrange, gap, inset, ...rest } = entry;
  return { ...rest, area: leaf.box, gap: (gap ?? SLOTS_GAP) * input.unit, inset: (inset ?? 0) * input.unit };
}

/** Free boxes: shares of the leaf's box to world boxes; a one-line text too long for its box gets a lower one (`freeTextBox`). */
function freeBoxes(leaf: ResolvedArea, entry: FreeContents, input: PlaceInput): Record<string, Box> {
  const { box } = leaf;
  const fitted = (id: string, own: Box): Box => {
    const element = input.elements.find((each) => each.id === id);
    return element === undefined ? own : freeTextBox(element, own, leaf.role, input.unit, input.measuring ?? ESTIMATE_MEASURING);
  };
  return Object.fromEntries(
    Object.entries(entry.free).map(([id, share]) => [id, fitted(id, { x: box.x + share.x * box.width, y: box.y + share.y * box.height, width: share.width * box.width, height: share.height * box.height })]),
  );
}

/** Faults of the ids of one entry: unknown ids, children of a composite. */
function idFaults(name: string, ids: readonly string[], byId: ReadonlyMap<string, Element>, where: string): string[] {
  const unknown = ids.filter((id) => !byId.has(id));
  const faults = unknown.length > 0 ? [`${where}: contents.${name} names elements that do not exist: ${unknown.join(', ')}.`] : [];
  for (const id of ids) {
    const parentId = byId.get(id)?.parentId;
    if (parentId !== undefined) faults.push(`${where}: contents.${name}: "${id}" lies on "${parentId}"; place "${parentId}" instead.`);
  }
  return faults;
}

/** Faults of the keys of `contents`: no area, or a split area. */
function keyFaults(contents: Readonly<Record<string, AreaContents>>, leaves: readonly ResolvedArea[], where: string): string[] {
  const leafNames = new Set(leaves.filter((area) => area.isLeaf).map((area) => area.name));
  const splitNames = new Set([...leaves.filter((area) => !area.isLeaf).map((area) => area.name), ...leaves.flatMap((area) => (area.parent === undefined ? [] : [area.parent]))]);
  return Object.keys(contents).flatMap((key) => {
    if (leafNames.has(key)) return [];
    if (splitNames.has(key)) return [`${where}: contents.${key}: the area "${key}" is split into areas; place elements in its areas.`];
    return [`${where}: contents.${key} names no area of the picture.`];
  });
}

/** The boxes of one leaf's entry, or the fault that stops it. */
function leafBoxes(leaf: ResolvedArea, entry: AreaContents, input: PlaceInput): { boxes: Record<string, Box>; cells?: Record<string, ArrangedCell>; slots?: Record<string, unknown>; lines?: DiagramLine[]; packed?: PackedEntry; capped?: string[]; fault?: string } {
  if (isFreeContents(entry)) return { boxes: freeBoxes(leaf, entry, input) };
  if (isDiagramContents(entry)) {
    const measuring = input.measuring ? { measuring: input.measuring } : {};
    return diagramBoxes(entry, leaf.box, { elements: input.elements, sizes: input.sizes, unit: input.unit, where: input.where, leafName: leaf.name, ...measuring });
  }
  const one: LeafInput = { leaf, entry, input };
  if (entry.arrange === 'slots') return { boxes: {}, slots: slotsEntry(one) };
  if (entry.arrange === 'stack') return stackBoxes(one);
  return arrangedBoxes(one);
}

/** The heights the cells of panels decided (D5). */
export const hugHeightsOf = (cells: Readonly<Record<string, ArrangedCell>>): Record<string, number> =>
  Object.fromEntries(Object.entries(cells).flatMap(([id, cell]) => (cell.huggedHeight === undefined ? [] : [[id, cell.huggedHeight] as const])));

/** The boxes of every element the contents place. `shown`: only these take a cell in center, row, column, grid (the steps of a reveal with `reflow`). */
export function placeContents(input: PlaceInput): Placement {
  const { contents, where } = input;
  const byId = new Map(input.elements.map((element) => [element.id, element]));
  const placement: Placement = { boxes: {}, slots: [], idsByLeaf: {}, lines: [], packed: [], cells: {}, hugHeights: {}, capped: [], faults: keyFaults(contents, input.leaves, where) };
  const placedIn = new Map<string, string>();
  for (const leaf of input.leaves.filter((area) => area.isLeaf)) {
    const entry = contents[leaf.name];
    if (entry === undefined) continue;
    const ids = idsOf(entry);
    const twice = ids.flatMap((id) => {
      const other = placedIn.get(id);
      return other === undefined ? [] : [`${where}: "${id}" is placed in the areas "${other}" and "${leaf.name}"; place it once.`];
    });
    const faults = [...idFaults(leaf.name, ids, byId, where), ...twice];
    const placed = faults.length > 0 ? null : leafBoxes(leaf, entry, input);
    if (placed?.fault !== undefined) faults.push(placed.fault);
    placement.faults.push(...faults);
    if (placed === null || faults.length > 0) continue;
    ids.forEach((id) => placedIn.set(id, leaf.name));
    placement.idsByLeaf[leaf.name] = ids;
    Object.assign(placement.boxes, placed.boxes);
    if (placed.slots !== undefined) placement.slots.push(placed.slots);
    if (placed.lines !== undefined) placement.lines.push(...placed.lines);
    if (placed.packed !== undefined) placement.packed.push(placed.packed);
    if (placed.cells !== undefined) Object.assign(placement.cells, placed.cells);
    if (placed.capped !== undefined) placement.capped.push(...placed.capped);
  }
  Object.assign(placement.hugHeights, hugHeightsOf(placement.cells));
  // D6 (TM P8.5): panels that name one match take one size, before G10.
  const matched = matchedBoxes(placement.boxes, placement.cells, cellPlans(input), placement.packed);
  if (placement.packed.length === 0) return matched === placement.boxes ? placement : { ...placement, boxes: { ...matched } };
  // G10: only panels that keep their shape share a size; a panel its plan stretches, or a match resizes, keeps its own box.
  const isResized = (id: string): boolean => matched[id]?.width !== placement.boxes[id]?.width || matched[id]?.height !== placement.boxes[id]?.height;
  const shaped = new Map([...input.sizes].filter(([id]) => placement.cells[id]?.isShape !== false && !isResized(id)));
  return { ...placement, boxes: sharedPackedSizes(matched, placement.packed, shaped) };
}
