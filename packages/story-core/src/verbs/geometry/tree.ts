import type { ElementState } from '../../types';
import type { Box, Size } from '../arrange';
import type { TrackPlan } from '../place-lead';
import { assertReadable, bodyIds, counted, equal, placeTracks, specOf, TRACK_GAP, trackCells, type GeometryContext, type LayoutWords, type TrackRules } from '../place-tracks';
import type { PlaceBody } from '../place-types';
import type { LayoutGeometry, PlaceLink, PlacedBody } from './types';

/**
 * The layout `tree`: `main` at the top in the middle, the items in one row of equal
 * tracks below it, each joined to `main` by a plain elbow line.
 */

const MOST_ITEMS = 6;
/** `main` is this much larger than the items. */
const MAIN_RATIO = 1.3;
/** Cards that fill their cell are higher than the one of `main`: it then grows beyond its ratio, up to this one, until it covers so much more than they do. */
const MAIN_RATIO_MAX = 1.6;
const MAIN_COVERS = 1.5;
/** The top part of the area that `main` has at least, as a share of its height. The row below it takes the rest. */
const TOP_SHARES: readonly number[] = [0.35, 0.4, 0.45, 0.5, 0.55, 0.6];
/** Free space between the bottom of `main` and the top of the items, in design pixels: room for the lines. */
const LINE_GAP = 90;
/** The space between `main` and the row does not grow beyond this where there is more room. */
const LINE_GAP_MAX = 220;
const WORDS: LayoutWords = { in: 'a tree', advice: 'a grid, or fewer items' };
const RULES: TrackRules = { words: WORDS, isTiled: false, gap: { across: TRACK_GAP, down: TRACK_GAP } };
const SHARE_OF_ROW = 1 - TOP_SHARES[0]!;

const rowPlan = (items: readonly string[]): TrackPlan => ({ columns: equal(items.length), rows: [1], slots: items.map((id, column) => ({ ids: [id], column, row: 0 })) });

interface Tried {
  row: Record<string, ElementState>;
  size: Size;
  scale: number;
}

/** The row under a top part of `top` high, and `main` at its size beside it; the error when `main` does not fit there or an item is unreadable. */
function tried(body: PlaceBody, area: Box, context: GeometryContext, top: number): Tried | Error {
  const { main = '', items } = bodyIds(body);
  const { specs, unit, factor } = context;
  const peer = items.find((id) => id !== body.bigger) ?? items[0] ?? '';
  try {
    const row = placeTracks(body, rowPlan(items), { ...area, y: area.y + top, height: area.height - top }, context, RULES);
    const { size: natural } = specOf(specs, main);
    const { width = 0, height = 0 } = row[peer] ?? {};
    const peerScale = width / specOf(specs, peer).size.width;
    const least = MAIN_RATIO * (body.bigger === main ? factor : 1) * peerScale;
    const rowHeight = Math.max(...items.map((id) => row[id]?.height ?? 0));
    const room = Math.min(area.width / natural.width, (area.height - LINE_GAP * unit - rowHeight) / natural.height);
    const covering = Math.sqrt((MAIN_COVERS * width * height) / (natural.width * natural.height));
    const scale = Math.max(least, Math.min(covering, MAIN_RATIO_MAX * peerScale, room));
    const size: Size = { width: natural.width * scale, height: natural.height * scale };
    if (size.width <= area.width && size.height + LINE_GAP * unit <= Math.max(top, area.height - rowHeight)) return { row, size, scale };
    return new Error(`"place": ${counted(items.length)} in ${WORDS.in} under "${specOf(specs, main).name}". Use ${WORDS.advice}`);
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
}

function place(body: PlaceBody, area: Box, context: GeometryContext): PlacedBody {
  const { main = '', items } = bodyIds(body);
  const { specs, unit, factor } = context;
  const own = body.bigger === main ? factor : 1;
  // A top part of a growing share; the first at which `main` has its size beside the row.
  let found = TOP_SHARES.map((share) => tried(body, area, context, area.height * share)).find((result): result is Tried => !(result instanceof Error));
  let failure: Error | undefined;
  if (!found) {
    // Items that would be larger than `main` can stand beside leave less of them: they take the scale at which both fit the height.
    const natural = specOf(specs, main).size;
    const tallest = Math.max(...items.map((id) => specOf(specs, id).size.height * (id === body.bigger ? factor : 1)));
    const cap = Math.min((area.height - LINE_GAP * unit) / (MAIN_RATIO * own * natural.height + tallest), area.width / (MAIN_RATIO * own * natural.width));
    const top = MAIN_RATIO * own * cap * natural.height + LINE_GAP * unit;
    const result = tried({ ...body, size: undefined, scale: cap }, area, context, top);
    if (result instanceof Error) failure = result;
    else found = result;
  }
  if (!found) throw failure ?? new Error('"place": the tree does not fit');
  assertReadable(WORDS, items.length, { [main]: found.scale }, specs);
  return { boxes: stood(body, area, context, found.row, found.size), links: linksOf(body, main, items) };
}

/** `main` over the middle, the items under it with their tops on one line, the whole block in the middle of the area. */
function stood(body: PlaceBody, area: Box, { unit }: GeometryContext, row: Record<string, ElementState>, size: Size): Record<string, ElementState> {
  const { main = '', items } = bodyIds(body);
  const rowHeight = Math.max(...items.map((id) => row[id]?.height ?? 0));
  const slack = area.height - size.height - rowHeight;
  const gap = Math.min(LINE_GAP_MAX * unit, Math.max(LINE_GAP * unit, slack / 2));
  const top = area.y + (area.height - size.height - gap - rowHeight) / 2;
  const boxes = items.map((id) => [id, { ...(row[id] as ElementState), y: top + size.height + gap }] as const);
  return { [main]: { x: area.x + (area.width - size.width) / 2, y: top, ...size, opacity: 1 }, ...Object.fromEntries(boxes) };
}

function linksOf(body: PlaceBody, main: string, items: readonly string[]): PlaceLink[] {
  return (body.connect ?? true) ? items.map((to) => ({ from: main, to, arrow: 'none', route: 'elbow' })) : [];
}

export const TREE: LayoutGeometry = {
  reads: ['main', 'items', 'connect'],
  needsMain: true,
  words: WORDS,
  assert(body) {
    const { items } = bodyIds(body);
    if (items.length < 2) throw new Error('"place": a tree needs at least two items below main; use column for one');
    if (items.length > MOST_ITEMS) throw new Error(`"place": ${counted(items.length)} in ${WORDS.in}: at most ${MOST_ITEMS} stand below main. Use ${WORDS.advice}`);
  },
  place,
  cells(body, area, unit) {
    const { main = '', items } = bodyIds(body);
    const lower = { width: area.width, height: area.height * SHARE_OF_ROW };
    return { ...trackCells(body, rowPlan(items), lower, unit, RULES), [main]: { width: area.width, height: area.height * (1 - SHARE_OF_ROW) } };
  },
};
