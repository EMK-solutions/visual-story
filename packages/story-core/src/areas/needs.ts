import type { Element } from '../types';
import type { KnownSizes } from '../free/arrange';
import type { Size } from '../verbs/arrange';
import { naturalSize } from '../verbs/children';
import { ESTIMATE_MEASURING, measuredSize, measuredWidth, type Measuring } from '../measure';
import { boxForReadable, textKindOf, textLineHeight } from '../text-styles';
import { BODY_WIDTH, bodyHeight, bodyWidth, hasContentHeights } from '../text-lines';
import { minTextHeight } from './overflow';
import { CONTENTS_GAP, STACK_OFFSET } from './contents';
import type { AreaNeed } from './resolve';
import { ROLE_FACTS, textHeightOf } from './roles';
import { isDiagramContents, isFreeContents, type AreaContents, type AreaRole, type ArrangedContents } from './types';

/**
 * What the contents of a leaf need along one axis, for `auto` tracks: texts measured by the measurer the input carries
 * (`NeedsInput.measuring`; the estimate by default), other elements their natural sizes (`naturalSize`). Elements scale down, never up, to fit
 * the leaf's length on the other axis when it is known. World units: design sizes × `unit`.
 */

export interface NeedsInput {
  contents: Readonly<Record<string, AreaContents>>;
  roles: ReadonlyMap<string, AreaRole>;
  elements: readonly Element[];
  sizes: KnownSizes;
  unit: number;
  /** The level of each leaf (G11: a nested header's text is smaller). Omitted: 1. */
  levels?: ReadonlyMap<string, 1 | 2 | 3>;
  /** Panels in their compact look (F7): already one row high, so an `auto` row does not shrink them to one line. */
  compact?: ReadonlySet<string>;
  /** The measurer and font; omitted: the estimate. */
  measuring?: Measuring;
}

/** The size an element needs in a leaf of a role, design pixels: a text one line of the role's height (`textHeight`), a panel its own size, a drawing its own. */
function ownNeed(element: Element, textHeight: number, elements: readonly Element[], sizes: KnownSizes, measuring: Measuring): Size {
  const known = sizes.get(element.id);
  if (known) return known;
  const { content } = element;
  if (content.kind === 'text') {
    const height = textHeight;
    const kind = textKindOf(content);
    const look = element.look?.weight;
    return content.lines === 2 ? measuredSize(measuring, content.text, kind, height, 2, look, undefined, content.lineHeight) : { width: measuredWidth(measuring, content.text, kind, height, look), height };
  }
  if (content.kind === 'drawing') return { width: content.width, height: content.height };
  return naturalSize(element, elements, measuring);
}

const isTwoLineText = (element: Element): boolean => element.content.kind === 'text' && element.content.lines === 2;

/**
 * The size an element needs, design pixels. In a leaf whose role has `auto` rows (`header`, `nav`, `footer`) an
 * element is at most one line high (`autoTextHeight`): an icon or a logo scales to one line, so the row stays one
 * line high; a text of two lines keeps them.
 */
function elementNeed(element: Element, leaf: { role: AreaRole; level: 1 | 2 | 3 }, elements: readonly Element[], sizes: KnownSizes, isCompact: boolean, measuring: Measuring): Size {
  // G11: a text in a nested header is one smaller line; an icon or a logo keeps the role's line, so it stays large enough to see.
  const line = element.content.kind === 'text' ? textHeightOf(leaf.role, leaf.level) : ROLE_FACTS[leaf.role].autoTextHeight;
  const size = ownNeed(element, line, elements, sizes, measuring);
  if (isCompact || ROLE_FACTS[leaf.role].defaultRow !== 'auto' || isTwoLineText(element) || size.height <= line) return size;
  const share = line / size.height;
  return { width: size.width * share, height: line };
}

/** The share an element of length `own` keeps in `room`: at most 1, so it never grows. */
const fitShare = (room: number | undefined, own: number): number => (room === undefined || own <= 0 ? 1 : Math.min(1, Math.max(0, room) / own));

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);
const largest = (values: readonly number[]): number => (values.length === 0 ? 0 : Math.max(...values));

type Arrangement = 'center' | 'row' | 'column' | 'grid' | 'stack';

/** The arrangement to measure: an entry without `arrange` with more ids is a row across (height axis) and a column down (width axis). */
function measuredAs(entry: ArrangedContents, axis: 'width' | 'height'): Arrangement | null {
  if (entry.arrange === 'slots') return null;
  if (entry.arrange !== undefined) return entry.arrange;
  if (entry.ids.length <= 1) return 'center';
  return axis === 'height' ? 'row' : 'column';
}

interface Measure {
  sizes: Size[];
  gap: number;
  axis: 'width' | 'height';
  across?: number;
}

function rowNeed({ sizes, gap, axis, across }: Measure): number {
  const gaps = gap * (sizes.length - 1);
  const widths = sum(sizes.map((size) => size.width));
  if (axis === 'width') return widths + gaps;
  return largest(sizes.map((size) => size.height)) * fitShare(across === undefined ? undefined : across - gaps, widths);
}

function columnNeed({ sizes, gap, axis, across }: Measure): number {
  if (axis === 'width') return largest(sizes.map((size) => size.width));
  return sum(sizes.map((size) => size.height * fitShare(across, size.width))) + gap * (sizes.length - 1);
}

/** The number of cells in a row of a grid of `count`: `columns`, else about the square root. */
const perRowOf = (count: number, columns: number | undefined): number => Math.max(1, Math.min(count, columns ?? Math.ceil(Math.sqrt(count))));

function gridNeed({ sizes, gap, axis, across }: Measure, columns: number | undefined): number {
  const perRow = perRowOf(sizes.length, columns);
  const rows = Math.ceil(sizes.length / perRow);
  const width = largest(sizes.map((size) => size.width));
  const gapsAcross = gap * (perRow - 1);
  if (axis === 'width') return perRow * width + gapsAcross;
  const share = fitShare(across === undefined ? undefined : across - gapsAcross, perRow * width);
  return rows * largest(sizes.map((size) => size.height)) * share + gap * (rows - 1);
}

/** What one arranged entry needs along an axis, world units. */
function arrangedNeed(entry: ArrangedContents, arrangement: Arrangement, measure: Measure, unit: number): number {
  if (arrangement === 'row') return rowNeed(measure);
  if (arrangement === 'column') return columnNeed(measure);
  if (arrangement === 'grid') return gridNeed(measure, entry.columns);
  if (arrangement === 'stack') {
    const offset = (entry.offset ?? STACK_OFFSET) * unit * (measure.sizes.length - 1);
    return largest(measure.sizes.map((size) => size[measure.axis])) + offset;
  }
  const [size] = measure.sizes;
  if (size === undefined) return 0;
  return measure.axis === 'width' ? size.width : size.height * fitShare(measure.across, size.width);
}

/** The words of a `body` text, or `null` for any other element. */
function bodyText(element: Element): string | null {
  const { content } = element;
  return content.kind === 'text' && content.style === 'body' ? content.text : null;
}

/** The width of each cell of an arranged entry across `across` (world units). Without `across`: `BODY_WIDTH` (TM P6.2, D4). */
function cellWidthAcross(arrangement: Arrangement, entry: ArrangedContents, count: number, gap: number, across: number | undefined, unit: number): number {
  if (across === undefined) return BODY_WIDTH;
  if (arrangement === 'row') return (across - gap * (count - 1)) / count;
  if (arrangement === 'grid') {
    const perRow = perRowOf(count, entry.columns);
    return (across - gap * (perRow - 1)) / perRow;
  }
  if (arrangement === 'stack') return across - (entry.offset ?? STACK_OFFSET) * unit * (count - 1);
  return across;
}

interface BodyEntry {
  entry: ArrangedContents;
  arrangement: Arrangement;
  /** Each element of the entry with its need as today, world units. */
  items: readonly { element: Element; size: Size }[];
  gap: number;
  across: number | undefined;
  unit: number;
  measuring: Measuring;
}

/**
 * The height an entry holding a body needs (TM P6.2, D4): each element at the width of its cell, a body its wrapped lines
 * (world units: its type is fixed), any other element its need scaled to fit the cell.
 */
function bodyEntryHeight({ entry, arrangement, items, gap, across, unit, measuring }: BodyEntry): number {
  // A `center` entry with `size` is placed in that share of its leaf (`areas/contents.ts`): its body wraps at that width,
  // and the leaf needs its height over that share, the box `loneTextBox` gets (TM P6.fix, B3).
  const size = arrangement === 'center' ? (entry.size ?? 1) : 1;
  const cell = cellWidthAcross(arrangement, entry, items.length, gap, across, unit) * size;
  const heights = items.map(({ element, size }) => {
    const text = bodyText(element);
    return text === null ? size.height * fitShare(cell, size.width) : bodyHeight(measuring, text, cell, textLineHeight(element.content));
  });
  const tallest = largest(heights);
  if (arrangement === 'row') return tallest;
  if (arrangement === 'column') return sum(heights) + gap * (heights.length - 1);
  if (arrangement === 'grid') {
    const rows = Math.ceil(heights.length / perRowOf(heights.length, entry.columns));
    return rows * tallest + gap * (rows - 1);
  }
  if (arrangement === 'stack') return tallest + (entry.offset ?? STACK_OFFSET) * unit * (heights.length - 1);
  return (heights[0] ?? 0) / size;
}

/** An entry `loneTextBox` places with a body: measured as `center`, one id, no `fit`, a `body` (TM P6.2b). */
function isLoneBody(entry: ArrangedContents, elements: readonly Element[], axis: 'width' | 'height'): boolean {
  const [element] = elements;
  return measuredAs(entry, axis) === 'center' && entry.ids.length === 1 && entry.fit === undefined && element !== undefined && bodyText(element) !== null;
}

/** An entry `loneTextBox` places with a text that is not a body: measured as `center`, one id, no `fit` (TM P6.4). */
function isLoneLabel(entry: ArrangedContents, elements: readonly Element[], axis: 'width' | 'height'): boolean {
  const [element] = elements;
  return measuredAs(entry, axis) === 'center' && entry.ids.length === 1 && entry.fit === undefined && element?.content.kind === 'text' && bodyText(element) === null;
}

/**
 * Whether an entry is measured with its bodies' content heights: with a real measurer when it holds a body (TM P6.2); a
 * lone body with every measurer, as `loneTextBox` places it (TM P6.2b, product owner 2026-12-19).
 */
function measuresBodies(entry: ArrangedContents, elements: readonly Element[], axis: 'width' | 'height', measuring: Measuring): boolean {
  if (isLoneBody(entry, elements, axis)) return true;
  return hasContentHeights(measuring) && elements.some((element) => bodyText(element) !== null);
}

/** What each leaf's contents need, for `auto` tracks. */
export function contentNeeds(input: NeedsInput): AreaNeed {
  const byId = new Map(input.elements.map((element) => [element.id, element]));
  const measuring = input.measuring ?? ESTIMATE_MEASURING;
  return (leaf, axis, across) => {
    const entry = input.contents[leaf];
    if (entry === undefined || isFreeContents(entry) || isDiagramContents(entry)) return undefined;
    const arrangement = measuredAs(entry, axis);
    if (arrangement === null) return undefined;
    const role = input.roles.get(leaf) ?? 'section';
    const elements = entry.ids.flatMap((id) => byId.get(id) ?? []);
    if (elements.length === 0) return undefined;
    const withBodies = measuresBodies(entry, elements, axis, measuring);
    const items = elements.map((element) => {
      const text = bodyText(element);
      if (withBodies && axis === 'width' && text !== null) return { element, size: { width: bodyWidth(measuring, text), height: 0 } };
      const size = elementNeed(element, { role, level: input.levels?.get(leaf) ?? 1 }, input.elements, input.sizes, input.compact?.has(element.id) ?? false, measuring);
      return { element, size: { width: size.width * input.unit, height: size.height * input.unit } };
    });
    const gap = (entry.gap ?? CONTENTS_GAP) * input.unit;
    // P4.3: a row or column with `inset` needs that space on both sides, along and across.
    const edges = (arrangement === 'row' || arrangement === 'column' ? (entry.inset ?? 0) : 0) * input.unit * 2;
    const room = across === undefined ? undefined : Math.max(0, across - edges);
    if (withBodies && axis === 'height') return bodyEntryHeight({ entry, arrangement, items, gap, across: room, unit: input.unit, measuring }) + edges;
    const sizes = items.map(({ size }) => size);
    const need = arrangedNeed(entry, arrangement, { sizes, gap, axis, ...(room === undefined ? {} : { across: room }) }, input.unit) + edges;
    // TM P6.4: a text alone in its leaf never needs less than its role's floor, as `loneTextBox` keeps it (at most its full line).
    if (axis !== 'height' || !isLoneLabel(entry, elements, axis)) return need;
    const lone = elements[0];
    const floor = lone === undefined ? minTextHeight(role) * input.unit : boxForReadable(lone.content, minTextHeight(role) * input.unit);
    return Math.max(need, Math.min(items[0]?.size.height ?? 0, floor));
  };
}
