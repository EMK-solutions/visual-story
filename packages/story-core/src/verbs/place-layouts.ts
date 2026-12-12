import type { ElementState } from '../types';
import type { Box, Size } from './arrange';
import { LAYOUT_GEOMETRY } from './geometry';
import type { PlacedBody } from './geometry/types';
import { headedCells, placeHeaded } from './place-headed';
import { LEADS } from './place-lead';
import { placeRing } from './place-ring';
import type { ItemSpec } from './place-size';
import { assertPercents, assertReadable, bodyIds, counted, groupScale, placeTracks, specOf, trackCells, type GeometryContext } from './place-tracks';
import type { GridCell, PlaceBody } from './place-types';
import { asTracks, namedCells, rulesOf, trackPlan, WORDS, type TrackLayout } from './track-plan';

export { bodyIds, isStrip, isWideTrack } from './place-tracks';

/**
 * Body geometry: one picture's items → boxes. Pure, and the same for the same input.
 * A layout with an entry in `LAYOUT_GEOMETRY` is drawn there, a body with `headers` in
 * `place-headed.ts`, the others here, as tracks (`place-tracks.ts`) or as the ring.
 */

const MAX_TRACKS = 4;

/** Which fields each layout reads (besides `layout`, `size`, `scale`, `inside` and `bigger`), and whether it needs `main`. */
export const LAYOUT_RULES: Readonly<Record<TrackLayout, { reads: readonly (keyof PlaceBody)[]; needsMain: boolean }>> = {
  center: { reads: ['items'], needsMain: false },
  row: { reads: ['items', 'widths'], needsMain: false },
  column: { reads: ['items', 'widths', 'heights'], needsMain: false },
  columns: { reads: ['columns', 'headers', 'widths'], needsMain: false },
  grid: { reads: ['items', 'rows', 'headers', 'widths', 'heights', 'gridColumns', 'at'], needsMain: false },
  sidebar: { reads: ['items', 'main', 'widths', 'connect', 'mainScale'], needsMain: true },
  ring: { reads: ['items', 'main', 'connect', 'mainScale'], needsMain: true },
};
const ALWAYS_READ: readonly (keyof PlaceBody)[] = ['layout', 'size', 'scale', 'inside', 'bigger'];

/** Throws when the layout does not read a field, or a field does not match the items. */
export function assertBody(body: PlaceBody): void {
  const { layout } = body;
  const geometry = LAYOUT_GEOMETRY[layout];
  if (geometry?.arrivesIn) geometry.assert?.(body);
  const rule = geometry ?? LAYOUT_RULES[layout as TrackLayout];
  for (const field of Object.keys(body) as (keyof PlaceBody)[]) {
    if (body[field] === undefined || rule.reads.includes(field) || ALWAYS_READ.includes(field)) continue;
    throw new Error(`"place": the layout "${layout}" does not read "${field}"; it reads ${rule.reads.map((name) => `"${name}"`).join(', ')}`);
  }
  if (rule.needsMain && !body.main) throw new Error(`"place": the layout "${layout}" needs a "main" element`);
  if (body.size !== undefined && body.scale !== undefined) throw new Error('"place": give "size" or "scale", not both');
  if (body.items && body.rows) throw new Error('"place": give a grid "items" or "rows", not both');
  const { items } = bodyIds(body);
  if (body.bigger !== undefined && body.bigger !== body.main && !items.includes(body.bigger)) throw new Error(`"place": "${body.bigger}" in "bigger" is not in the body`);
  if (items.length === 0) throw new Error(`"place": the layout "${layout}" needs at least one item`);
  if (layout === 'center' && items.length !== 1) throw new Error(`"place": the layout "center" takes exactly one item, not ${items.length}`);
  if (layout === 'ring' && items.length === 1) throw new Error('"place": the layout "ring" needs at least two items; use "sidebar" for one');
  if (geometry) geometry.assert?.(body);
  else assertTracks(body, items);
}

function assertTracks(body: PlaceBody, items: readonly string[]): void {
  if (body.columns && body.columns.length > MAX_TRACKS) throw new Error(`"place": "columns" holds 1 to ${MAX_TRACKS} columns, not ${body.columns.length}`);
  const asked = body.gridColumns;
  if (asked !== undefined && (!Number.isInteger(asked) || asked < 1 || asked > MAX_TRACKS)) throw new Error(`"place": "gridColumns" is 1 to ${MAX_TRACKS}, not ${asked}`);
  if (body.at) assertCells(body, body.at, items);
  const longest = Math.max(0, ...(body.rows ?? []).map((row) => row.length));
  if (asked !== undefined && longest > asked) throw new Error(`"place": a row of ${longest} items does not fit "gridColumns": ${asked}`);
  // The tracks the items ask for, whatever the percentages say.
  const { columns, rows } = trackPlan({ ...asTracks(body), widths: undefined, ...(body.layout === 'grid' ? { heights: undefined } : {}) });
  // The list of a column, and the side that stays empty.
  assertPercents('widths', body.widths, body.layout === 'column' ? 2 : columns.length);
  assertHeaders(body);
  assertPercents('heights', body.heights, rows.length);
}

/** One header for each column, or for each row of a grid. */
function assertHeaders({ layout, headers, columns, rows }: PlaceBody): void {
  if (!headers) return;
  if (layout === 'grid' && !rows) throw new Error('"place": the "headers" of a grid name its "rows"; give the items as "rows"');
  const [word, count] = layout === 'grid' ? ['row', rows?.length] : ['column', columns?.length];
  if (headers.length !== count) throw new Error(`"place": "headers" has ${headers.length} values for ${count ?? 0} ${word}s; give one per ${word}`);
}

function assertCells(body: PlaceBody, at: Readonly<Record<string, GridCell>>, items: readonly string[]): void {
  const other = body.gridColumns !== undefined ? 'gridColumns' : body.rows ? 'rows' : undefined;
  if (other) throw new Error(`"place": "at" sets the grid itself; remove "${other}"`);
  const taken = new Map<GridCell, string>();
  for (const [id, cell] of Object.entries(at)) {
    if (!items.includes(id)) throw new Error(`"place": "${id}" in "at" is not in "items"`);
    const before = taken.get(cell);
    if (before) throw new Error(`"place": "${before}" and "${id}" are both in the cell "${cell}"`);
    taken.set(cell, id);
  }
  const cells = namedCells(at).length;
  if (items.length > cells) throw new Error(`"place": ${items.length} items do not fit in the ${cells} cells of this grid; name a middle cell for 3×3, or use fewer items`);
}

/**
 * Boxes for every element of the body inside `area`, and the lines between them.
 * `textLimit`: the font size of the title; with a `size`, no label below it is larger.
 */
export function placeBody(body: PlaceBody, area: Box, specs: Readonly<Record<string, ItemSpec>>, unit: number, textLimit = Infinity): PlacedBody {
  assertBody(body);
  const placeWith = (factor: number): PlacedBody => placeAt(body, area, { specs, unit, textLimit, factor });
  return body.bigger === undefined ? placeWith(1) : ledBody(placeWith, specOf(specs, body.bigger).name);
}

function placeAt(body: PlaceBody, area: Box, context: GeometryContext): PlacedBody {
  const geometry = LAYOUT_GEOMETRY[body.layout];
  if (geometry) return geometry.place(body, area, context);
  if (body.headers) return placeHeaded(body, area, context);
  const { main, items } = bodyIds(body);
  const connect = body.connect ?? body.layout === 'ring';
  const links = main && connect ? items.map((to) => ({ from: main, to, arrow: 'end' as const })) : [];
  const own = asTracks(body);
  return { boxes: body.layout === 'ring' ? ringBoxes(body, area, context) : placeTracks(body, trackPlan(own), area, context, rulesOf(own)), links };
}

/** The boxes with one item as much larger as the others can still be read. */
function ledBody(placeWith: (factor: number) => PlacedBody, name: string): PlacedBody {
  for (const factor of LEADS) {
    try {
      return placeWith(factor);
    } catch {
      // The peers are too small to read; the next one leaves them more room.
    }
  }
  throw new Error(`"place": no room to make "${name}" bigger than the others; leave out "bigger", or use fewer items`);
}

/** The room of every item on its own: its cell, or its share of a stack. With `bigger`, as if no item were larger. */
export function cellSizes(body: PlaceBody, area: Size, unit: number): Record<string, Size> {
  const geometry = LAYOUT_GEOMETRY[body.layout];
  if (geometry) return geometry.cells(body, area, unit);
  if (body.headers) return headedCells(body, area, unit);
  const own = asTracks(body);
  return trackCells(body, trackPlan(own), area, unit, rulesOf(own));
}

/** The hub and the items around it. */
function ringBoxes(body: PlaceBody, area: Box, { specs, unit, textLimit, factor }: GeometryContext): Record<string, ElementState> {
  const { main = '', items } = bodyIds(body);
  const boxes = placeRing(main, items, area, specs, {
    unit,
    itemScale: (fit) => groupScale(body, items, fit, specs, { textLimit, isTiled: false }),
    ...(body.size !== undefined ? { isProminent: true, textLimit } : {}),
    ...(body.mainScale !== undefined ? { hubScale: body.mainScale } : {}),
    ...(body.bigger !== undefined ? { lead: { id: body.bigger, by: factor } } : {}),
  });
  if (!boxes) throw new Error(`"place": ${counted(items.length)} in ${WORDS.ring.in} around "${specOf(specs, main).name}". Use ${WORDS.ring.advice}`);
  const scales = Object.fromEntries(Object.entries(boxes).map(([id, box]) => [id, box.width / specOf(specs, id).size.width]));
  assertReadable(WORDS.ring, items.length, scales, specs);
  return boxes;
}
