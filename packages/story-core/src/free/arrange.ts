import type { Element, ElementState } from '../types';
import type { Box } from '../verbs/arrange';
import { naturalSize } from '../verbs/children';
import { ESTIMATE_MEASURING, type Measuring } from '../measure';
import { bodyBox, bodyHeight, hasContentHeights } from '../text-lines';

/**
 * `arrange` in a free scene: code places elements the model made, in a row, a column, a grid
 * or the middle of an area the model names. Each element keeps its own proportions inside its
 * cell (`contain`), or fills the cell (`fill`). Pure geometry: no look, line or motion.
 */

export const ARRANGE_LAYOUTS = ['row', 'column', 'grid', 'center'] as const;
export type ArrangeLayout = (typeof ARRANGE_LAYOUTS)[number];

export interface ArrangeSpec {
  ids: string[];
  layout: ArrangeLayout;
  area: Box;
  /** Space between cells, in world units. Omitted: 40. */
  gap?: number;
  /** Columns of a grid. Omitted: as square as the count allows. */
  columns?: number;
  /** Where an element smaller than its cell stands in it. Omitted: `center`. */
  align?: 'start' | 'center' | 'end';
  /** `contain` keeps the element's proportions; `fill` takes the whole cell. Omitted: `contain`, `fill` for a shape. */
  fit?: 'contain' | 'fill';
}

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const isBox = (value: unknown): value is Box => isRecord(value) && ['x', 'y', 'width', 'height'].every((key) => typeof value[key] === 'number');
const DEFAULT_GAP = 40;

/** The arrange entries of a snapshot, or the faults that make them unusable. */
export function readArrange(value: unknown, where: string, known: ReadonlySet<string>): { specs: ArrangeSpec[]; faults: string[] } {
  if (value === undefined) return { specs: [], faults: [] };
  const list = Array.isArray(value) ? value : [value];
  const specs: ArrangeSpec[] = [];
  const faults: string[] = [];
  list.forEach((entry, index) => {
    const at = `${where}: arrange ${index + 1}`;
    if (!isRecord(entry)) return faults.push(`${at} is not an object.`);
    const ids = Array.isArray(entry.ids) ? entry.ids.filter((id): id is string => typeof id === 'string') : [];
    if (ids.length === 0) faults.push(`${at} has no "ids".`);
    const unknown = ids.filter((id) => !known.has(id));
    if (unknown.length > 0) faults.push(`${at} names elements that do not exist: ${unknown.join(', ')}.`);
    if (!ARRANGE_LAYOUTS.includes(entry.layout as ArrangeLayout)) faults.push(`${at}: "layout" must be one of ${ARRANGE_LAYOUTS.join(', ')}.`);
    if (!isBox(entry.area)) faults.push(`${at}: "area" must be { "x", "y", "width", "height" }.`);
    if (entry.layout === 'center' && ids.length > 1) faults.push(`${at}: "center" holds one element; use row, column or grid for more.`);
    if (faults.length > 0) return;
    specs.push({ ...(entry as unknown as ArrangeSpec), ids });
  });
  return { specs, faults };
}

/** Equal cells of an area, one per element, in reading order. */
export function cells(spec: Pick<ArrangeSpec, 'layout' | 'area' | 'gap' | 'columns'>, count: number): Box[] {
  const { area } = spec;
  const gap = spec.gap ?? DEFAULT_GAP;
  const columns = spec.layout === 'row' ? count : spec.layout === 'column' || spec.layout === 'center' ? 1 : Math.max(1, Math.min(count, spec.columns ?? Math.ceil(Math.sqrt(count))));
  const rows = Math.max(1, Math.ceil(count / columns));
  const width = (area.width - gap * (columns - 1)) / columns;
  const height = (area.height - gap * (rows - 1)) / rows;
  return Array.from({ length: count }, (_, index) => ({
    x: area.x + (index % columns) * (width + gap),
    y: area.y + Math.floor(index / columns) * (height + gap),
    width,
    height,
  }));
}

/** The proportions an element looks right in: a drawing's own, a square icon, else its natural size. */
/** Units of elements whose proportions code knows better than their kind (a panel's own `width` × `height`). */
export type KnownSizes = ReadonlyMap<string, { width: number; height: number }>;

function proportions(element: Element, elements: readonly Element[], sizes: KnownSizes, measuring: Measuring): { width: number; height: number } {
  const known = sizes.get(element.id);
  if (known) return known;
  const { content } = element;
  if (content.kind === 'drawing') return { width: content.width, height: content.height };
  if (content.kind === 'icon') return { width: 1, height: 1 };
  return naturalSize(element, elements, measuring);
}

function fitted(cell: Box, size: { width: number; height: number }, align: ArrangeSpec['align']): Box {
  const scale = Math.min(cell.width / size.width, cell.height / size.height);
  const width = size.width * scale;
  const height = size.height * scale;
  const share = align === 'start' ? 0 : align === 'end' ? 1 : 0.5;
  return { x: cell.x + (cell.width - width) * share, y: cell.y + (cell.height - height) * share, width, height };
}

/** An element that does not fill its cell: a body takes the cell's width and its wrapped height with a real measurer (TM P6.1); the rest keep their proportions. */
function placedIn(cell: Box, element: Element, elements: readonly Element[], sizes: KnownSizes, measuring: Measuring, align: ArrangeSpec['align']): Box {
  const { content } = element;
  if (content.kind === 'text' && content.style === 'body' && hasContentHeights(measuring)) return bodyBox(cell, bodyHeight(measuring, content.text, cell.width), align);
  return fitted(cell, proportions(element, elements, sizes, measuring), align);
}

/**
 * The states of a snapshot with its arranged elements placed. Fields the model wrote beyond the
 * box (opacity, value, draw…) stay. `shown`: only these take a cell, so the others make room
 * (the steps of a build-up that re-arranges); the rest keep the place they would have. `measuring`: the measurer and
 * font a text's natural size is measured with (omitted: the estimate).
 */
export function arranged(
  states: Readonly<Record<string, ElementState>>,
  specs: readonly ArrangeSpec[],
  elements: readonly Element[],
  shown?: ReadonlySet<string>,
  sizes: KnownSizes = new Map(),
  measuring: Measuring = ESTIMATE_MEASURING,
): Record<string, ElementState> {
  const next: Record<string, ElementState> = { ...states };
  const byId = new Map(elements.map((element) => [element.id, element]));
  for (const spec of specs) {
    const placedIds = shown ? spec.ids.filter((id) => shown.has(id)) : spec.ids;
    const boxes = cells(spec, placedIds.length);
    placedIds.forEach((id, index) => {
      const element = byId.get(id);
      if (!element) return;
      const fill = spec.fit === 'fill' || (spec.fit === undefined && element.content.kind === 'shape');
      const box = fill ? boxes[index] : placedIn(boxes[index], element, elements, sizes, measuring, spec.align);
      next[id] = { ...states[id], ...box, opacity: states[id]?.opacity ?? 1 };
    });
  }
  return next;
}
