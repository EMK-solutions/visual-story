import { areaRoleOf } from './roles';
import { gridOf, type AreaTemplateName } from './templates';
import { AREA_LIMITS, AREA_NAME, type AreaGridSpec, type AreaRole, type AreaShow, type AreasSpec, type AreaTrack } from './types';

/** From the `areas` a picture writes to the tree of its areas: names to cells, splits to levels, every rule checked. */

/** Space between the view's edge and the areas, and between tracks, when a picture gives none (design pixels, D4). */
export const AREA_DEFAULTS = { margin: 80, gap: 40 } as const;

const EMPTY_CELL = '.';

/** 0-based cell of an area in its grid. */
export interface GridCell {
  column: number;
  row: number;
  columnSpan: number;
  rowSpan: number;
}

export interface ParsedGrid {
  columnCount: number;
  rowCount: number;
  /** Name per cell, `null` for `.`. */
  cells: Array<Array<string | null>>;
  spans: ReadonlyMap<string, GridCell>;
  /** Names in order of first appearance, row by row. */
  order: string[];
}

/** The cells a name covers, when they form one filled rectangle. */
function spanOf(cells: ReadonlyArray<ReadonlyArray<string | null>>, name: string): GridCell | null {
  const found = cells.flatMap((row, r) => row.flatMap((cell, c) => (cell === name ? [{ r, c }] : [])));
  const rows = found.map((each) => each.r);
  const columns = found.map((each) => each.c);
  const cell = { row: Math.min(...rows), column: Math.min(...columns), rowSpan: Math.max(...rows) - Math.min(...rows) + 1, columnSpan: Math.max(...columns) - Math.min(...columns) + 1 };
  return cell.rowSpan * cell.columnSpan === found.length ? cell : null;
}

/** Rows of names to the cells each name covers. */
export function parseGrid(rows: readonly (readonly string[])[], where: string): { grid: ParsedGrid | null; faults: string[] } {
  const faults: string[] = [];
  const width = rows[0]?.length ?? 0;
  rows.forEach((row, r) => {
    if (row.length !== width) faults.push(`${where}: every row of the template needs the same number of names; row ${r + 1} has ${row.length}, row 1 has ${width}.`);
  });
  const cells = rows.map((row) => row.map((name) => (name === EMPTY_CELL ? null : name)));
  const order = [...new Set(cells.flat().filter((name): name is string => name !== null))];
  if (order.length === 0) faults.push(`${where}: the template names no area.`);
  const spans = new Map<string, GridCell>();
  for (const name of order) {
    if (!AREA_NAME.test(name) || name.length > AREA_LIMITS.nameLength) {
      faults.push(`${where}: "${name}" is not an area name: lower case letters, digits and "-" (aside-l).`);
      continue;
    }
    const span = spanOf(cells, name);
    if (span === null) faults.push(`${where}: the area "${name}" is not a rectangle; its cells must form one block.`);
    else spans.set(name, span);
  }
  if (faults.length > 0) return { grid: null, faults };
  return { grid: { columnCount: width, rowCount: rows.length, cells, spans, order }, faults };
}

export interface AreaNode {
  name: string;
  role: AreaRole;
  level: 1 | 2 | 3;
  parent?: string;
  cell: GridCell;
  /** Present when the area is split into areas. */
  split?: GridNode;
}

export interface GridNode {
  /** The split area's name; `null` for the view. */
  owner: string | null;
  /** Level of the areas in it. */
  level: 1 | 2 | 3;
  grid: ParsedGrid;
  columns: AreaTrack[];
  rows: AreaTrack[];
  /** Design pixels (D4). */
  gap: number;
  divider: boolean;
  areas: AreaNode[];
}

export interface AreaTree {
  root: GridNode;
  byName: ReadonlyMap<string, AreaNode>;
  /** Leaves in tree order (depth first, template order). */
  leaves: AreaNode[];
  /** Design pixels (D4). */
  margin: number;
  template?: AreaTemplateName;
  roles: Readonly<Record<string, AreaRole>>;
  show: Readonly<Record<string, AreaShow>>;
}

/** What one walk of the tree collects. */
interface Walk {
  spec: AreasSpec;
  where: string;
  byName: Map<string, AreaNode>;
  leaves: AreaNode[];
  faults: string[];
  /** The view's template, when it names one. */
  template?: AreaTemplateName;
}

const nextLevel = (level: 1 | 2 | 3): 2 | 3 | null => (level === 1 ? 2 : level === 2 ? 3 : null);

/** The grid of the view (owner `null`) or of a split area, with the areas in it and their splits. */
function gridNode(gridSpec: AreaGridSpec, owner: string | null, level: 1 | 2 | 3, walk: Walk): GridNode | null {
  const label = `${walk.where}: ${owner === null ? 'areas' : `areas.split.${owner}`}`;
  const expanded = gridOf(gridSpec, walk.spec.roles, label, owner === null);
  walk.faults.push(...expanded.faults);
  if (expanded.faults.length > 0) return null;
  if (owner === null && expanded.template !== undefined) walk.template = expanded.template;
  const { grid, faults } = parseGrid(expanded.rows, label);
  walk.faults.push(...faults);
  if (grid === null) return null;
  const areas = grid.order.flatMap((name) => {
    const cell = grid.spans.get(name);
    return cell === undefined ? [] : [areaNode(name, cell, owner, level, walk)];
  });
  const gap = gridSpec.gap ?? AREA_DEFAULTS.gap;
  return { owner, level, grid, columns: expanded.columns, rows: expanded.rowTracks, gap, divider: expanded.divider, areas };
}

/** One area: its role, and its own grid when the picture splits it. */
function areaNode(name: string, cell: GridCell, owner: string | null, level: 1 | 2 | 3, walk: Walk): AreaNode {
  if (walk.byName.has(name)) walk.faults.push(`${walk.where}: the area "${name}" is named twice; area names are unique in a picture.`);
  const node: AreaNode = { name, role: areaRoleOf(name, walk.spec.roles), level, ...(owner === null ? {} : { parent: owner }), cell };
  walk.byName.set(name, node);
  const splitSpec = walk.spec.split?.[name];
  if (splitSpec === undefined) {
    walk.leaves.push(node);
    return node;
  }
  const inner = nextLevel(level);
  if (inner === null) {
    walk.faults.push(`${walk.where}: the area "${name}" is at level ${AREA_LIMITS.levels} and cannot be split; areas nest at most ${AREA_LIMITS.levels} levels.`);
    return node;
  }
  const split = gridNode(splitSpec, name, inner, walk);
  if (split === null) return node;
  const splitNode = { ...node, split };
  walk.byName.set(name, splitNode);
  return splitNode;
}

/** Keys of `split`, `roles` and `show` that name no area. */
function unknownKeys(spec: AreasSpec, names: ReadonlyMap<string, AreaNode>, where: string): string[] {
  const fields = { split: spec.split, roles: spec.roles, show: spec.show };
  return Object.entries(fields).flatMap(([field, record]) =>
    Object.keys(record ?? {})
      .filter((key) => !names.has(key))
      .map((key) => `${where}: areas.${field}.${key} names no area of the picture.`),
  );
}

/** The area tree of a picture, checked. */
export function areaTree(spec: AreasSpec, where: string): { tree: AreaTree | null; faults: string[] } {
  const walk: Walk = { spec, where, byName: new Map(), leaves: [], faults: [] };
  const root = gridNode(spec, null, 1, walk);
  if (root === null) return { tree: null, faults: walk.faults };
  walk.faults.push(...unknownKeys(spec, walk.byName, where));
  if (walk.leaves.length > AREA_LIMITS.leaves) walk.faults.push(`${where}: the picture has ${walk.leaves.length} leaf areas; at most ${AREA_LIMITS.leaves}.`);
  if (walk.faults.length > 0) return { tree: null, faults: walk.faults };
  const roles = Object.fromEntries([...walk.byName.values()].map((node) => [node.name, node.role]));
  const { template } = walk;
  const tree: AreaTree = {
    root,
    byName: walk.byName,
    leaves: walk.leaves,
    margin: spec.margin ?? AREA_DEFAULTS.margin,
    ...(template === undefined ? {} : { template }),
    roles,
    show: spec.show ?? {},
  };
  return { tree, faults: [] };
}
