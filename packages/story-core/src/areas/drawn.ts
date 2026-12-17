import type { Element, ElementState, ToneRole } from '../types';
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
}

export const BACKDROP_DEFAULTS = { fill: 'neutral', strength: 0.12, corners: 24 } as const;
/** Width of a divider, design pixels (D4). */
export const DIVIDER_WIDTH = 4;
/** The grid of the view, in the ids of its dividers. */
const VIEW_OWNER = 'view';

/** The id of an area's backdrop; `version` counts the looks the area's backdrop had in the scene, from 1. */
export const backdropId = (area: string, version = 1): string => (version === 1 ? `${area}--area` : `${area}--area-${version}`);
export const dividerId = (owner: string | null, index: number): string => `${owner ?? VIEW_OWNER}--divider-${index}`;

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
  const parts: DrawnParts = { elements: [], states: {}, backdrops: {} };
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
  return { elements, states, backdrops };
}
