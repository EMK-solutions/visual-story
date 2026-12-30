import type { ElementState } from '../types';
import type { Box } from '../verbs/arrange';
import { slotEntriesOf } from '../areas/schema';
import { readRenamedField } from './aliases';
import { cells, type ArrangeSpec } from './arrange';

/**
 * Move helpers of a free scene, so the model does not write every box and window by hand. What they
 * write is an ordinary snapshot and transition: the model's own boxes, opacities and timings win.
 *
 * A field of a snapshot, a common picture and the timing of the move into it:
 * - `slots`: a fixed container whose slots fill in order, up to `count`, with or without placeholders.
 * A field of a transition, the timing of the move alone:
 * - `stagger`: groups move one after another, each group together; what changes place and is in no
 *   group follows, then what only makes room.
 */

type Json = Record<string, unknown>;
type States = Record<string, ElementState>;
type Timing = Record<string, { start: number; end: number }>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const isBox = (value: unknown): value is Box => isRecord(value) && ['x', 'y', 'width', 'height'].every((key) => typeof value[key] === 'number');
const ids = (value: unknown): string[] => (Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []);
const num = (value: unknown, fallback: number, min: number, max: number): number => (typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback);

export const SLOT_ENTRANCES = ['grow', 'fade'] as const;
export const STAGGER_PATHS = ['arc', 'straight'] as const;

const SLOT_ORDERS = ['rows', 'columns'] as const;

export interface SlotsSpec {
  ids: string[];
  /** The area of the container, or the element whose box is the container. */
  area?: Box;
  in?: string;
  padding: number;
  capacity: number;
  count: number;
  columns?: number;
  /** Width ÷ height of a slot (1, the default, is square), or `cell`: the whole cell of the grid. */
  aspect: number | 'cell';
  /** `rows` (the default) fills each row from the left; `columns` fills each column from the top. */
  order: (typeof SLOT_ORDERS)[number];
  gap: number;
  placeholders: boolean;
  placeholderTone: string;
  inset: number;
  enter: (typeof SLOT_ENTRANCES)[number];
  name: string;
}

export interface StaggerSpec {
  /** Elements that move together, group after group. */
  groups: string[][];
  /** Share of a group's window the next one starts before it ends: 0 waits for it. */
  overlap: number;
  /** Omitted: the transition's own `path`, else an arc. */
  path?: (typeof STAGGER_PATHS)[number];
}

export interface Helpers {
  slots: SlotsSpec[];
}

/** A stand-in area for slots whose area is not measured yet. */
const WHOLE: Box = { x: 0, y: 0, width: 1, height: 1 };

export const placeholderId = (spec: Pick<SlotsSpec, 'name'>, slot: number): string => `${spec.name}--slot-${slot}`;

function readSlots(entry: unknown, at: string, known: ReadonlySet<string>, faults: string[]): SlotsSpec | null {
  if (!isRecord(entry)) return faults.push(`${at} must be an object.`), null;
  const items = ids(entry.ids);
  const before = faults.length;
  if (items.length === 0) faults.push(`${at} has no "ids".`);
  const unknown = items.filter((id) => !known.has(id));
  if (unknown.length > 0) faults.push(`${at} names elements that do not exist: ${unknown.join(', ')}.`);
  const inside = typeof entry.in === 'string' ? entry.in : undefined;
  if (inside !== undefined && !known.has(inside)) faults.push(`${at}: "in" names "${inside}", which does not exist.`);
  if (!isBox(entry.area) && inside === undefined) faults.push(`${at} needs an "area" { "x", "y", "width", "height" } or "in": the id of its container.`);
  const enter = entry.enter ?? 'grow';
  if (!SLOT_ENTRANCES.includes(enter as SlotsSpec['enter'])) faults.push(`${at}: "enter" must be ${SLOT_ENTRANCES.join(' or ')}.`);
  const aspect = entry.aspect ?? 1;
  if (aspect !== 'cell' && !(typeof aspect === 'number' && aspect >= 0.1 && aspect <= 20)) faults.push(`${at}: "aspect" must be a number from 0.1 to 20 (width ÷ height of a slot) or "cell".`);
  const order = entry.order ?? 'rows';
  if (!SLOT_ORDERS.includes(order as SlotsSpec['order'])) faults.push(`${at}: "order" must be ${SLOT_ORDERS.join(' or ')}.`);
  if (faults.length > before) return null;
  const capacity = Math.max(items.length, Math.round(num(entry.capacity, items.length, 1, 200)));
  return {
    ids: items,
    ...(isBox(entry.area) ? { area: entry.area } : {}),
    ...(inside ? { in: inside } : {}),
    padding: num(entry.padding, 40, 0, 400),
    capacity,
    count: Math.round(num(entry.count, items.length, 0, items.length)),
    ...(typeof entry.columns === 'number' ? { columns: Math.round(num(entry.columns, 1, 1, 50)) } : {}),
    aspect: aspect as SlotsSpec['aspect'],
    order: order as SlotsSpec['order'],
    gap: num(entry.gap, 24, 0, 400),
    placeholders: entry.placeholders !== false,
    placeholderTone: typeof entry.placeholderTone === 'string' ? entry.placeholderTone : 'neutral',
    inset: num(entry.inset, 0, 0, 200),
    enter: enter as SlotsSpec['enter'],
    name: typeof entry.name === 'string' && entry.name.trim() !== '' ? entry.name : (items[0] ?? 'slots'),
  };
}

/** The `stagger` of a transition (`true` for the defaults), or null with faults. A group is an id or a list of ids. */
export function readStagger(entry: unknown, at: string, known: ReadonlySet<string>, faults: string[]): StaggerSpec | null {
  if (entry === undefined) return null;
  const value = entry === true ? {} : entry;
  if (!isRecord(value)) return faults.push(`${at} must be an object or true.`), null;
  const before = faults.length;
  if (value.groups !== undefined && !Array.isArray(value.groups)) faults.push(`${at}: "groups" is a list; each group is an id or a list of ids.`);
  const groups = (Array.isArray(value.groups) ? value.groups : []).map((group) => (typeof group === 'string' ? [group] : ids(group))).filter((group) => group.length > 0);
  const named = groups.flat();
  const unknown = named.filter((id) => !known.has(id));
  if (unknown.length > 0) faults.push(`${at} names elements that do not exist: ${unknown.join(', ')}.`);
  const twice = named.filter((id, index) => named.indexOf(id) !== index);
  if (twice.length > 0) faults.push(`${at} puts elements in two groups: ${[...new Set(twice)].join(', ')}.`);
  const path = value.path;
  if (path !== undefined && !STAGGER_PATHS.includes(path as NonNullable<StaggerSpec['path']>)) faults.push(`${at}: "path" must be arc or straight.`);
  if (value.overlap !== undefined && !(typeof value.overlap === 'number' && value.overlap >= 0 && value.overlap <= 0.9)) faults.push(`${at}: "overlap" must be a number from 0 (wait for the group before) to 0.9.`);
  if (faults.length > before) return null;
  return { groups, overlap: num(value.overlap, 0.3, 0, 0.9), ...(path !== undefined ? { path: path as NonNullable<StaggerSpec['path']> } : {}) };
}

/** The move helpers of a snapshot, or the faults that make them unusable. */
export function readHelpers(snapshot: Json, where: string, known: ReadonlySet<string>): { helpers: Helpers; faults: string[] } {
  const faults: string[] = [];
  const read = readRenamedField(snapshot, 'slots', where);
  faults.push(...read.faults);
  const list = read.value === undefined ? [] : Array.isArray(read.value) ? read.value : [read.value];
  const slots = list.map((entry, index) => readSlots(entry, `${where}: ${read.written}${list.length > 1 ? ` ${index + 1}` : ''}`, known, faults)).filter((spec): spec is SlotsSpec => spec !== null);
  if (snapshot.open !== undefined) faults.push(`${where}: there is no "open" helper. Place the opened element and its parts yourself or with "arrange", and time the move with "stagger".`);
  if (snapshot.move !== undefined) faults.push(`${where}: "move" is now "stagger", a field of the transition into this snapshot.`);
  return { helpers: { slots }, faults };
}

/** Elements the helpers draw themselves: the placeholders of `slots`. One each, however many snapshots use them. */
export function helperElements(snapshots: readonly Json[], known: ReadonlySet<string>): Json[] {
  const out = new Map<string, Json>();
  for (const snapshot of snapshots) {
    const { helpers } = readHelpers(snapshot, '', known);
    // The slots of `contents` (spec v3): read here only for their capacity, name and placeholders; their area is measured later.
    const inAreas = slotEntriesOf(snapshot.contents).flatMap((entry) => readSlots({ ...entry, area: WHOLE }, '', known, []) ?? []);
    for (const spec of [...helpers.slots, ...inAreas]) {
      if (!spec.placeholders) continue;
      for (let slot = 1; slot <= spec.capacity; slot += 1) {
        const id = placeholderId(spec, slot);
        out.set(id, { id, tone: spec.placeholderTone, content: { kind: 'shape', shape: 'rounded' } });
      }
    }
  }
  return [...out.values()];
}

/** Slots of one shape in a grid over the area, each centred in its cell, in the order they spec. */
function slotBoxes(area: Box, spec: Pick<SlotsSpec, 'capacity' | 'gap' | 'columns' | 'aspect' | 'order'>): Box[] {
  const count = spec.capacity;
  const columns = Math.max(1, Math.min(count, spec.columns ?? Math.ceil(Math.sqrt(count))));
  const rows = Math.ceil(count / columns);
  // The whole grid, so that a column filled from the top finds its cells when the last row is short.
  const grid = cells({ layout: 'grid', area, gap: spec.gap, columns }, rows * columns);
  const at = (index: number): Box => (spec.order === 'columns' ? grid[(index % rows) * columns + Math.floor(index / rows)] : grid[index]) as Box;
  return Array.from({ length: count }, (_, index) => shaped(at(index), spec.aspect));
}

/** The largest box of that width ÷ height in the cell, centred; the cell itself for `cell`. */
function shaped(cell: Box, aspect: SlotsSpec['aspect']): Box {
  if (aspect === 'cell') return cell;
  const width = Math.min(cell.width, cell.height * aspect);
  const height = width / aspect;
  return { x: cell.x + (cell.width - width) / 2, y: cell.y + (cell.height - height) / 2, width, height };
}

const inset = (box: Box, by: number): Box => {
  const step = Math.min(by, box.width / 3, box.height / 3);
  return { x: box.x + step, y: box.y + step, width: box.width - step * 2, height: box.height - step * 2 };
};
const written = (states: States, id: string): boolean => typeof states[id]?.x === 'number';
const boxOf = (state: ElementState | undefined): Box | undefined => (state ? { x: state.x, y: state.y, width: state.width, height: state.height } : undefined);

function applySlots(spec: SlotsSpec, model: States, next: States): void {
  const container = spec.in ? boxOf(next[spec.in]) : undefined;
  const area = spec.area ?? (container ? inset(container, spec.padding) : undefined);
  if (!area) return;
  const boxes = slotBoxes(area, spec);
  boxes.forEach((box, index) => {
    if (spec.placeholders) next[placeholderId(spec, index + 1)] = { ...box, opacity: 1 };
    const id = spec.ids[index];
    if (!id) return;
    const place = inset(box, spec.inset);
    const shown = index < spec.count;
    const waiting = !shown && spec.enter === 'grow' && model[id]?.opacity === undefined ? grownFrom({ ...place, opacity: 0 }) : place;
    next[id] = { ...waiting, ...model[id], ...(written(model, id) ? {} : waiting), opacity: model[id]?.opacity ?? (shown ? 1 : 0) };
  });
}

/** The states of a picture with its slots applied, on top of what arrange placed. */
export function withHelpers(helpers: Helpers, model: States, arrangedStates: States): States {
  const next = { ...arrangedStates };
  for (const spec of helpers.slots) applySlots(spec, model, next);
  return next;
}

/** The states with each slot's waiting element at its full place instead of the small box it grows from: what its words are fitted at. */
export function withFullSlots(helpers: Helpers, model: States, arrangedStates: States): States {
  return withHelpers({ ...helpers, slots: helpers.slots.map((spec) => ({ ...spec, enter: 'fade' as const })) }, model, arrangedStates);
}

/** One window per element, one after another inside [from, to]. */
export function stagger(list: readonly string[], from: number, to: number): Timing {
  if (list.length === 0) return {};
  const length = Math.min(to - from, Math.max(0.25, ((to - from) * 1.6) / list.length));
  const step = list.length > 1 ? (to - from - length) / (list.length - 1) : 0;
  return Object.fromEntries(list.map((id, index) => [id, { start: round(from + step * index), end: round(from + step * index + length) }]));
}
const round = (value: number): number => Math.round(value * 1000) / 1000;
const seen = (state: ElementState | undefined): boolean => state !== undefined && state.opacity > 0.01;

function moved(before: ElementState | undefined, after: ElementState | undefined): 'place' | 'room' | null {
  if (!seen(before) || !seen(after) || !before || !after) return null;
  const shift = Math.hypot(after.x + after.width / 2 - (before.x + before.width / 2), after.y + after.height / 2 - (before.y + before.height / 2));
  if (shift < 2 && Math.abs(after.width - before.width) < 2 && Math.abs(after.height - before.height) < 2) return null;
  // Changing place: its centre leaves its old box sideways (to another column or row).
  return Math.abs(after.x + after.width / 2 - (before.x + before.width / 2)) > before.width / 2 || Math.abs(after.y + after.height / 2 - (before.y + before.height / 2)) > before.height * 1.5 ? 'place' : 'room';
}

/** The timing the helpers of a picture give the move into it, from the picture before it. */
export function helperTiming(helpers: Helpers, before: States, after: States): Timing {
  let timing: Timing = {};
  for (const spec of helpers.slots) {
    const arriving = spec.ids.filter((id) => seen(after[id]) && !seen(before[id]));
    const slotsArriving = Array.from({ length: spec.capacity }, (_, index) => placeholderId(spec, index + 1)).filter((id) => seen(after[id]) && !seen(before[id]));
    timing = { ...timing, ...Object.fromEntries(slotsArriving.map((id) => [id, { start: 0, end: 0.3 }])), ...stagger(arriving, slotsArriving.length > 0 ? 0.25 : 0.05, 1) };
  }
  return timing;
}

/**
 * The timing of a `stagger`: its groups one after another, each group's elements together, whatever
 * they do (move, come, leave); last, from the middle of the move, what else moves, making room. Without
 * groups, what changes place (to another column or row) goes one by one from the left and the top.
 */
export function staggerTiming(spec: StaggerSpec, before: States, after: States): Timing {
  const named = new Set(spec.groups.flat());
  const rest = Object.keys(after).filter((id) => !named.has(id));
  const places = (spec.groups.length > 0 ? [] : rest.filter((id) => moved(before[id], after[id]) === 'place')).sort((a, b) => (after[a]?.x ?? 0) - (after[b]?.x ?? 0) || (after[a]?.y ?? 0) - (after[b]?.y ?? 0));
  const room = rest.filter((id) => !places.includes(id) && moved(before[id], after[id]) !== null);
  const groups = [...spec.groups, ...places.map((id) => [id])];
  const end = room.length > 0 ? 0.75 : 1;
  // n windows of one length, each starting when the one before is (1 − overlap) done, fill [0, end].
  const length = groups.length > 0 ? end / (1 + (1 - spec.overlap) * (groups.length - 1)) : 0;
  const windows = groups.flatMap((group, index) => group.map((id) => [id, { start: round(index * length * (1 - spec.overlap)), end: round(index * length * (1 - spec.overlap) + length) }] as const));
  return { ...Object.fromEntries(windows), ...stagger(room, groups.length > 0 ? 0.45 : 0, 1) };
}

/** Where a slot's element waits before it grows into its place. */
export function grownFrom(box: ElementState): ElementState {
  return { ...box, x: box.x + box.width * 0.3, y: box.y + box.height * 0.3, width: box.width * 0.4, height: box.height * 0.4, opacity: 0 };
}
