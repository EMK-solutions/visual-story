import type { ElementState } from '../types';
import type { Box, Size } from './arrange';
import type { PlacedBody } from './geometry/types';
import { lineEms } from './letters';
import { ledPlan, type TrackPlan } from './place-lead';
import { placeTracks, specOf, trackCells, trackSizes, TRACK_GAP, type GeometryContext, type TrackRules } from './place-tracks';
import type { PlaceBody } from './place-types';
import { asTracks, rulesOf, trackPlan } from './track-plan';

/**
 * Columns with a heading each, in a band over them, or the rows of a grid with one each,
 * in a strip on their left (`headers`). The items have the rest of the room. The headings
 * share one size, and stay where they are when a column gets another item.
 */

/** The band over the columns, and the free space under it, in design pixels. */
const BAND = { height: 84, gap: 24 } as const;
/** The strip beside the rows, as a share of the width, and the free space after it, in design pixels. */
const STRIP = { share: 0.2, gap: 24 } as const;
/** Type size of a heading, in design pixels: at most, and as a share of the title's. */
const LARGEST_HEADING = 48;
const UNDER_TITLE = 0.9;

/** The headings stand over columns, else beside rows. */
const isOver = ({ rows }: PlaceBody): boolean => rows === undefined;

/** The room the headings leave. */
function itemArea(body: PlaceBody, { x, y, width, height }: Box, unit: number): Box {
  const band = (BAND.height + BAND.gap) * unit;
  const strip = width * STRIP.share + STRIP.gap * unit;
  return isOver(body) ? { x, y: y + band, width, height: height - band } : { x: x + strip, y, width: width - strip, height };
}

/** The room of every heading: over its column, or in the strip beside its row. */
function headingCells(body: PlaceBody, plan: TrackPlan, area: Box, { unit, factor }: GeometryContext, rules: TrackRules): Box[] {
  const items = itemArea(body, area, unit);
  const { columns, rows } = ledPlan(plan, body, factor);
  const gap = (isOver(body) ? rules.gap?.across : rules.gap?.down) ?? TRACK_GAP;
  const sizes = isOver(body) ? trackSizes(columns, items.width, gap * unit) : trackSizes(rows, items.height, gap * unit);
  const starts = sizes.map((_, index) => sizes.slice(0, index).reduce((sum, size) => sum + size + gap * unit, 0));
  return sizes.map((size, index) =>
    isOver(body)
      ? { x: items.x + (starts[index] ?? 0), y: area.y, width: size, height: BAND.height * unit }
      : { x: area.x, y: items.y + (starts[index] ?? 0), width: area.width * STRIP.share, height: size },
  );
}

/** One scale for all: as large as the tightest cell allows, and smaller than the title. */
function headingScale(body: PlaceBody, headers: readonly string[], cells: readonly Box[], { specs, unit, textLimit }: GeometryContext): number {
  const fits = headers.map((id, index) => {
    const { size, font = LARGEST_HEADING * unit } = specOf(specs, id);
    const cell = cells[index] ?? { width: 0, height: 0 };
    return Math.min(cell.width / size.width, cell.height / size.height, (LARGEST_HEADING * unit) / font, (UNDER_TITLE * textLimit) / font);
  });
  const scale = Math.min(...fits);
  const tight = headers[fits.indexOf(scale)] as string;
  const { min, name } = specOf(specs, tight);
  if (scale < min) throw new Error(`"place": the header "${name}" does not fit ${isOver(body) ? 'over its column' : 'beside its row'}; use a shorter one`);
  return scale;
}

/**
 * The boxes of the headings and of the items, for a layout that says its own tracks.
 * `body.headers` is set, one for each column or row of `plan`.
 */
export function placeUnderHeadings(body: PlaceBody, plan: TrackPlan, area: Box, context: GeometryContext, rules: TrackRules): Record<string, ElementState> {
  const { headers = [] } = body;
  const cells = headingCells(body, plan, area, context, rules);
  const scale = headingScale(body, headers, cells, context);
  const headings = headers.map((id, index): [string, ElementState] => {
    const cell = cells[index] as Box;
    const { size, name, font } = specOf(context.specs, id);
    const [width, height] = [size.width * scale, size.height * scale];
    // The player centres a text in its box, which is a little wider than the words: beside rows the words start in one line.
    const inset = font === undefined ? 0 : Math.max(0, width - lineEms(name) * font * scale) / 2;
    return [id, { x: isOver(body) ? cell.x + (cell.width - width) / 2 : cell.x - inset, y: cell.y + (cell.height - height) / 2, width, height, opacity: 1 }];
  });
  return { ...Object.fromEntries(headings), ...placeTracks(body, plan, itemArea(body, area, context.unit), context, rules) };
}

/** The boxes of the headers and the items. `body.headers` is set. */
export function placeHeaded(body: PlaceBody, area: Box, context: GeometryContext): PlacedBody {
  const own = asTracks(body);
  return { boxes: placeUnderHeadings(body, trackPlan(own), area, context, rulesOf(own)), links: [] };
}

/** The room of every item beside the headers. */
export function headedCells(body: PlaceBody, area: Size, unit: number): Record<string, Size> {
  const own = asTracks(body);
  return trackCells(body, trackPlan(own), itemArea(body, { x: 0, y: 0, ...area }, unit), unit, rulesOf(own));
}
