import type { Element } from '../types';
import type { KnownSizes } from '../free/arrange';
import type { Size } from '../verbs/arrange';
import { naturalSize } from '../verbs/children';
import { ESTIMATE_MEASURING, measuredSize, measuredWidth, type Measuring } from '../measure';
import { textKindOf } from '../text-styles';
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
    return content.lines === 2 ? measuredSize(measuring, content.text, kind, height, 2, look) : { width: measuredWidth(measuring, content.text, kind, height, look), height };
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

function gridNeed({ sizes, gap, axis, across }: Measure, columns: number | undefined): number {
  const perRow = Math.max(1, Math.min(sizes.length, columns ?? Math.ceil(Math.sqrt(sizes.length))));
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
    const sizes = entry.ids.flatMap((id) => {
      const element = byId.get(id);
      if (element === undefined) return [];
      const size = elementNeed(element, { role, level: input.levels?.get(leaf) ?? 1 }, input.elements, input.sizes, input.compact?.has(id) ?? false, measuring);
      return [{ width: size.width * input.unit, height: size.height * input.unit }];
    });
    if (sizes.length === 0) return undefined;
    const gap = (entry.gap ?? CONTENTS_GAP) * input.unit;
    // P4.3: a row or column with `inset` needs that space on both sides, along and across.
    const edges = (arrangement === 'row' || arrangement === 'column' ? (entry.inset ?? 0) : 0) * input.unit * 2;
    const room = across === undefined ? {} : { across: Math.max(0, across - edges) };
    return arrangedNeed(entry, arrangement, { sizes, gap, axis, ...room }, input.unit) + edges;
  };
}
