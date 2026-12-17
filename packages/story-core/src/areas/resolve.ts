import type { AreaNode, AreaTree, GridNode } from './parse';
import { trackSpans, type TrackSpan } from './tracks';
import type { ResolvedArea } from './types';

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

/** The column and row spans of a grid in a box (relative to the box), `auto` tracks from the leaves' needs. */
function gridSpans(node: GridNode, box: WorldBox, gap: number, context: Context): { columns: TrackSpan[]; rows: TrackSpan[]; faults: string[] } {
  const label = `${context.where}: ${node.owner === null ? 'areas' : `areas.split.${node.owner}`}`;
  const leaves = node.areas.filter((area) => area.split === undefined);
  const autoWidths = node.columns.map((track, c) =>
    track === 'auto' ? largestNeed(leaves.filter((leaf) => leaf.cell.column === c && leaf.cell.columnSpan === 1).map((leaf) => context.needs(leaf.name, 'width'))) : undefined,
  );
  const columns = trackSpans(node.columns, box.width, gap, autoWidths, label);
  const widthOf = (leaf: AreaNode) => runLength(columns.spans, leaf.cell.column, leaf.cell.columnSpan);
  const autoHeights = node.rows.map((track, r) =>
    track === 'auto' ? largestNeed(leaves.filter((leaf) => leaf.cell.row === r && leaf.cell.rowSpan === 1).map((leaf) => context.needs(leaf.name, 'height', widthOf(leaf)))) : undefined,
  );
  const rows = trackSpans(node.rows, box.height, gap, autoHeights, label);
  return { columns: columns.spans, rows: rows.spans, faults: [...columns.faults, ...rows.faults] };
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
    const resolved: ResolvedArea = { name: area.name, role: area.role, level: area.level, ...(area.parent === undefined ? {} : { parent: area.parent }), box: areaBox, isLeaf: area.split === undefined };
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
