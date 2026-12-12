import type { ElementState } from '../../types';
import type { Box, Size } from '../arrange';
import { placeUnderHeadings } from '../place-headed';
import type { TrackPlan } from '../place-lead';
import { assertPercents, equal, trackCells, trackSizes, TRACK_GAP, type GeometryContext, type LayoutWords, type TrackRules } from '../place-tracks';
import type { PlaceBody } from '../place-types';
import type { LayoutGeometry, PlacedBody } from './types';

/**
 * Two columns, a heading over each, and a line between them. The left column is the first
 * of `columns`. Headings and items are placed as in `columns` with `headers`; the divider
 * stands in the middle of the gap, as high as the headings and the items together.
 */

/** Space between the two columns, in design pixels: room for the line. */
const GAP = 96;
/** Thickness of the divider, in design pixels. */
const DIVIDER_WIDTH = 4;
const SIDES = 2;
/** The band of the headings and the free space under it, in design pixels: as in `place-headed.ts`. */
const BAND = 84 + 24;
const WORDS: LayoutWords = { in: 'a comparison', advice: 'fewer items, wider columns or icons only' };
const RULES: TrackRules = { words: WORDS, isTiled: true, isStacked: () => true, gap: { across: GAP, down: TRACK_GAP } };

const plan = ({ columns = [], widths }: PlaceBody): TrackPlan => ({ columns: widths ?? equal(SIDES), rows: [1], slots: columns.map((ids, column) => ({ ids, column, row: 0 })) });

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

function place(body: PlaceBody, area: Box, context: GeometryContext): PlacedBody {
  const boxes = placeUnderHeadings(asColumns(body), plan(body), area, context, RULES);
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
  cells: (body, area: Size, unit) => trackCells(asColumns(body), plan(body), { width: area.width, height: area.height - BAND * unit }, unit, RULES),
};
