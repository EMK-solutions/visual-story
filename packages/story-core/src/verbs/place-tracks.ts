import { measureLayout } from '../layout';
import type { ElementState, FrameLayout, LayoutAlign, LayoutChild, LayoutTrack } from '../types';
import type { Box, Size } from './arrange';
import { LEADS, ledPlan, type LedPlan, type Slot, type TrackPlan } from './place-lead';
import { LARGEST_ICON, LOOSE_LABEL, type ItemSpec } from './place-size';
import type { PlaceBody, PlaceSize } from './place-types';

/**
 * Items in a grid of tracks, whose cells hold one element or a stack: the boxes, the
 * one scale they share, and the check that all can be read. It knows no list of
 * layouts, so the geometry files (`geometry/`) build on it.
 */

/** Space between grid or column tracks, and between title items, in design pixels. */
export const TRACK_GAP = 40;
/** Space between items stacked in a column, in design pixels: at least, and at most where there is room. */
const STACK_GAP: Readonly<Record<'min' | 'max', number>> = { min: 24, max: 64 };
const MAIN_SCALE = 1.25;
/** A `main` that is an icon alone fills its column up to this width, in design pixels. */
const LARGEST_MAIN_ICON = 440;
const EPSILON = 1e-6;
const MIN_PERCENT = 10;
const PERCENT_SLACK = 1;

/** What every layout measures with. */
export interface GeometryContext {
  specs: Readonly<Record<string, ItemSpec>>;
  /** The camera window's width over the frame's: design pixels times this are canvas units. */
  unit: number;
  /** Font size of the title. With a `size`, no label is larger. */
  textLimit: number;
  /** How much larger than its peers the item of `bigger` is. Without `bigger`: 1. */
  factor: number;
}

/** How messages name a layout, and what they advise when it is too small for its items. */
export interface LayoutWords {
  /** `a row`, as in "6 items do not fit in a row". */
  in: string;
  /** `a grid or a column`, as in "Use a grid or a column". */
  advice: string;
}

/** What one layout wants of its tracks. */
export interface TrackRules {
  words: LayoutWords;
  /** Its items fill cells of their own, so with a `size` a label grows to the largest there is. */
  isTiled: boolean;
  /** With `size` "normal" too, an item is as wide as its cell: the space between the cells is wide already. */
  isFull?: true;
  /** Space between the columns and between the rows, in design pixels. Omitted: `TRACK_GAP` both ways. */
  gap?: { across: number; down: number };
  /** The items of a cell stand one under another and share their left edge. Omitted: each cell holds one item, centred. */
  isStacked?: (slot: Slot) => boolean;
  /** Space between the items of a stack, in design pixels. Omitted: 24 to 64, as the room allows. */
  stackGap?: { min: number; max: number };
  /** One row of items: texts alone may get columns of their own width. */
  isRow?: true;
  /** All items share one scale, also in columns of different widths. */
  isOneScale?: true;
}

const gapOf = ({ gap }: TrackRules): { across: number; down: number } => gap ?? { across: TRACK_GAP, down: TRACK_GAP };
const stackGapOf = ({ stackGap }: TrackRules): { min: number; max: number } => stackGap ?? STACK_GAP;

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

/** The main element and the items of a body, in reveal order. The main element of `sides` is revealed between its two columns, so there it is an item. */
export function bodyIds(body: PlaceBody): { main: string | undefined; items: string[] } {
  if (body.layout === 'sides') return { main: undefined, items: withMiddle(body.columns ?? [], body.main) };
  return { main: body.main, items: body.columns?.flat() ?? body.rows?.flat() ?? body.items ?? [] };
}

const withMiddle = ([inputs = [], ...outputs]: readonly string[][], main: string | undefined): string[] => [...inputs, ...(main ? [main] : []), ...outputs.flat()];

export const equal = (count: number): number[] => Array.from({ length: count }, () => 1);
/** Tracks this close count as equal, in percentage points: thirds are written 33, 33, 34. */
const SAME_TRACK = 1;
/** The smallest track reached from this one in steps of at most `SAME_TRACK`: the same for a whole run of close tracks, in any order. */
const trackGroup = (tracks: readonly number[], index: number): number =>
  [...tracks].sort((a, b) => b - a).reduce((low, track) => (track < low && low - track <= SAME_TRACK + EPSILON ? track : low), tracks[index] ?? 0);

/** A row of one item over a longer one, at the top of a grid: a strip. */
export const isStrip = (rows: readonly (readonly unknown[])[], row: number): boolean => row === 0 && rows[0]?.length === 1 && rows.some(({ length }) => length > 1);

/** The room of every item on its own: its cell, or its share of a stack. With `bigger`, as if no item were larger. */
export function trackCells(body: PlaceBody, tracks: TrackPlan, area: Size, unit: number, rules: TrackRules): Record<string, Size> {
  const plan = ledPlan(tracks, body, LEADS[0] ?? 1);
  const { across, down } = gapOf(rules);
  const heights = trackSizes(plan.rows, area.height, down * unit);
  return Object.fromEntries(
    plan.slots.flatMap((slot) => {
      const width = trackSizes(slot.own ?? plan.columns, area.width, across * unit)[slot.column] ?? 0;
      const height = ((heights[slot.row] ?? 0) - stackGapOf(rules).min * unit * (slot.ids.length - 1)) / slot.ids.reduce((sum, id) => sum + (slot.ids.length > 1 ? plan.by(id) : 1), 0);
      return slot.ids.map((id) => [id, { width: width / plan.across(slot), height: height / plan.down(slot) }]);
    }),
  );
}

/** The sizes of tracks that share out `total`, with `gap` between them. */
export function trackSizes(tracks: readonly number[], total: number, gap: number): number[] {
  const sum = tracks.reduce((all, track) => all + track, 0);
  const room = Math.max(0, total - gap * (tracks.length - 1));
  return tracks.map((track) => (room * track) / sum);
}

/** Whether the body holds words and nothing else, so with a `size` they grow with the room: no cards, icons, captions or headings, and no `main` whose label they could outgrow. */
export function isTextAlone(body: PlaceBody, specs: Readonly<Record<string, ItemSpec>>): boolean {
  const { main, items } = bodyIds(body);
  return body.size !== undefined && body.size !== 'small' && !body.headers && items.every((id) => specOf(specs, id).isText) && (main === undefined || specOf(specs, main).font === undefined);
}

/** The least room beside a text in a row of its own columns, in design pixels, besides the gap. */
const TEXT_ROOM = 40;
/** Equal columns that allow texts this scale are wide enough: they stand where the cards or boxes of the next picture do. */
const ENOUGH_SCALE = 1.25;

/** Texts side by side too long for equal columns: each gets its own width and the same room around it, so the longest one does not keep all of them small. The item of `bigger` counts with the width it has there. */
function textColumns(body: PlaceBody, tracks: TrackPlan, width: number, { specs, unit, factor }: GeometryContext, gap: number): TrackPlan {
  const { items } = bodyIds(body);
  if (body.widths || items.length < 2 || !isTextAlone(body, specs)) return tracks;
  const by = items.map((id) => (id === body.bigger ? factor : 1));
  const widths = items.map((id, index) => specOf(specs, id).size.width * (by[index] ?? 1));
  const room = width - gap * unit * (items.length - 1);
  if (room / items.length >= ENOUGH_SCALE * Math.max(...widths)) return tracks;
  const total = widths.reduce((sum, each) => sum + each, 0);
  const scale = Math.min(SIZE_RULES[body.size ?? 'normal'].max, (room - TEXT_ROOM * unit * items.length) / total);
  const spare = (room - scale * total) / items.length;
  return scale > 0 ? { ...tracks, columns: widths.map((each, index) => (each * scale + spare) / (by[index] ?? 1)) } : tracks;
}

/** The boxes of the items in `tracks`, all as large as the tightest cell allows. Throws when one could not be read. */
export function placeTracks(body: PlaceBody, given: TrackPlan, area: Box, context: GeometryContext, givenRules: TrackRules): Record<string, ElementState> {
  const { specs, unit } = context;
  const gaps = gapOf(givenRules);
  const tracks = givenRules.isRow ? textColumns(body, given, area.width, context, gaps.across) : given;
  const rules: TrackRules = tracks === given ? givenRules : { ...givenRules, isOneScale: true };
  const plan = ledPlan(tracks, body, context.factor);
  const scales = trackScales(body, plan, area, context, rules);
  assertReadable(rules.words, bodyIds(body).items.length, scales, specs);
  const sizes = Object.fromEntries(Object.entries(scales).map(([id, scale]) => [id, grown(specOf(specs, id).size, scale)]));
  const gap = stackGap(plan, sizes, area.height, unit, stackGapOf(rules));
  const tallest = Math.max(...plan.slots.map((slot) => stackHeight(slot.ids, sizes, gap)));
  const children = plan.slots.filter((slot) => slot.ids.length > 0).map((slot) => ({ slot, child: slotChild(body, plan, slot, sizes, gap, tallest, rules) }));
  const grid = { display: 'grid' as const, gap: gaps.down * unit };
  const rowLayout = (row: number): FrameLayout => {
    const own = children.filter(({ slot }) => slot.row === row);
    const hasOwn = own.some(({ slot }) => slot.own);
    return { ...grid, gap: gaps.across * unit, columns: hasOwn ? own.map(() => share(1)) : plan.columns.map(share), children: own.map(({ child }) => ({ ...child, row: 1 })) };
  };
  // A grid has one gap both ways, so rows further apart than the columns are laid out one by one.
  const layout: FrameLayout =
    plan.slots.some((slot) => slot.own) || gaps.across !== gaps.down
      ? { ...grid, rows: plan.rows.map(share), children: plan.rows.map((_height, row) => ({ column: 1, row: row + 1, layout: rowLayout(row) })) }
      : { ...grid, columns: plan.columns.map(share), rows: plan.rows.map(share), children: children.map(({ child }) => child) };
  return centreLastRow(body, plan, measureLayout(layout, area), trackSizes(plan.columns, area.width, gaps.across * unit).map((width) => width + gaps.across * unit));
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
function slotChild(body: PlaceBody, plan: TrackPlan, slot: Slot, sizes: Readonly<Record<string, Size>>, gap: number, tallest: number, { isStacked }: TrackRules): LayoutChild {
  const cell = { column: slot.column + 1, row: slot.row + 1 };
  if (!isStacked?.(slot)) return { id: slot.ids[0] as string, ...cell, ...(sizes[slot.ids[0] as string] as Size), ...cornerAlign(body, plan, slot) };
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
function stackGap(plan: TrackPlan, sizes: Readonly<Record<string, Size>>, height: number, unit: number, { min, max }: { min: number; max: number }): number {
  const gaps = plan.slots.filter((slot) => slot.ids.length > 1).map((slot) => (height - stackHeight(slot.ids, sizes, 0)) / (slot.ids.length + 1));
  return Math.min(max * unit, Math.max(min * unit, Math.min(Infinity, ...gaps)));
}

/** An item in a cell of another size is at most this much larger than the ordinary ones beside the item of `bigger`. */
const PEER_MOST = 1.2;

/**
 * The scale of every element. Items share one, the largest at which the tightest
 * cell still fits; tracks of another size get their own, so a narrow column does
 * not shrink a wide one. `main` always has its own, and the item of `bigger` is that much larger than the rest.
 */
function trackScales(body: PlaceBody, plan: LedPlan, area: Box, { specs, unit, textLimit }: GeometryContext, rules: TrackRules): Record<string, number> {
  const gaps = gapOf(rules);
  const widthOf = ({ own, column }: Slot): number => trackSizes(own ?? plan.columns, area.width, gaps.across * unit)[column] ?? 0;
  const heights = trackSizes(plan.rows, area.height, gaps.down * unit);
  const holdsMain = (ids: readonly string[]): boolean => body.main !== undefined && ids.includes(body.main);
  const groupOf = (slot: Slot): string =>
    holdsMain(slot.ids) ? 'main' : rules.isOneScale ? 'all' : `${slot.own ? `${slot.own.length} in a row` : trackGroup(plan.plain.columns, slot.column)}/${trackGroup(plan.plain.rows, slot.row)}`;
  const groups = new Map<string, Slot[]>();
  for (const slot of plan.slots) groups.set(groupOf(slot), [...(groups.get(groupOf(slot)) ?? []), slot]);
  const options: ScaleOptions = { textLimit, isTiled: rules.isTiled, ...(rules.isFull ? { isFull: rules.isFull } : {}) };
  const scales: Record<string, number> = {};
  let most = Infinity;
  for (const slots of groups.values()) {
    const ids = slots.flatMap((slot) => slot.ids);
    const isWide = slots.every((slot) => isWideTrack(body.widths, slot.column));
    const own = isWide ? { ...specs, ...Object.fromEntries(ids.map((id) => [id, { ...specOf(specs, id), isWide: true as const }])) } : specs;
    const fits = slots.map((slot) => fitScale(slot.ids, { width: widthOf(slot) / plan.across(slot), height: (heights[slot.row] ?? 0) / plan.down(slot) }, specs, stackGapOf(rules).min * unit, plan.by));
    const strip = slots.length === 1 && slots[0]?.own && isStrip(body.rows ?? [], slots[0].row);
    const icon = holdsMain(ids) && body.size !== undefined && body.mainScale === undefined ? iconAlone(specOf(specs, body.main ?? '')) : undefined;
    const scale = icon !== undefined ? Math.min(...fits, (LARGEST_MAIN_ICON * unit) / icon) : strip ? stripScale(body, ids, Math.min(...fits), specs, options) : groupScale(body, ids, Math.min(...fits), own, { ...options, isMain: holdsMain(ids) });
    for (const id of ids) scales[id] = scale * plan.by(id);
    if (body.bigger !== undefined && body.bigger !== body.main && ids.includes(body.bigger)) most = scale * PEER_MOST;
  }
  // One in a larger cell than the item that stands out stays clearly smaller than it.
  return Object.fromEntries(Object.entries(scales).map(([id, scale]) => [id, id === body.bigger || id === body.main ? scale : Math.min(scale, most)]));
}

/** The width of an icon without a label. */
const iconAlone = ({ icon, font }: ItemSpec): number | undefined => (font === undefined ? icon : undefined);

/** The scale of a strip over longer rows: its edges line up with those of the items below, which take a share of their cells. */
function stripScale(body: PlaceBody, ids: readonly string[], fit: number, specs: Readonly<Record<string, ItemSpec>>, options: ScaleOptions): number {
  const scale = groupScale(body, ids, fit, specs, options);
  if (body.size === undefined || body.size === 'small' || body.scale !== undefined) return scale;
  const longest = Math.max(...(body.rows ?? []).map(({ length }) => length));
  const part = shareOf(body, body.size);
  const spanned = fit * (1 - (1 - part) / longest);
  return scale >= part * fit - EPSILON ? Math.min(spanned, labelLimit(body.size, ids, specs, options)) : scale;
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
function labelLimit(size: PlaceSize, ids: readonly string[], specs: Readonly<Record<string, ItemSpec>>, { textLimit, isTiled }: ScaleOptions): number {
  const tiles = isTiled && size !== 'small' ? ids.map((id) => mostOf(specOf(specs, id), size)) : [0];
  const { max } = SIZE_RULES[size];
  return Math.min(Math.max(max, Math.min(...tiles)), textLimit / Math.max(EPSILON, ...ids.map((id) => specOf(specs, id).font ?? 0)));
}

export interface ScaleOptions extends Pick<GeometryContext, 'textLimit'>, Pick<TrackRules, 'isTiled' | 'isFull'> {
  /** The scale of `main`: `mainScale`, not `scale`, speaks of it. */
  isMain?: boolean;
}

/** The scale of one group of cells, where `fit` is the largest that fits. A `main` is `large` whatever the size of its items. */
export function groupScale(body: PlaceBody, ids: readonly string[], fit: number, specs: Readonly<Record<string, ItemSpec>>, options: ScaleOptions): number {
  const { isMain = false } = options;
  const asked = isMain ? body.mainScale : body.scale;
  if (body.size === undefined || asked !== undefined) return Math.min(fit, largestScale(asked, ids, specs, isMain ? MAIN_SCALE : 1));
  const size = isMain ? 'large' : body.size;
  const { min } = SIZE_RULES[size];
  const part = options.isFull && size !== 'small' ? 1 : shareOf(body, size);
  const most = labelLimit(size, ids, specs, options);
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

/** The largest scale at which a stack fits its cell, with the smallest `gap` between its items. `by`: how much larger an item of the stack is than the others. */
function fitScale(ids: readonly string[], cell: Size, specs: Readonly<Record<string, ItemSpec>>, gap: number, by: (id: string) => number): number {
  if (ids.length === 0) return Infinity;
  const sizes = ids.map((id) => specOf(specs, id).size);
  const height = sizes.reduce((sum, size, index) => sum + size.height * (ids.length > 1 ? by(ids[index] as string) : 1), 0);
  return Math.min(cell.width / Math.max(...sizes.map((size) => size.width)), (cell.height - gap * (ids.length - 1)) / height);
}

export function specOf(specs: Readonly<Record<string, ItemSpec>>, id: string): ItemSpec {
  const spec = specs[id];
  if (!spec) throw new Error(`No size for element "${id}"`);
  return spec;
}

/** `6 items do not fit`. */
export const counted = (count: number): string => `${count} ${count === 1 ? 'item does' : 'items do'} not fit`;
const percent = (scale: number): string => `${Math.round(Math.max(0, scale) * 100)}%`;

/** Throws when an element would be too small to read. */
export function assertReadable(words: LayoutWords, count: number, scales: Readonly<Record<string, number>>, specs: Readonly<Record<string, ItemSpec>>): void {
  for (const [id, scale] of Object.entries(scales)) {
    const { min, name } = specOf(specs, id);
    if (scale >= min - EPSILON) continue;
    throw new Error(
      `"place": ${counted(count)} in ${words.in}: "${name}" would be ${percent(scale)} of its size, the smallest readable is ${percent(min)}. Use ${words.advice}`,
    );
  }
}

/** Throws when the shares are not one per track, are too small or do not add up to 100. */
export function assertPercents(field: 'widths' | 'heights', values: readonly number[] | undefined, tracks: number): void {
  if (!values) return;
  const track = field === 'widths' ? 'column' : 'row';
  if (values.length !== tracks) throw new Error(`"place": "${field}" has ${values.length} values for ${tracks} ${track}${tracks === 1 ? '' : 's'}; give one per ${track}`);
  const small = values.find((value) => value < MIN_PERCENT);
  if (small !== undefined) throw new Error(`"place": ${small}% in "${field}" is too small; the smallest is ${MIN_PERCENT}%`);
  const sum = values.reduce((total, value) => total + value, 0);
  if (Math.abs(sum - 100) > PERCENT_SLACK + EPSILON) throw new Error(`"place": "${field}" add up to ${sum}%, not 100%`);
}
