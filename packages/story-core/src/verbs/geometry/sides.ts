import type { ElementState } from '../../types';
import type { Box, Size } from '../arrange';
import type { TrackPlan } from '../place-lead';
import { assertReadable, bodyIds, counted, placeTracks, specOf, trackCells, type GeometryContext, type LayoutWords, type TrackRules } from '../place-tracks';
import type { PlaceBody } from '../place-types';
import { arrowBetween, crosses } from './arrows';
import { MAIN_RATIO, mainScale } from './main-scale';
import type { LayoutGeometry, PlaceLink, PlacedBody } from './types';

/**
 * The layout `sides`: what goes in on the left, `main` in the middle of the area, what
 * comes out on the right, with an arrow from each input to `main` and from `main` to
 * each output. The two columns are equally wide, so `main` stands in the middle
 * whatever they hold. `main` is revealed between them, so here it is an item (`bodyIds`).
 */

const SIDE_SHARE = 0.3;
/** Free space between a side and the middle, in design pixels: room for the arrows. */
const ARROW_GAP = 120;
/** An arrow passes the items it does not belong to at least this far away, in design pixels. */
const ARROW_CLEAR = 10;
const MOST_A_SIDE = 5;
/** A `main` that is an icon alone is at least this wide, in design pixels: next to cards its scale says little. */
const MAIN_ICON = 280;
const SCALE_STEP = 0.97;
const WORDS: LayoutWords = { in: 'sides', advice: 'fewer inputs and outputs, or shorter labels' };
const RULES: TrackRules = { words: WORDS, isTiled: false, isStacked: () => true };

const stack = (ids: readonly string[]): TrackPlan => ({ columns: [1], rows: [1], slots: [{ ids, column: 0, row: 0 }] });
const sidesOf = ({ columns = [] }: PlaceBody): [inputs: string[], outputs: string[]] => [columns[0] ?? [], columns[1] ?? []];

/** The room of each side and of `main`, from left to right. */
function tracks(width: number, unit: number): { side: number; middle: number } {
  const room = width - 2 * ARROW_GAP * unit;
  return { side: room * SIDE_SHARE, middle: room * (1 - 2 * SIDE_SHARE) };
}

function place(body: PlaceBody, area: Box, context: GeometryContext): PlacedBody {
  const { specs, factor } = context;
  const sides = sidesOf(body);
  const { main = '' } = body;
  const links = linksOf(body, main, sides);
  const own = body.bigger === main ? factor : 1;
  const mainFit = mainRoom(main, area, context);
  const plain = plainScale(body, sides, area, context);
  // Where the middle is too small for a main that much larger, the items give way as far as they can be read.
  const least = Math.max(...sides.flat().map((id) => specOf(specs, id).min));
  let scale = Math.min(plain, Math.max(mainFit / (MAIN_RATIO * own), own === 1 ? Math.min(plain, least) : 0));
  for (;;) {
    const items = sideBoxes(body, sides, area, context, scale);
    const peer = items[sides.flat().find((id) => id !== body.bigger) ?? ''] ?? { width: 0, height: 0 };
    const boxes = { ...items, ...mainBox(main, area, context, Math.min(mainFit, mainScale(specOf(specs, main).size, peer, scale, mainFit, own))) };
    if (!links.some((link) => runsOver(link, boxes, ARROW_CLEAR * context.unit))) return { boxes, links };
    // With many items an arrow would touch the next one on its way; smaller ones leave it room.
    if (scale * SCALE_STEP < least) throw new Error(`"place": ${counted(bodyIds(body).items.length)} in ${WORDS.in} with their arrows. Use ${WORDS.advice}, or leave the arrows out with lines: no`);
    scale *= SCALE_STEP;
  }
}

const mainRoom = (main: string, area: Box, { specs, unit }: GeometryContext): number => {
  const { size } = specOf(specs, main);
  return Math.min(tracks(area.width, unit).middle / size.width, area.height / size.height);
};

const areaOf = (side: number, area: Box, unit: number): Box => {
  const { side: width } = tracks(area.width, unit);
  return { ...area, x: side === 0 ? area.x : area.x + area.width - width, width };
};

/** The scale of the items that are not larger than the others: the smaller of what the two sides allow. */
function plainScale(body: PlaceBody, sides: readonly (readonly string[])[], area: Box, context: GeometryContext): number {
  const scales = sides.map((ids, side) => {
    const boxes = placeTracks(body, stack(ids), areaOf(side, area, context.unit), context, RULES);
    const id = ids.find((each) => each !== body.bigger) ?? ids[0] ?? '';
    return (boxes[id]?.width ?? 0) / specOf(context.specs, id).size.width / (id === body.bigger ? context.factor : 1);
  });
  return Math.min(...scales);
}

const sideBoxes = (body: PlaceBody, sides: readonly (readonly string[])[], area: Box, context: GeometryContext, scale: number): Record<string, ElementState> =>
  Object.assign({}, ...sides.map((ids, side) => placeTracks({ ...body, size: undefined, scale }, stack(ids), areaOf(side, area, context.unit), context, RULES)));

function mainBox(main: string, area: Box, context: GeometryContext, asked: number): Record<string, ElementState> {
  const { specs, unit } = context;
  const { size: natural, icon, font } = specOf(specs, main);
  const scale = icon !== undefined && font === undefined ? Math.max(asked, Math.min(mainRoom(main, area, context), (MAIN_ICON * unit) / icon)) : asked;
  assertReadable(WORDS, Object.keys(specs).length, { [main]: scale }, specs);
  const size: Size = { width: natural.width * scale, height: natural.height * scale };
  return { [main]: { x: area.x + (area.width - size.width) / 2, y: area.y + (area.height - size.height) / 2, ...size, opacity: 1 } };
}

function runsOver({ from, to }: PlaceLink, boxes: Readonly<Record<string, ElementState>>, clear: number): boolean {
  const [start, end] = [boxes[from], boxes[to]];
  if (!start || !end) return false;
  const arrow = arrowBetween(start, end);
  return Object.entries(boxes).some(([id, { x, y, width, height }]) => id !== from && id !== to && crosses(arrow, { x: x - clear, y: y - clear, width: width + 2 * clear, height: height + 2 * clear }));
}

/** Into `main` and out of it. */
function linksOf(body: PlaceBody, main: string, [inputs, outputs]: readonly [string[], string[]]): PlaceLink[] {
  if (!(body.connect ?? true)) return [];
  return [...inputs.map((from): PlaceLink => ({ from, to: main, arrow: 'end' })), ...outputs.map((to): PlaceLink => ({ from: main, to, arrow: 'end' }))];
}

export const SIDES: LayoutGeometry = {
  reads: ['main', 'columns', 'connect'],
  needsMain: true,
  words: WORDS,
  assert(body) {
    const sides = sidesOf(body);
    if (body.columns?.length !== 2 || sides.some((ids) => ids.length === 0)) throw new Error('"place": sides needs columns: inputs | outputs');
    const most = Math.max(...sides.map((ids) => ids.length));
    if (most > MOST_A_SIDE) throw new Error(`"place": ${counted(most)} on one side: at most ${MOST_A_SIDE}. Use ${WORDS.advice}`);
  },
  place,
  cells(body, area, unit) {
    const { side, middle } = tracks(area.width, unit);
    const cells = sidesOf(body).filter((ids) => ids.length > 0).map((ids) => trackCells(body, stack(ids), { width: side, height: area.height }, unit, RULES));
    return { ...Object.assign({}, ...cells), ...(body.main === undefined ? {} : { [body.main]: { width: middle, height: area.height } }) };
  },
  // `main` may enter with the first output.
  joinsNext: ({ main }) => (main === undefined ? [] : [main]),
};
