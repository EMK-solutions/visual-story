import type { TrackPlan } from './place-lead';
import { bodyIds, equal, type LayoutWords, type TrackRules } from './place-tracks';
import type { GeometryLayout, GridCell, PlaceBody, PlaceLayout } from './place-types';

/**
 * The tracks of the layouts without a geometry of their own: how many columns and rows,
 * and which items stand in which cell. Apart from `place-layouts.ts`, so that
 * `place-headed.ts` and the geometry files can use it too.
 */

/** The layouts that are drawn as tracks, or as the ring. */
export type TrackLayout = Exclude<PlaceLayout, GeometryLayout>;

const SIDEBAR_WIDTHS: readonly number[] = [25, 75];

/** Layouts whose items fill cells of their own. A layout with a geometry says so itself. */
const TILE_LAYOUTS: ReadonlySet<PlaceLayout> = new Set<PlaceLayout>(['row', 'grid', 'columns']);

/** How messages name a layout, and what they advise when it is too small for its items. */
export const WORDS: Readonly<Record<TrackLayout, LayoutWords>> = {
  center: { in: 'the center', advice: 'a shorter text' },
  row: { in: 'a row', advice: 'a grid or a column, or fewer items' },
  column: { in: 'a column', advice: 'a grid or columns, or fewer items' },
  columns: { in: 'columns', advice: 'fewer items, wider columns or icons only' },
  grid: { in: 'a grid', advice: 'fewer items, wider columns or icons only' },
  sidebar: { in: 'a sidebar', advice: 'fewer items or icons only' },
  ring: { in: 'a ring', advice: 'fewer items or icons only' },
};

const CORNERS: readonly GridCell[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
const CELLS: readonly GridCell[] = ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'];

/** Only for a body whose layout has no geometry. */
export const asTracks = (body: PlaceBody): PlaceBody & { layout: TrackLayout } => body as PlaceBody & { layout: TrackLayout };

export function rulesOf({ layout }: { layout: TrackLayout }): TrackRules {
  return {
    words: WORDS[layout],
    isTiled: TILE_LAYOUTS.has(layout),
    ...(layout === 'row' ? { isRow: true as const } : {}),
    isStacked: (slot) => layout === 'column' || layout === 'columns' || (layout === 'sidebar' && slot.column === 1),
  };
}

/** The tracks of a body and what stands in each cell, before `bigger` gives one more room. */
export function trackPlan(body: PlaceBody & { layout: TrackLayout }): TrackPlan {
  const { main, items } = bodyIds(body);
  switch (body.layout) {
    case 'row':
      return { columns: body.widths ?? equal(items.length), rows: [1], slots: items.map((id, column) => ({ ids: [id], column, row: 0 })) };
    case 'column':
      // With `widths` the list has the first share; the second stays empty.
      if (!body.heights) return { columns: body.widths ?? [1], rows: [1], slots: [{ ids: items, column: 0, row: 0 }] };
      return { columns: body.widths ?? [1], rows: items.length === body.heights.length ? body.heights : equal(items.length), slots: items.map((id, row) => ({ ids: [id], column: 0, row })) };
    case 'columns': {
      const columns = body.columns ?? [];
      return { columns: body.widths ?? equal(columns.length), rows: [1], slots: columns.map((ids, column) => ({ ids, column, row: 0 })) };
    }
    case 'grid':
      return gridPlan(body, items);
    case 'sidebar':
      return { columns: body.widths ?? SIDEBAR_WIDTHS, rows: [1], slots: [{ ids: main ? [main] : [], column: 0, row: 0 }, { ids: items, column: 1, row: 0 }] };
    case 'center':
    case 'ring':
      return { columns: [1], rows: [1], slots: [{ ids: items, column: 0, row: 0 }] };
  }
}

/** Columns a grid gets when the picture does not say. */
function columnsFor(count: number): number {
  if (count <= 3) return count;
  if (count === 4) return 2;
  return count <= 6 ? 3 : 4;
}

function gridPlan(body: PlaceBody, items: readonly string[]): TrackPlan {
  if (body.at) return cellPlan(body, body.at, items);
  const given = body.rows ?? [];
  const count = body.gridColumns ?? (body.rows ? Math.max(1, ...given.map((row) => row.length)) : columnsFor(items.length));
  // Rows of different lengths each share out the whole width, so a short one is centred and has room for larger items.
  const isUneven = !body.widths && body.gridColumns === undefined && given.some((row) => row.length !== given[0]?.length);
  const slots = body.rows
    ? given.flatMap((row, index) => row.map((id, column) => ({ ids: [id], column, row: index, ...(isUneven ? { own: equal(row.length) } : {}) })))
    : items.map((id, index) => ({ ids: [id], column: index % count, row: Math.floor(index / count) }));
  const rows = body.rows ? given.length : Math.ceil(items.length / count);
  return { columns: body.widths ?? equal(count), rows: body.heights ?? equal(rows), slots };
}

/** The named cells a grid with `at` has, in reading order. */
export function namedCells(at: Readonly<Record<string, GridCell>>): readonly GridCell[] {
  return Object.values(at).every((cell) => CORNERS.includes(cell)) ? CORNERS : CELLS;
}

function cellPlan(body: PlaceBody, at: Readonly<Record<string, GridCell>>, items: readonly string[]): TrackPlan {
  const cells = namedCells(at);
  const side = Math.sqrt(cells.length);
  const taken = new Set(Object.values(at));
  const free = cells.filter((cell) => !taken.has(cell));
  const unplaced = items.filter((id) => !at[id]);
  const slots = items.map((id) => {
    const index = cells.indexOf(at[id] ?? (free[unplaced.indexOf(id)] as GridCell));
    return { ids: [id], column: index % side, row: Math.floor(index / side) };
  });
  return { columns: body.widths ?? equal(side), rows: body.heights ?? equal(side), slots };
}
