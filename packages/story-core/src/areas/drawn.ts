import type { Element, ElementState, ToneRole } from '../types';
import type { DiagramLine } from './diagram';
import type { AreaTree } from './parse';
import type { AreaLayout, ResolvedGrid } from './resolve';
import type { AreaShow } from './types';

/**
 * Elements the engine adds for a picture's areas (D12): a backdrop (`plate`) behind each area its `show`
 * names, and a thin line in each column gap of a grid with `divider`, where the areas on its two sides
 * differ. Their ids end in `--area` and `--divider-<n>`, like the engine's other ids (`--step-`, `--slot-`).
 * A backdrop that a later picture shows with another look gets the next id (`<area>--area-2`, …), so the old
 * one leaves and the new one enters; the same look keeps its id.
 */

export interface DrawnParts {
  elements: Element[];
  states: Record<string, ElementState>;
  /** The id of each shown area's backdrop, by area name. */
  backdrops: Record<string, string>;
  /** The lines of the picture's diagrams, by id: the elements they join (P5.1). */
  lines: Record<string, { fromId: string; toId: string }>;
}

/** The state of a diagram's line: connectors take their ends from the elements they join (F3). */
export const LINE_STATE: ElementState = { x: 0, y: 0, width: 0, height: 0, opacity: 1, draw: 1 };

export const BACKDROP_DEFAULTS = { fill: 'neutral', strength: 0.12, corners: 24 } as const;
/** Width of a divider, design pixels (D4). */
export const DIVIDER_WIDTH = 4;
/** The grid of the view, in the ids of its dividers. */
export const VIEW_OWNER = 'view';

/** The id of an area's backdrop; `version` counts the looks the area's backdrop had in the scene, from 1. */
export const backdropId = (area: string, version = 1): string => (version === 1 ? `${area}--area` : `${area}--area-${version}`);
/** Whether an id is one the engine gives a backdrop. */
export const isBackdropId = (id: string): boolean => /--area(?:-\d+)?$/.test(id);
export const dividerId = (owner: string | null, index: number): string => `${owner ?? VIEW_OWNER}--divider-${index}`;
/** Whether an id is one the engine gives a divider. */
export const isDividerId = (id: string): boolean => /--divider-\d+$/.test(id);

const lookOf = (element: Element): string => JSON.stringify([element.tone, element.look]);

/** The first id of the area's backdrop that is free or already has this look in `earlier`. */
function versioned(name: string, element: Element, earlier: ReadonlyMap<string, Element>): Element {
  for (let version = 1; ; version += 1) {
    const id = backdropId(name, version);
    const known = earlier.get(id);
    if (known === undefined || lookOf(known) === lookOf(element)) return { ...element, id };
  }
}

function backdrop(name: string, entry: Exclude<AreaShow, false>, earlier: ReadonlyMap<string, Element>): Element {
  const fill: ToneRole = entry.fill ?? BACKDROP_DEFAULTS.fill;
  const look = { surface: 'flat', shadow: 'none', corners: entry.corners ?? BACKDROP_DEFAULTS.corners, fill: { tone: fill, strength: entry.strength ?? BACKDROP_DEFAULTS.strength } } as const;
  return versioned(name, { id: backdropId(name), tone: fill, content: { kind: 'plate' }, look }, earlier);
}

/** Runs of consecutive rows where the cells on the two sides of the gap after column `column` are named and differ. */
function runsAt(cells: ReadonlyArray<ReadonlyArray<string | null>>, column: number): Array<{ first: number; last: number }> {
  const runs: Array<{ first: number; last: number }> = [];
  cells.forEach((row, index) => {
    const left = row[column];
    const right = row[column + 1];
    if (left === null || left === undefined || right === null || right === undefined || left === right) return;
    const open = runs[runs.length - 1];
    if (open !== undefined && open.last === index - 1) runs[runs.length - 1] = { ...open, last: index };
    else runs.push({ first: index, last: index });
  });
  return runs;
}

/** The dividers of one grid, numbered from 1, gap by gap, top to bottom. */
function dividers(grid: ResolvedGrid, unit: number): DrawnParts {
  const parts: DrawnParts = { elements: [], states: {}, backdrops: {}, lines: {} };
  if (!grid.divider) return parts;
  const width = DIVIDER_WIDTH * unit;
  const lines = grid.columns.slice(0, -1).flatMap((left, column) => {
    const right = grid.columns[column + 1];
    if (right === undefined) return [];
    const middle = (left.start + left.size + right.start) / 2;
    return runsAt(grid.cells, column).map(({ first, last }) => {
      const top = grid.rows[first]?.start ?? 0;
      const lastRow = grid.rows[last];
      const bottom = lastRow === undefined ? top : lastRow.start + lastRow.size;
      return { x: middle - width / 2, y: top, width, height: bottom - top, opacity: 1 };
    });
  });
  lines.forEach((state, index) => {
    const id = dividerId(grid.owner, index + 1);
    parts.elements.push({ id, tone: 'neutral', content: { kind: 'shape', shape: 'line' } });
    parts.states[id] = state;
  });
  return parts;
}

/** The backdrops of the shown areas and the dividers of the grids, with their states in this picture. `earlier`: what the engine drew for the scene's pictures before, by id. */
export function drawnParts(
  tree: AreaTree,
  layout: AreaLayout,
  show: Readonly<Record<string, AreaShow>>,
  unit: number,
  earlier: ReadonlyMap<string, Element> = new Map(),
): DrawnParts {
  const elements: Element[] = [];
  const states: Record<string, ElementState> = {};
  const backdrops: Record<string, string> = {};
  for (const area of layout.areas) {
    const entry = show[area.name];
    if (entry === undefined || entry === false || !tree.byName.has(area.name)) continue;
    const element = backdrop(area.name, entry, earlier);
    elements.push(element);
    states[element.id] = { ...area.box, opacity: 1 };
    backdrops[area.name] = element.id;
  }
  for (const grid of layout.grids) {
    const parts = dividers(grid, unit);
    elements.push(...parts.elements);
    Object.assign(states, parts.states);
  }
  return { elements, states, backdrops, lines: {} };
}

/** F3: a connector element per line of the picture's diagrams, tone `neutral`, drawn in full. */
export function withLines(parts: DrawnParts, lines: readonly DiagramLine[]): DrawnParts {
  if (lines.length === 0) return parts;
  const elements: Element[] = lines.map(({ id, fromId, toId, arrow, route }) => ({ id, tone: 'neutral', content: { kind: 'connector', fromId, toId, arrow, ...(route ? { route } : {}) } }));
  return {
    elements: [...parts.elements, ...elements],
    states: { ...parts.states, ...Object.fromEntries(lines.map((line) => [line.id, { ...LINE_STATE }])) },
    backdrops: parts.backdrops,
    lines: { ...parts.lines, ...Object.fromEntries(lines.map(({ id, fromId, toId }) => [id, { fromId, toId }])) },
  };
}
