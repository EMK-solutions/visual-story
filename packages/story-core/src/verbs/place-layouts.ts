import { measureLayout } from '../layout';
import type { ElementState, FrameLayout, LayoutAlign, LayoutChild, LayoutTrack } from '../types';
import type { Box, Size } from './arrange';
import { LEADS, ledPlan, type LedPlan, type Slot, type TrackPlan } from './place-lead';
import { placeRing } from './place-ring';
import { LARGEST_ICON, LOOSE_LABEL, type ItemSpec } from './place-size';
import { builtLayout, type BuiltLayout } from './place-later';
import type { GridCell, PlaceBody, PlaceLayout, PlaceSize } from './place-types';

/** Body geometry: one picture's items → boxes. Pure, and the same for the same input. */

/** Space between grid or column tracks, and between title items, in design pixels. */
export const TRACK_GAP = 40;
/** Space between items stacked in a column, in design pixels. */
export const ITEM_GAP_MIN = 24;
export const ITEM_GAP_MAX = 64;
const SIDEBAR_WIDTHS: readonly number[] = [25, 75];
const SIDEBAR_MAIN_SCALE = 1.25;
/** A sidebar's `main` that is an icon alone fills its column up to this width, in design pixels. */
const LARGEST_MAIN_ICON = 440;
const MAX_TRACKS = 4;
const MIN_PERCENT = 10;
const PERCENT_SLACK = 1;
const EPSILON = 1e-6;

/**
 * What a `size` asks for: `share` of the largest scale that fits, but at least
 * `min` and at most `max` of natural size. The room still decides when it is tight.
 */
export const SIZE_RULES: Readonly<Record<PlaceSize, { share: number; min: number; max: number }>> = {
  small: { share: 0.5, min: 0.7, max: 0.9 },
  normal: { share: 0.92, min: 1, max: 1.5 },
  large: { share: 1, min: 1, max: 1.75 },
  hero: { share: 0.85, min: 1, max: 2 },
};

/** Layouts whose items fill cells of their own. */
export const TILE_LAYOUTS: ReadonlySet<PlaceLayout> = new Set<PlaceLayout>(['row', 'grid', 'columns']);

/** Which fields each layout reads (besides `layout`, `size`, `scale`, `inside` and `bigger`), and whether it needs `main`. */
export const LAYOUT_RULES: Readonly<Record<BuiltLayout, { reads: readonly (keyof PlaceBody)[]; needsMain: boolean }>> = {
  center: { reads: ['items'], needsMain: false },
  row: { reads: ['items', 'widths'], needsMain: false },
  column: { reads: ['items', 'heights'], needsMain: false },
  columns: { reads: ['columns', 'widths'], needsMain: false },
  grid: { reads: ['items', 'rows', 'widths', 'heights', 'gridColumns', 'at'], needsMain: false },
  sidebar: { reads: ['items', 'main', 'widths', 'connect', 'mainScale'], needsMain: true },
  ring: { reads: ['items', 'main', 'connect', 'mainScale'], needsMain: true },
};
const ALWAYS_READ: readonly (keyof PlaceBody)[] = ['layout', 'size', 'scale', 'inside', 'bigger'];

/** How messages name a layout, and what they advise when it is too small for its items. */
const WORDS: Readonly<Record<BuiltLayout | 'title', { in: string; advice: string }>> = {
  center: { in: 'the center', advice: 'a shorter text' },
  row: { in: 'a row', advice: 'a grid or a column, or fewer items' },
  column: { in: 'a column', advice: 'a grid or columns, or fewer items' },
  columns: { in: 'columns', advice: 'fewer items, wider columns or icons only' },
  grid: { in: 'a grid', advice: 'fewer items, wider columns or icons only' },
  sidebar: { in: 'a sidebar', advice: 'fewer items or icons only' },
  ring: { in: 'a ring', advice: 'fewer items or icons only' },
  title: { in: 'the title', advice: 'a shorter text' },
};

const CORNERS: readonly GridCell[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
const CELLS: readonly GridCell[] = ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'];

export interface PlacedBody {
  boxes: Record<string, ElementState>;
  /** Lines the picture wants, from element to element. */
  links: Array<[from: string, to: string]>;
}

/** The main element and the items of a body, in reveal order. */
export function bodyIds(body: PlaceBody): { main: string | undefined; items: string[] } {
  return { main: body.main, items: body.columns?.flat() ?? body.rows?.flat() ?? body.items ?? [] };
}

/** Throws when the layout does not read a field, or a field does not match the items. */
export function assertBody(body: PlaceBody): void {
  const layout = builtLayout(body.layout);
  const rule = LAYOUT_RULES[layout];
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
  assertTracks(body, items);
}

function assertTracks(body: PlaceBody, items: readonly string[]): void {
  if (body.columns && body.columns.length > MAX_TRACKS) throw new Error(`"place": "columns" holds 1 to ${MAX_TRACKS} columns, not ${body.columns.length}`);
  const asked = body.gridColumns;
  if (asked !== undefined && (!Number.isInteger(asked) || asked < 1 || asked > MAX_TRACKS)) throw new Error(`"place": "gridColumns" is 1 to ${MAX_TRACKS}, not ${asked}`);
  if (body.at) assertCells(body, body.at, items);
  const longest = Math.max(0, ...(body.rows ?? []).map((row) => row.length));
  if (asked !== undefined && longest > asked) throw new Error(`"place": a row of ${longest} items does not fit "gridColumns": ${asked}`);
  // The tracks the items ask for, whatever the percentages say.
  const { columns, rows } = trackPlan({ ...body, widths: undefined, ...(body.layout === 'grid' ? { heights: undefined } : {}) });
  assertPercents('widths', body.widths, columns.length);
  assertPercents('heights', body.heights, rows.length);
}

function assertPercents(field: 'widths' | 'heights', values: readonly number[] | undefined, tracks: number): void {
  if (!values) return;
  const track = field === 'widths' ? 'column' : 'row';
  if (values.length !== tracks) throw new Error(`"place": "${field}" has ${values.length} values for ${tracks} ${track}${tracks === 1 ? '' : 's'}; give one per ${track}`);
  const small = values.find((value) => value < MIN_PERCENT);
  if (small !== undefined) throw new Error(`"place": ${small}% in "${field}" is too small; the smallest is ${MIN_PERCENT}%`);
  const sum = values.reduce((total, value) => total + value, 0);
  if (Math.abs(sum - 100) > PERCENT_SLACK + EPSILON) throw new Error(`"place": "${field}" add up to ${sum}%, not 100%`);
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
  const { main, items } = bodyIds(body);
  const connect = body.connect ?? body.layout === 'ring';
  const links = main && connect ? items.map((id): [string, string] => [main, id]) : [];
  const boxesWith = (factor: number): Record<string, ElementState> => (body.layout === 'ring' ? ringBoxes : placeTracks)(body, area, specs, unit, textLimit, factor);
  return { boxes: body.bigger === undefined ? boxesWith(1) : ledBoxes(boxesWith, specOf(specs, body.bigger).name), links };
}

/** The boxes with one item as much larger as the others can still be read. */
function ledBoxes(boxesWith: (factor: number) => Record<string, ElementState>, name: string): Record<string, ElementState> {
  for (const factor of LEADS) {
    try {
      return boxesWith(factor);
    } catch {
      // The peers are too small to read; the next one leaves them more room.
    }
  }
  throw new Error(`"place": no room to make "${name}" bigger than the others; leave out "bigger", or use fewer items`);
}

const equal = (count: number): number[] => Array.from({ length: count }, () => 1);
/** Tracks this close count as equal, in percentage points: thirds are written 33, 33, 34. */
const SAME_TRACK = 1;
/** The smallest track reached from this one in steps of at most `SAME_TRACK`: the same for a whole run of close tracks, in any order. */
const trackGroup = (tracks: readonly number[], index: number): number =>
  [...tracks].sort((a, b) => b - a).reduce((low, track) => (track < low && low - track <= SAME_TRACK + EPSILON ? track : low), tracks[index] ?? 0);

function trackPlan(body: PlaceBody): TrackPlan {
  const { main, items } = bodyIds(body);
  const layout = builtLayout(body.layout);
  switch (layout) {
    case 'row':
      return { columns: body.widths ?? equal(items.length), rows: [1], slots: items.map((id, column) => ({ ids: [id], column, row: 0 })) };
    case 'column':
      if (!body.heights) return { columns: [1], rows: [1], slots: [{ ids: items, column: 0, row: 0 }] };
      return { columns: [1], rows: items.length === body.heights.length ? body.heights : equal(items.length), slots: items.map((id, row) => ({ ids: [id], column: 0, row })) };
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

/** A row of one item over a longer one, at the top of a grid: a strip. */
export const isStrip = (rows: readonly (readonly unknown[])[], row: number): boolean => row === 0 && rows[0]?.length === 1 && rows.some(({ length }) => length > 1);

/** The named cells a grid with `at` has, in reading order. */
function namedCells(at: Readonly<Record<string, GridCell>>): readonly GridCell[] {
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

/** The room of every item on its own: its cell, or its share of a stack. With `bigger`, as if no item were larger. */
export function cellSizes(body: PlaceBody, area: Size, unit: number): Record<string, Size> {
  const plan = ledPlan(trackPlan(body), body, LEADS[0] ?? 1);
  const heights = trackSizes(plan.rows, area.height, TRACK_GAP * unit);
  return Object.fromEntries(
    plan.slots.flatMap((slot) => {
      const width = trackSizes(slot.own ?? plan.columns, area.width, TRACK_GAP * unit)[slot.column] ?? 0;
      const height = ((heights[slot.row] ?? 0) - ITEM_GAP_MIN * unit * (slot.ids.length - 1)) / slot.ids.reduce((sum, id) => sum + (slot.ids.length > 1 ? plan.by(id) : 1), 0);
      return slot.ids.map((id) => [id, { width: width / plan.across(slot), height: height / plan.down(slot) }]);
    }),
  );
}

function trackSizes(tracks: readonly number[], total: number, gap: number): number[] {
  const sum = tracks.reduce((all, track) => all + track, 0);
  const room = Math.max(0, total - gap * (tracks.length - 1));
  return tracks.map((track) => (room * track) / sum);
}

/** Every layout but `ring`: a grid of tracks whose cells hold one element or a stack. */
function placeTracks(body: PlaceBody, area: Box, specs: Readonly<Record<string, ItemSpec>>, unit: number, textLimit: number, factor: number): Record<string, ElementState> {
  const plan = ledPlan(trackPlan(body), body, factor);
  const scales = trackScales(body, plan, area, specs, unit, textLimit);
  assertReadable(builtLayout(body.layout), bodyIds(body).items.length, scales, specs);
  const sizes = Object.fromEntries(Object.entries(scales).map(([id, scale]) => [id, grown(specOf(specs, id).size, scale)]));
  const gap = stackGap(plan, sizes, area.height, unit);
  const tallest = Math.max(...plan.slots.map((slot) => stackHeight(slot.ids, sizes, gap)));
  const children = plan.slots.filter((slot) => slot.ids.length > 0).map((slot) => ({ slot, child: slotChild(body, plan, slot, sizes, gap, tallest) }));
  const grid = { display: 'grid' as const, gap: TRACK_GAP * unit };
  const rowLayout = (row: number): FrameLayout => {
    const own = children.filter(({ slot }) => slot.row === row);
    return { ...grid, columns: own.map(() => share(1)), children: own.map(({ child }) => ({ ...child, row: 1 })) };
  };
  const layout: FrameLayout = plan.slots.some((slot) => slot.own)
    ? { ...grid, rows: plan.rows.map(share), children: plan.rows.map((_height, row) => ({ column: 1, row: row + 1, layout: rowLayout(row) })) }
    : { ...grid, columns: plan.columns.map(share), rows: plan.rows.map(share), children: children.map(({ child }) => child) };
  return centreLastRow(body, plan, measureLayout(layout, area), trackSizes(plan.columns, area.width, TRACK_GAP * unit).map((width) => width + TRACK_GAP * unit));
}

/** A grid filled in order whose last row is not full: that row stands in the middle. `steps`: from each column to the next. */
function centreLastRow(body: PlaceBody, plan: TrackPlan, boxes: Record<string, ElementState>, steps: readonly number[]): Record<string, ElementState> {
  const missing = plan.rows.length * plan.columns.length - plan.slots.length;
  if (body.layout !== 'grid' || body.at || body.rows || body.widths || plan.rows.length < 2 || missing === 0) return boxes;
  const empty = steps.slice(-missing).reduce((sum, step) => sum + step, 0);
  const last = new Set(plan.slots.filter((slot) => slot.row === plan.rows.length - 1).flatMap((slot) => slot.ids));
  return Object.fromEntries(Object.entries(boxes).map(([id, box]) => [id, last.has(id) ? { ...box, x: box.x + empty / 2 } : box]));
}

const share = (weight: number): LayoutTrack => ({ fr: weight });
const grown = (size: Size, scale: number): Size => ({ width: size.width * scale, height: size.height * scale });

/** A single element centred in its cell, or a stack: a left-aligned column, as wide as its widest item, centred in its cell. */
function slotChild(body: PlaceBody, plan: TrackPlan, slot: Slot, sizes: Readonly<Record<string, Size>>, gap: number, tallest: number): LayoutChild {
  const cell = { column: slot.column + 1, row: slot.row + 1 };
  const stacked = body.layout === 'column' || body.layout === 'columns' || (body.layout === 'sidebar' && slot.column === 1);
  if (!stacked) return { id: slot.ids[0] as string, ...cell, ...(sizes[slot.ids[0] as string] as Size), ...cornerAlign(body, plan, slot) };
  // The rows of one column share its left edge; columns side by side share their top.
  const aligned = body.layout === 'column' ? plan.slots.flatMap((each) => each.ids) : slot.ids;
  const height = body.layout === 'columns' ? tallest : stackHeight(slot.ids, sizes, gap);
  return {
    ...cell,
    width: Math.max(...aligned.map((id) => (sizes[id] as Size).width)),
    height,
    layout: { display: 'flex', direction: 'column', gap, align: 'start', children: slot.ids.map((id) => ({ id, ...(sizes[id] as Size) })) },
  };
}

/** A single item with a named cell stands at the edges that cell names, so a logo sits in the corner. With more items each is centred in its cell. */
function cornerAlign(body: PlaceBody, plan: TrackPlan, slot: Slot): Pick<LayoutChild, 'justify' | 'align'> {
  if (!body.at || plan.slots.length !== 1) return {};
  const edge = (track: number, count: number): LayoutAlign => (track === 0 ? 'start' : track === count - 1 ? 'end' : 'center');
  return { justify: edge(slot.column, plan.columns.length), align: edge(slot.row, plan.rows.length) };
}

function stackHeight(ids: readonly string[], sizes: Readonly<Record<string, Size>>, gap: number): number {
  return ids.reduce((sum, id) => sum + (sizes[id]?.height ?? 0), 0) + gap * Math.max(0, ids.length - 1);
}

/** One gap for every stack of the body, from the stack with the least room, so columns keep the same rhythm. */
function stackGap(plan: TrackPlan, sizes: Readonly<Record<string, Size>>, height: number, unit: number): number {
  const gaps = plan.slots.filter((slot) => slot.ids.length > 1).map((slot) => (height - stackHeight(slot.ids, sizes, 0)) / (slot.ids.length + 1));
  return Math.min(ITEM_GAP_MAX * unit, Math.max(ITEM_GAP_MIN * unit, Math.min(Infinity, ...gaps)));
}

/** An item in a cell of another size is at most this much larger than the ordinary ones beside the item of `bigger`. */
const PEER_MOST = 1.2;

/**
 * The scale of every element. Items share one, the largest at which the tightest
 * cell still fits; tracks of another size get their own, so a narrow column does
 * not shrink a wide one. `main` always has its own, and the item of `bigger` is that much larger than the rest.
 */
function trackScales(body: PlaceBody, plan: LedPlan, area: Box, specs: Readonly<Record<string, ItemSpec>>, unit: number, textLimit: number): Record<string, number> {
  const widthOf = ({ own, column }: Slot): number => trackSizes(own ?? plan.columns, area.width, TRACK_GAP * unit)[column] ?? 0;
  const heights = trackSizes(plan.rows, area.height, TRACK_GAP * unit);
  const holdsMain = (ids: readonly string[]): boolean => body.main !== undefined && ids.includes(body.main);
  const groupOf = (slot: Slot): string =>
    holdsMain(slot.ids) ? 'main' : `${slot.own ? `${slot.own.length} in a row` : trackGroup(plan.plain.columns, slot.column)}/${trackGroup(plan.plain.rows, slot.row)}`;
  const groups = new Map<string, Slot[]>();
  for (const slot of plan.slots) groups.set(groupOf(slot), [...(groups.get(groupOf(slot)) ?? []), slot]);
  const scales: Record<string, number> = {};
  let most = Infinity;
  for (const slots of groups.values()) {
    const ids = slots.flatMap((slot) => slot.ids);
    const isWide = slots.every((slot) => isWideTrack(body.widths, slot.column));
    const own = isWide ? { ...specs, ...Object.fromEntries(ids.map((id) => [id, { ...specOf(specs, id), isWide: true as const }])) } : specs;
    const fits = slots.map((slot) => fitScale(slot.ids, { width: widthOf(slot) / plan.across(slot), height: (heights[slot.row] ?? 0) / plan.down(slot) }, specs, unit, plan.by));
    const strip = slots.length === 1 && slots[0]?.own && isStrip(body.rows ?? [], slots[0].row);
    const icon = holdsMain(ids) && body.size !== undefined && body.mainScale === undefined ? iconAlone(specOf(specs, body.main ?? '')) : undefined;
    const scale = icon !== undefined ? Math.min(...fits, (LARGEST_MAIN_ICON * unit) / icon) : strip ? stripScale(body, ids, Math.min(...fits), specs, textLimit) : groupScale(body, ids, holdsMain(ids), Math.min(...fits), own, textLimit);
    for (const id of ids) scales[id] = scale * plan.by(id);
    if (body.bigger !== undefined && body.bigger !== body.main && ids.includes(body.bigger)) most = scale * PEER_MOST;
  }
  // One in a larger cell than the item that stands out stays clearly smaller than it.
  return Object.fromEntries(Object.entries(scales).map(([id, scale]) => [id, id === body.bigger || id === body.main ? scale : Math.min(scale, most)]));
}

/** The width of an icon without a label. */
const iconAlone = ({ icon, font }: ItemSpec): number | undefined => (font === undefined ? icon : undefined);

/** The scale of a strip over longer rows: its edges line up with those of the items below, which take a share of their cells. */
function stripScale(body: PlaceBody, ids: readonly string[], fit: number, specs: Readonly<Record<string, ItemSpec>>, textLimit: number): number {
  const scale = groupScale(body, ids, false, fit, specs, textLimit);
  if (body.size === undefined || body.size === 'small' || body.scale !== undefined) return scale;
  const longest = Math.max(...(body.rows ?? []).map(({ length }) => length));
  const part = shareOf(body, body.size);
  const spanned = fit * (1 - (1 - part) / longest);
  return scale >= part * fit - EPSILON ? Math.min(spanned, labelLimit(body, body.size, ids, specs, textLimit)) : scale;
}

/** The share of the room a size takes. Only a single element in the centre leaves air around a `hero`: elsewhere it would be smaller than `large`. */
const shareOf = ({ layout }: PlaceBody, size: PlaceSize): number => (size === 'hero' && layout !== 'center' ? 1 : SIZE_RULES[size].share);

/** How much wider than the narrowest a column of `widths` is when its item stands out. */
const WIDE_TRACK = 1.3;
export const isWideTrack = (widths: readonly number[] | undefined, column: number): boolean => widths !== undefined && (widths[column] ?? 0) >= WIDE_TRACK * Math.min(...widths) - EPSILON;

/** The scale at which an item is as large as it gets in its cell. */
function mostOf({ most, isOpen, isWide, font, icon }: ItemSpec, size: Exclude<PlaceSize, 'small'>): number {
  if (!isOpen) return most ?? 0;
  const limits = [...(font ? [LOOSE_LABEL[isWide ? 'large' : size] / font] : []), ...(icon ? [LARGEST_ICON / icon] : [])];
  return limits.length > 0 ? Math.min(...limits) : 0;
}

/** The largest scale a size allows these items: a tile grows until its label is as large as labels get, and no label is larger than the title. */
function labelLimit({ layout }: PlaceBody, size: PlaceSize, ids: readonly string[], specs: Readonly<Record<string, ItemSpec>>, textLimit: number): number {
  const tiles = TILE_LAYOUTS.has(layout) && size !== 'small' ? ids.map((id) => mostOf(specOf(specs, id), size)) : [0];
  const { max } = SIZE_RULES[size];
  return Math.min(Math.max(max, Math.min(...tiles)), textLimit / Math.max(EPSILON, ...ids.map((id) => specOf(specs, id).font ?? 0)));
}

/** The scale of one group of cells, where `fit` is the largest that fits. A sidebar's `main` is `large` whatever the size of its items. */
function groupScale(body: PlaceBody, ids: readonly string[], isMain: boolean, fit: number, specs: Readonly<Record<string, ItemSpec>>, textLimit: number): number {
  const asked = isMain ? body.mainScale : body.scale;
  if (body.size === undefined || asked !== undefined) return Math.min(fit, largestScale(asked, ids, specs, isMain ? SIDEBAR_MAIN_SCALE : 1));
  const size = isMain ? 'large' : body.size;
  const { min } = SIZE_RULES[size];
  const part = shareOf(body, size);
  const most = labelLimit(body, size, ids, specs, textLimit);
  return Math.min(fit, largestScale(undefined, ids, specs, Math.min(most, Math.max(min, part * fit))));
}

/**
 * The scale asked for, or the layout's own. In a window closer than the frame, an
 * element with fixed type is only readable above its scaled size, so the layout's
 * own limit rises to that.
 */
function largestScale(asked: number | undefined, ids: readonly string[], specs: Readonly<Record<string, ItemSpec>>, own: number): number {
  return asked ?? Math.max(own, ...ids.map((id) => specOf(specs, id).min));
}

/** The largest scale at which a stack fits its cell, with the smallest gap between its items. `by`: how much larger an item of the stack is than the others. */
function fitScale(ids: readonly string[], cell: Size, specs: Readonly<Record<string, ItemSpec>>, unit: number, by: (id: string) => number): number {
  if (ids.length === 0) return Infinity;
  const sizes = ids.map((id) => specOf(specs, id).size);
  const height = sizes.reduce((sum, size, index) => sum + size.height * (ids.length > 1 ? by(ids[index] as string) : 1), 0);
  return Math.min(cell.width / Math.max(...sizes.map((size) => size.width)), (cell.height - ITEM_GAP_MIN * unit * (ids.length - 1)) / height);
}

/** The hub and the items around it. */
function ringBoxes(body: PlaceBody, area: Box, specs: Readonly<Record<string, ItemSpec>>, unit: number, textLimit: number, factor: number): Record<string, ElementState> {
  const { main = '', items } = bodyIds(body);
  const boxes = placeRing(main, items, area, specs, {
    unit,
    itemScale: (fit) => groupScale(body, items, false, fit, specs, textLimit),
    ...(body.size !== undefined ? { isProminent: true, textLimit } : {}),
    ...(body.mainScale !== undefined ? { hubScale: body.mainScale } : {}),
    ...(body.bigger !== undefined ? { lead: { id: body.bigger, by: factor } } : {}),
  });
  if (!boxes) throw new Error(`"place": ${counted(items.length)} in ${WORDS.ring.in} around "${specOf(specs, main).name}". Use ${WORDS.ring.advice}`);
  const scales = Object.fromEntries(Object.entries(boxes).map(([id, box]) => [id, box.width / specOf(specs, id).size.width]));
  assertReadable('ring', items.length, scales, specs);
  return boxes;
}

export function specOf(specs: Readonly<Record<string, ItemSpec>>, id: string): ItemSpec {
  const spec = specs[id];
  if (!spec) throw new Error(`No size for element "${id}"`);
  return spec;
}

const counted = (count: number): string => `${count} ${count === 1 ? 'item does' : 'items do'} not fit`;
const percent = (scale: number): string => `${Math.round(Math.max(0, scale) * 100)}%`;

/** Throws when an element would be too small to read. */
export function assertReadable(where: BuiltLayout | 'title', count: number, scales: Readonly<Record<string, number>>, specs: Readonly<Record<string, ItemSpec>>): void {
  for (const [id, scale] of Object.entries(scales)) {
    const { min, name } = specOf(specs, id);
    if (scale >= min - EPSILON) continue;
    const words = WORDS[where];
    throw new Error(
      `"place": ${counted(count)} in ${words.in}: "${name}" would be ${percent(scale)} of its size, the smallest readable is ${percent(min)}. Use ${words.advice}`,
    );
  }
}
