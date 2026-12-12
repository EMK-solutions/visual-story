import type { ElementState } from '../../types';
import type { Box, Size } from '../arrange';
import { placeUnderHeadings } from '../place-headed';
import { LEADS, type TrackPlan } from '../place-lead';
import { assertPercents, equal, trackCells, trackSizes, TRACK_GAP, type GeometryContext, type LayoutWords, type TrackRules } from '../place-tracks';
import type { PlaceBody } from '../place-types';
import type { LayoutGeometry, PlacedBody } from './types';

/**
 * Two columns, a heading over each, and a line between them. The left column is the first
 * of `columns`. Headings and items are placed as in `columns` with `headers`; the divider
 * stands in the middle of the gap, as high as the headings and the items together. The
 * items start right under the headings, and both columns keep their width with `bigger`,
 * so the divider stays where it is and no item comes near it.
 */

/** Space between the two columns, in design pixels: room for the line. */
const GAP = 96;
/** Thickness of the divider, in design pixels. */
const DIVIDER_WIDTH = 4;
const SIDES = 2;
/** The band of the headings and the free space under it, in design pixels: as in `place-headed.ts`. */
const BAND = 84 + 24;
const WORDS: LayoutWords = { in: 'a comparison', advice: 'fewer items, wider columns or icons only' };
const RULES: TrackRules = { words: WORDS, isTiled: true, isStacked: () => true, isOneScale: true, gap: { across: GAP, down: TRACK_GAP } };

const plan = ({ columns = [], widths }: PlaceBody): TrackPlan => ({ columns: widths ?? equal(SIDES), rows: [1], slots: columns.map((ids, column) => ({ ids, column, row: 0 })), isFixed: true });

/** The stacks of both columns start at one height and share their rhythm, as in `columns`. */
const asColumns = (body: PlaceBody): PlaceBody => ({ ...body, layout: 'columns' });

/** The divider: in the middle of the gap, from the top of the headings to the foot of the lowest item. */
function dividerBox(body: PlaceBody, area: Box, boxes: Readonly<Record<string, ElementState>>, unit: number): Record<string, ElementState> {
  if (body.divider === undefined) return {};
  const [first = 0, second = 0] = trackSizes(plan(body).columns, area.width, GAP * unit);
  const width = DIVIDER_WIDTH * unit;
  const foot = Math.max(area.y, ...(body.columns ?? []).flat().map((id) => (boxes[id]?.y ?? 0) + (boxes[id]?.height ?? 0)));
  const middle = area.x + first + (area.width - first - second) / 2;
  return { [body.divider]: { x: middle - width / 2, y: area.y, width, height: foot - area.y, opacity: 1 } };
}

/** The items moved up to the headings: a short column stands in the middle of its room otherwise, far below them. */
function underHeadings(body: PlaceBody, area: Box, boxes: Readonly<Record<string, ElementState>>, unit: number): Record<string, ElementState> {
  const items = new Set((body.columns ?? []).flat());
  const free = Math.min(...[...items].map((id) => boxes[id]?.y ?? Infinity)) - area.y - BAND * unit;
  return Object.fromEntries(Object.entries(boxes).map(([id, box]) => [id, items.has(id) ? { ...box, y: box.y - free } : box]));
}

/** The room of every item. The cards across from the item of `bigger` are not wider than those beside it, unless their column is: with equal columns all have one shape. */
function cells(body: PlaceBody, area: Size, unit: number): Record<string, Size> {
  const room = { width: area.width, height: area.height - BAND * unit };
  const own = trackCells(asColumns(body), plan(body), room, unit, RULES);
  if (body.bigger === undefined) return own;
  const plain = trackCells(asColumns({ ...body, bigger: undefined }), plan(body), room, unit, RULES);
  const beside = own[body.bigger]?.width ?? 0;
  const widthOf = (id: string): number => Math.min(own[id]?.width ?? 0, Math.max(beside, (plain[id]?.width ?? 0) / (LEADS[0] ?? 1)));
  return Object.fromEntries(Object.entries(own).map(([id, { height }]) => [id, { width: widthOf(id), height }]));
}

function place(body: PlaceBody, area: Box, context: GeometryContext): PlacedBody {
  const boxes = underHeadings(body, area, placeUnderHeadings(asColumns(body), plan(body), area, context, RULES), context.unit);
  return { boxes: { ...boxes, ...dividerBox(body, area, boxes, context.unit) }, links: [] };
}

export const COMPARE: LayoutGeometry = {
  reads: ['columns', 'headers', 'widths', 'divider'],
  needsMain: false,
  words: WORDS,
  assert(body) {
    if (body.columns?.length !== SIDES) throw new Error('"place": compare has two columns; use columns with headers for three');
    if (body.headers?.length !== SIDES) throw new Error('"place": compare needs two headers, like headers: Before, After');
    assertPercents('widths', body.widths, SIDES);
  },
  place,
  cells,
};
