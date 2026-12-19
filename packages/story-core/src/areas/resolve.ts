import type { AreaNode, AreaTree, GridNode } from './parse';
import { trackSpans, tracksNeed, type TrackSpan } from './tracks';
import type { AutoAxes, ResolvedArea } from './types';

/**
 * The area tree measured in the world: track sizes from the tracks and from what the contents need,
 * then a box per area. `measureLayout` is not used (D1); a test checks that both agree on `fr` grids.
 */

type WorldBox = { x: number; y: number; width: number; height: number };

/** What the contents of a leaf need along one axis, in world units; `across`: the leaf's length on the other axis, when known. Undefined: nothing to measure. */
export type AreaNeed = (leaf: string, axis: 'width' | 'height', across?: number) => number | undefined;

export interface ResolvedGrid {
  owner: string | null;
  /** The world box the grid fills. */
  box: WorldBox;
  /** World spans (absolute). */
  columns: TrackSpan[];
  rows: TrackSpan[];
  cells: Array<Array<string | null>>;
  divider: boolean;
  /** World units. */
  gap: number;
}

export interface AreaLayout {
  /** Every area in tree order. */
  areas: ResolvedArea[];
  grids: ResolvedGrid[];
  faults: string[];
}

interface Context {
  unit: number;
  needs: AreaNeed;
  where: string;
}

/** The largest need of the single-track leaves on one line of the grid; undefined when none says anything. */
function largestNeed(values: readonly (number | undefined)[]): number | undefined {
  const known = values.filter((value): value is number => value !== undefined);
  return known.length === 0 ? undefined : Math.max(...known);
}

/** Length a run of tracks covers, the gaps between them included. */
const runLength = (spans: readonly TrackSpan[], first: number, count: number): number => {
  const start = spans[first];
  const end = spans[first + count - 1];
  return start === undefined || end === undefined ? 0 : end.start + end.size - start.start;
};

/** The areas that fill exactly one track of a line: column `index` or row `index`. */
const inLine = (node: GridNode, line: 'column' | 'row', index: number): AreaNode[] =>
  node.areas.filter((area) => (line === 'column' ? area.cell.column === index && area.cell.columnSpan === 1 : area.cell.row === index && area.cell.rowSpan === 1));

/** What an area needs along one axis: a leaf what its contents need, a split area what its grid needs (`tracksNeed`). */
function needOf(area: AreaNode, axis: 'width' | 'height', across: number | undefined, context: Context): number | undefined {
  if (area.split === undefined) return context.needs(area.name, axis, across);
  const node = area.split;
  const gap = node.gap * context.unit;
  if (axis === 'width') return tracksNeed(node.columns, node.columns.map((_, c) => largestNeed(inLine(node, 'column', c).map((each) => needOf(each, 'width', undefined, context)))), gap);
  const columns = across === undefined ? undefined : columnSpans(node, across, gap, context, '').spans;
  const widthOf = (each: AreaNode) => (columns === undefined ? undefined : runLength(columns, each.cell.column, each.cell.columnSpan));
  return tracksNeed(node.rows, node.rows.map((_, r) => largestNeed(inLine(node, 'row', r).map((each) => needOf(each, 'height', widthOf(each), context)))), gap);
}

/** The column spans of a grid `width` long, `auto` columns from what their areas need. */
function columnSpans(node: GridNode, width: number, gap: number, context: Context, label: string): { spans: TrackSpan[]; faults: string[] } {
  const autoWidths = node.columns.map((track, c) => (track === 'auto' ? largestNeed(inLine(node, 'column', c).map((area) => needOf(area, 'width', undefined, context))) : undefined));
  return trackSpans(node.columns, width, gap, autoWidths, label);
}

/** The column and row spans of a grid in a box (relative to the box), `auto` tracks from what their areas need (a split area: its grid's need). */
function gridSpans(node: GridNode, box: WorldBox, gap: number, context: Context): { columns: TrackSpan[]; rows: TrackSpan[]; faults: string[] } {
  const label = `${context.where}: ${node.owner === null ? 'areas' : `areas.split.${node.owner}`}`;
  const columns = columnSpans(node, box.width, gap, context, label);
  const widthOf = (area: AreaNode) => runLength(columns.spans, area.cell.column, area.cell.columnSpan);
  const autoHeights = node.rows.map((track, r) => (track === 'auto' ? largestNeed(inLine(node, 'row', r).map((area) => needOf(area, 'height', widthOf(area), context))) : undefined));
  const rows = trackSpans(node.rows, box.height, gap, autoHeights, label);
  return { columns: columns.spans, rows: rows.spans, faults: [...columns.faults, ...rows.faults] };
}

/** The axes on which an area of one track is `auto` (TM P8.fix, X1); undefined when neither is. */
function autoAxes(node: GridNode, area: AreaNode): AutoAxes | undefined {
  const width = area.cell.columnSpan === 1 && node.columns[area.cell.column] === 'auto';
  const height = area.cell.rowSpan === 1 && node.rows[area.cell.row] === 'auto';
  return width || height ? { width, height } : undefined;
}

/** The areas of one grid and of the grids inside it, depth first. */
function resolveGrid(node: GridNode, box: WorldBox, context: Context): AreaLayout {
  const gap = node.gap * context.unit;
  const spans = gridSpans(node, box, gap, context);
  const absolute = (list: readonly TrackSpan[], origin: number) => list.map((span) => ({ start: origin + span.start, size: span.size }));
  const grid: ResolvedGrid = {
    owner: node.owner,
    box,
    columns: absolute(spans.columns, box.x),
    rows: absolute(spans.rows, box.y),
    cells: node.grid.cells,
    divider: node.divider,
    gap,
  };
  const parts = node.areas.map((area): AreaLayout => {
    const areaBox = {
      x: box.x + (spans.columns[area.cell.column]?.start ?? 0),
      y: box.y + (spans.rows[area.cell.row]?.start ?? 0),
      width: runLength(spans.columns, area.cell.column, area.cell.columnSpan),
      height: runLength(spans.rows, area.cell.row, area.cell.rowSpan),
    };
    const auto = area.split === undefined ? autoAxes(node, area) : undefined;
    const resolved: ResolvedArea = { name: area.name, role: area.role, level: area.level, ...(area.parent === undefined ? {} : { parent: area.parent }), box: areaBox, isLeaf: area.split === undefined, ...(auto ? { auto } : {}) };
    const inner = area.split === undefined ? { areas: [], grids: [], faults: [] } : resolveGrid(area.split, areaBox, context);
    return { areas: [resolved, ...inner.areas], grids: inner.grids, faults: inner.faults };
  });
  return {
    areas: parts.flatMap((part) => part.areas),
    grids: [grid, ...parts.flatMap((part) => part.grids)],
    faults: [...spans.faults, ...parts.flatMap((part) => part.faults)],
  };
}

/** Every area of the tree as a world box in the view, less the margin; lengths scaled by `unit` (D4). */
export function resolveAreas(tree: AreaTree, view: WorldBox, unit: number, needs: AreaNeed, where: string): AreaLayout {
  const margin = tree.margin * unit;
  const inner = {
    x: view.x + margin,
    y: view.y + margin,
    width: Math.max(0, view.width - 2 * margin),
    height: Math.max(0, view.height - 2 * margin),
  };
  return resolveGrid(tree.root, inner, { unit, needs, where });
}
