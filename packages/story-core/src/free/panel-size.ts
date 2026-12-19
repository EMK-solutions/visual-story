import type { Element, ElementState } from '../types';
import type { Box, Size } from '../verbs/arrange';
import type { Measuring } from '../measure';
import { bodyHeight, oneLineNeed } from '../text-lines';
import { textKindOf } from '../text-styles';
import type { ArrangeLayout, ArrangedCell } from './arrange';
import { PANEL_TYPES, type AxisRule, type PanelType } from './panel-types';
import { stretchAxes } from '../child-stretch';
import type { AutoAxes } from '../areas/types';

export { stretchAxes } from '../child-stretch';

/**
 * A panel's size in the cell its area gives it (TM P8, D3): the rule of its type on each axis, overridden by the `sizing`
 * it writes, and the units its words ask for (D5).
 */

/** A written axis: `shape`, `fill`, `hug` (shape, grown for its words: labels on width, bodies on height), or a share of the cell 0.1 to 1. */
export type AxisSizing = 'shape' | 'fill' | 'hug' | number;
export interface PanelSizing {
  width?: AxisSizing;
  height?: AxisSizing;
  match?: string;
}
export const SIZING_SHARE = { least: 0.1, most: 1 } as const;
export const MATCH_NAME_LENGTH = 40;

const SIZING_FIELDS = ['width', 'height', 'match'] as const;
const AXES = ['width', 'height'] as const;
const AXIS_WORDS: readonly AxisSizing[] = ['shape', 'fill', 'hug'];

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

function readAxis(value: unknown): AxisSizing | undefined {
  if (typeof value === 'number') return Number.isFinite(value) && value >= SIZING_SHARE.least && value <= SIZING_SHARE.most ? value : undefined;
  return AXIS_WORDS.find((word) => word === value);
}

/** Reads a panel's `sizing`; `{}` reads as none. */
export function readPanelSizing(value: unknown, panelId: string): { sizing?: PanelSizing; faults: string[] } {
  if (value === undefined) return { faults: [] };
  if (!isRecord(value)) return { faults: [`Panel "${panelId}": "sizing" is an object such as { "width": "fill" }.`] };
  const faults = Object.keys(value)
    .filter((key) => !SIZING_FIELDS.some((field) => field === key))
    .map((key) => `Panel "${panelId}": "sizing" has no field "${key}"; its fields are width, height and match.`);
  const sizing: PanelSizing = {};
  for (const axis of AXES) {
    if (value[axis] === undefined) continue;
    const read = readAxis(value[axis]);
    if (read === undefined) faults.push(`Panel "${panelId}": "sizing.${axis}" is "shape", "fill", "hug" or a share of the cell from ${SIZING_SHARE.least} to ${SIZING_SHARE.most}.`);
    else sizing[axis] = read;
  }
  if (value.match !== undefined) {
    const { match } = value;
    if (typeof match !== 'string' || match.trim() === '' || match.length > MATCH_NAME_LENGTH) faults.push(`Panel "${panelId}": "sizing.match" is a name of at most ${MATCH_NAME_LENGTH} characters.`);
    else sizing.match = match;
  }
  if (faults.length > 0) return { faults };
  return Object.keys(sizing).length === 0 ? { faults } : { sizing, faults };
}

/** One axis as the engine uses it: a rule or a share, and whether its words may grow it. */
export interface AxisPlan {
  rule: AxisRule | { share: number };
  grows: boolean;
}

/** A panel as it is sized in one picture: its type in that picture (D7), its axes after `sizing`, its units and the units its words ask for (D5). */
export interface PanelPlan {
  type: PanelType;
  width: AxisPlan;
  height: AxisPlan;
  match?: string;
  units: Size;
  hugged: Size;
  /**
   * The direct `body` children of a panel that grows on height, in its units, while its height is not yet decided (D5):
   * the first key picture that places it decides (TM P8.fix, X2), and the plans of the other pictures carry that height without them.
   */
  bodies?: ReadonlyArray<{ text: string; box: Box }>;
}
export type PanelPlans = ReadonlyMap<string, PanelPlan>;

function axisPlan(type: PanelType, axis: 'width' | 'height', written: AxisSizing | undefined): AxisPlan {
  if (typeof written === 'number') return { rule: { share: written }, grows: false };
  if (written === 'hug') return { rule: 'shape', grows: true };
  if (written !== undefined) return { rule: written, grows: false };
  const row = PANEL_TYPES[type];
  return { rule: row[axis], grows: row.grows[axis] !== undefined };
}

/** The plan of a panel: the type's row, each axis replaced by `sizing` where written (`shape` → shape; `fill` → fill; `hug` → shape, grows; share → share). */
export function panelPlan(type: PanelType, sizing: PanelSizing | undefined, units: Size, hugged: Size): PanelPlan {
  return {
    type,
    width: axisPlan(type, 'width', sizing?.width),
    height: axisPlan(type, 'height', sizing?.height),
    ...(sizing?.match !== undefined ? { match: sizing.match } : {}),
    units,
    hugged,
  };
}

/** What a plan measures a panel's words with (D5): the scene's elements, the children's places (fractions of their panel), the measurer. */
export interface PanelWords {
  elements: readonly Element[];
  places: ReadonlyMap<string, Box>;
  measuring: Measuring;
}

/** A child's place (fractions of its panel) in the panel's units. */
const inUnits = (place: Box, units: Size): Box => ({ x: place.x * units.width, y: place.y * units.height, width: place.width * units.width, height: place.height * units.height });

/**
 * The width a panel's one-line labels ask for, in its units (D5): each direct text child that is neither a `body` nor
 * written in two lines needs `oneLineNeed` at its box's height (its letters follow its box, so the need is in units); a
 * label whose span gains `g` > 0 of the extra width asks for `units.width + (need − width) / g`. At least `units.width`.
 */
export function huggedWidth(id: string, units: Size, words: PanelWords): number {
  let width = units.width;
  for (const child of words.elements) {
    const { content } = child;
    const place = words.places.get(child.id);
    if (child.parentId !== id || place === undefined || content.kind !== 'text' || content.style === 'body' || content.lines === 2) continue;
    const box = inUnits(place, units);
    const gain = spanGain(box.x, box.x + box.width, units.width);
    if (gain <= 0) continue;
    const need = oneLineNeed(words.measuring, content.text, box.height, textKindOf(content), child.look?.weight);
    width = Math.max(width, units.width + (need - box.width) / gain);
  }
  return width;
}

/** The direct `body` children of panel `id`, in its units. */
function bodiesOf(id: string, units: Size, words: PanelWords): Array<{ text: string; box: Box }> {
  return words.elements.flatMap((child) => {
    const place = words.places.get(child.id);
    const { content } = child;
    return child.parentId === id && place !== undefined && content.kind === 'text' && content.style === 'body' ? [{ text: content.text, box: inUnits(place, units) }] : [];
  });
}

/** A plan with the units its words ask for: the width of its labels when it grows on width, its bodies when it grows on height (D5). */
export function withWords(plan: PanelPlan, id: string, words: PanelWords | undefined): PanelPlan {
  if (words === undefined) return plan;
  const width = plan.width.grows ? huggedWidth(id, plan.units, words) : plan.units.width;
  const bodies = plan.height.grows ? bodiesOf(id, plan.units, words) : [];
  if (width <= plan.units.width && bodies.length === 0) return plan;
  return { ...plan, hugged: { width: Math.max(width, plan.units.width), height: plan.hugged.height }, ...(bodies.length > 0 ? { bodies } : {}) };
}

/**
 * The height a panel's bodies ask for, in its units (D5), placed at `s0` (the scale of its units in its cell) on a paper
 * `paperWidth` wide (world units): each body wraps at its world width (its own width at `s0`, plus its share of the extra
 * paper), its letters 30 px whatever the scale, so it needs `bodyHeight / s0` units; a body whose span gains `g` > 0 of the
 * extra height asks for `units.height + (need − height) / g`. At least `units.height`.
 */
export function huggedHeight(plan: PanelPlan, bodies: ReadonlyArray<{ text: string; box: Box }>, paperWidth: number, s0: number, measuring: Measuring): number {
  const { units } = plan;
  let height = units.height;
  for (const { text, box } of bodies) {
    const gain = spanGain(box.y, box.y + box.height, units.height);
    if (gain <= 0) continue;
    const worldWidth = box.width * s0 + spanGain(box.x, box.x + box.width, units.width) * (paperWidth - units.width * s0);
    const need = bodyHeight(measuring, text, worldWidth) / s0;
    height = Math.max(height, units.height + (need - box.height) / gain);
  }
  return height;
}

/** The plan with its height decided: `hugged.height` set, its bodies no longer measured. */
export function withDecidedHeight(plan: PanelPlan, height: number): PanelPlan {
  const { bodies: _bodies, ...rest } = plan;
  return { ...rest, hugged: { width: plan.hugged.width, height } };
}

/**
 * The plans of a scene's panels from their types and `sizing` (D3). `words`: what their labels are measured with, for the
 * panels that grow on width (D5); omitted, `hugged` is their units.
 */
export function resolvedPlans(types: ReadonlyMap<string, PanelType>, sizings: ReadonlyMap<string, PanelSizing>, sizes: ReadonlyMap<string, Size>, words?: PanelWords): PanelPlans {
  const plans = new Map<string, PanelPlan>();
  for (const [id, type] of types) {
    const units = sizes.get(id);
    if (units !== undefined) plans.set(id, withWords(panelPlan(type, sizings.get(id), units, units), id, words));
  }
  return plans;
}

/**
 * The plans of one picture (D7): a panel drawn as another type than its own takes the plan of that type (`planOf`); the
 * rest keep theirs. `plans` itself when no panel changes type.
 */
export function typedPlans(plans: PanelPlans, drawnAs: ReadonlyMap<string, PanelType>, planOf: (id: string, type: PanelType) => PanelPlan | undefined): PanelPlans {
  const changed = [...drawnAs].flatMap(([id, type]) => {
    const plan = plans.get(id)?.type === type ? undefined : planOf(id, type);
    return plan === undefined ? [] : [[id, plan] as const];
  });
  return changed.length === 0 ? plans : new Map([...plans, ...changed]);
}

/** The sizes with each growing panel at the units its words ask for (D5), so an `auto` track gives it room; `sizes` itself when none grows. */
export function huggedSizes(sizes: ReadonlyMap<string, Size>, plans: PanelPlans): ReadonlyMap<string, Size> {
  const grown = [...plans].filter(([id, plan]) => sizes.has(id) && (plan.hugged.width !== plan.units.width || plan.hugged.height !== plan.units.height));
  if (grown.length === 0) return sizes;
  return new Map([...sizes, ...grown.map(([id, plan]) => [id, plan.hugged] as const)]);
}

type CellAlign = 'start' | 'center' | 'end';
export const alignShare = (align: CellAlign | undefined): number => (align === 'start' ? 0 : align === 'end' ? 1 : 0.5);

/** A box of `size`'s proportions, as large as `cell` allows, placed in it by `align` (`free/arrange.ts`'s `contain`). */
export function fitted(cell: Box, size: Size, align: CellAlign | undefined): Box {
  const scale = Math.min(cell.width / size.width, cell.height / size.height);
  const width = size.width * scale;
  const height = size.height * scale;
  const share = alignShare(align);
  return { x: cell.x + (cell.width - width) * share, y: cell.y + (cell.height - height) * share, width, height };
}

/** Does a rule take the cell's length on this axis: always for `fill`; in a spread line, grid for `line`; across a spread line or in a grid for `across`. */
function takesCell(rule: AxisRule, axis: 'width' | 'height', layout: ArrangeLayout, spread: boolean): boolean {
  if (rule === 'fill') return true;
  if (!spread || rule === 'shape') return false;
  if (rule === 'line') return true;
  return layout === 'grid' || (layout === 'row' && axis === 'height') || (layout === 'column' && axis === 'width');
}

/** An `auto` track as a cell's arrangement reads it (TM P8.fix, X1): its axes, and the unit its contents' needs were measured at. */
export interface AutoTrack extends AutoAxes {
  unit: number;
}

/** A length this much over the cell (a share of it) still fits: float error. */
const FIT_TOLERANCE = 1e-9;
const otherAxis = (axis: 'width' | 'height'): 'width' | 'height' => (axis === 'width' ? 'height' : 'width');

/**
 * The size a panel's box takes its scale from (TM P8.fix X1, P8.fix2): its units, or, when it grows on an axis whose track
 * is `auto` (fit-content), the units its words ask for. The `auto` track's room then makes it longer on that axis, its
 * letters at their size, rather than scaling the whole panel up. That holds only when the cell holds the grown length on
 * that axis at the scale its other axis gives (at most the unit the track's needs were measured at), as `contentNeeds`
 * sized the track. A track capped below that need (`AUTO_MOST`) would scale the grown panel down, its body wrapping
 * narrower and cut: the plain rule then, its growth capped at the cell.
 */
function scaleBase(plan: PanelPlan, auto: AutoTrack | undefined, cell: Box): Size {
  const axes = auto === undefined ? [] : AXES.filter((axis) => plan[axis].grows && auto[axis]);
  if (auto === undefined || axes.length === 0) return plan.units;
  const hugged = { width: Math.max(plan.units.width, plan.hugged.width), height: Math.max(plan.units.height, plan.hugged.height) };
  const holds = axes.every((axis) => {
    const scale = Math.min(auto.unit, cell[otherAxis(axis)] / hugged[otherAxis(axis)]);
    return hugged[axis] * scale <= cell[axis] * (1 + FIT_TOLERANCE);
  });
  return holds ? hugged : plan.units;
}

/** The scale of `size` in `cell`, as large as the cell allows. */
const scaleIn = (cell: Box, size: Size): number => Math.min(cell.width / size.width, cell.height / size.height);

/** The scale of a panel's base in `cell`, at most `most` (the scale of its entry in an `auto` track, X1). */
const scaleOf = (cell: Box, base: Size, most: number | undefined): number => Math.min(scaleIn(cell, base), most ?? Infinity);

/**
 * The scale a panel would take in `cell` by itself (its base, `scaleBase`, as large as the cell allows): an entry in an
 * `auto` track gives all its panels the smallest of these (`plannedBox`'s `most`), the scale the track was sized at, so
 * their letters keep one size (TM P8.fix2).
 */
export function ownScale(cell: Box, plan: PanelPlan, auto: AutoTrack | undefined): number {
  return scaleIn(cell, scaleBase(plan, auto, cell));
}

/** One axis of a planned box: its length, or `shape` when it is the length of its base (`scaleBase`) at their scale in the cell. */
function plannedLength(plan: PanelPlan, axis: 'width' | 'height', cell: Box, base: Size, layout: ArrangeLayout, spread: boolean, scale: number): number | 'shape' {
  const { rule, grows } = plan[axis];
  const shapeLength = base[axis] * scale;
  const length = typeof rule === 'object' ? rule.share * cell[axis] : takesCell(rule, axis, layout, spread) ? cell[axis] : shapeLength;
  // Its words grow it only past its rule's length, up to the cell (D5); a length the rule gives stays bit for bit.
  const wanted = plan.hugged[axis] * scale;
  const grown = grows && wanted > length ? Math.min(cell[axis], wanted) : length;
  return typeof rule !== 'object' && !takesCell(rule, axis, layout, spread) && grown === shapeLength ? 'shape' : grown;
}

/** A plan that keeps a decided height as its least: it grows on height to it, whatever its type's rule (B5). */
const withLeastHeight = (plan: PanelPlan, height: number): PanelPlan => ({ ...plan, height: { ...plan.height, grows: true }, hugged: { width: plan.hugged.width, height } });

/**
 * The plans with the heights `heights` decided (D5): a panel still measuring its bodies takes its decided height. Once decided,
 * the height is the panel's least height in its units whatever type it is drawn as (TM P8.fix, B5): a panel of a type that
 * does not grow is made that tall, up to its cell. `plans` itself when none changes.
 */
export function decidedPlans(plans: PanelPlans, heights: Readonly<Record<string, number>> | ReadonlyMap<string, number>): PanelPlans {
  const entries = heights instanceof Map ? [...heights] : Object.entries(heights);
  const decided = entries.flatMap(([id, height]) => {
    const plan = plans.get(id);
    if (plan === undefined) return [];
    if (plan.bodies !== undefined) return [[id, withDecidedHeight(plan, height)] as const];
    return height > plan.hugged.height ? [[id, withLeastHeight(plan, height)] as const] : [];
  });
  return decided.length === 0 ? plans : new Map([...plans, ...decided]);
}

/**
 * The box of a panel in `cell` and, for a panel whose bodies are still to be measured, the height they ask for in its units
 * (D5): its width is planned first, its bodies wrap at it, then its height is planned with them. `auto` and `most`: as
 * `plannedBox`.
 */
export function plannedBoxWithBodies(cell: Box, plan: PanelPlan, layout: ArrangeLayout, spread: boolean, align: CellAlign | undefined, measuring: Measuring, auto?: AutoTrack, most?: number): { box: Box; isShape: boolean; huggedHeight?: number } {
  const first = plannedBox(cell, plan, layout, spread, align, auto, most);
  if (plan.bodies === undefined || plan.bodies.length === 0) return first;
  const s0 = scaleOf(cell, scaleBase(plan, auto, cell), most);
  const height = huggedHeight(plan, plan.bodies, first.box.width, s0, measuring);
  const planned = height > plan.hugged.height ? plannedBox(cell, withDecidedHeight(plan, height), layout, spread, align, auto, most) : first;
  return { ...planned, huggedHeight: height };
}

/**
 * The panel's box in `cell` (D3). `spread`: the cell is one of a spread row, column or grid; `layout`: which. `auto`: the
 * cell's `auto` track; a panel that grows on one of its axes takes its scale from the size its words ask for, where the cell
 * holds it (X1, `scaleBase`). `most`: the largest scale its units may take, the scale of its entry in an `auto` track
 * (`ownScale`). When both axes keep the shape of the units at the scale the cell allows, the box is `fitted`'s, bit for
 * bit, and `isShape` is true.
 */
export function plannedBox(cell: Box, plan: PanelPlan, layout: ArrangeLayout, spread: boolean, align?: CellAlign, auto?: AutoTrack, most?: number): { box: Box; isShape: boolean } {
  const base = scaleBase(plan, auto, cell);
  const scale = scaleOf(cell, base, most);
  const width = plannedLength(plan, 'width', cell, base, layout, spread, scale);
  const height = plannedLength(plan, 'height', cell, base, layout, spread, scale);
  const isUnits = base.width === plan.units.width && base.height === plan.units.height;
  const isWhole = scale === scaleIn(cell, base);
  if (width === 'shape' && height === 'shape' && isWhole) return { box: fitted(cell, base, align), isShape: isUnits };
  const w = width === 'shape' ? base.width * scale : width;
  const h = height === 'shape' ? base.height * scale : height;
  const share = alignShare(align);
  return { box: { x: cell.x + (cell.width - w) * share, y: cell.y + (cell.height - h) * share, width: w, height: h }, isShape: false };
}

/**
 * What the advice of one picture's faults knows of its panels (TM P8.fix B2, P8.fix2): those that could still grow on each
 * axis in the cell it gives them; those it places in a cell at all (the rest it places by their own box: `free`, `slots`,
 * a diagram, `states`, a parent panel); and those whose box is wider for its height than their units, so their width
 * follows their cell while their letters follow their height.
 */
export interface PanelRoom {
  width: ReadonlySet<string>;
  height: ReadonlySet<string>;
  cell: ReadonlySet<string>;
  wide: ReadonlySet<string>;
}

/** A picture whose panels have no room: none in a cell. */
export const NO_ROOM: PanelRoom = { width: new Set(), height: new Set(), cell: new Set(), wide: new Set() };

/** A panel room as `ExpandedScene.room` stores it. */
export interface StoredRoom {
  width: string[];
  height: string[];
  cell: string[];
  wide: string[];
}

export const storedRoom = (room: PanelRoom): StoredRoom => ({ width: [...room.width], height: [...room.height], cell: [...room.cell], wide: [...room.wide] });

/** The panels with room in a picture from two placers: its areas and its own `arrange`. */
export const joinedRoom = (a: PanelRoom | undefined, b: PanelRoom): PanelRoom => {
  if (a === undefined) return b;
  const join = (key: keyof PanelRoom): Set<string> => new Set([...a[key], ...b[key]]);
  return { width: join('width'), height: join('height'), cell: join('cell'), wide: join('wide') };
};

/** A box this much shorter than its cell (a share of the cell) still has room. */
const ROOM_TOLERANCE = 1e-6;

/**
 * The panels whose box is shorter than their cell on an axis on which their plan does not grow (B2): `hug` would let their
 * words make them longer there. A panel already growing on that axis, or as long as its cell, has no room.
 */
export function roomToGrow(cells: Readonly<Record<string, ArrangedCell>>, boxes: Readonly<Record<string, Box>>, plans: PanelPlans): PanelRoom {
  const hasRoom = (axis: 'width' | 'height') => (id: string): boolean => {
    const [cell, box, plan] = [cells[id]?.cell, boxes[id], plans.get(id)];
    return cell !== undefined && box !== undefined && plan !== undefined && !plan[axis].grows && box[axis] < cell[axis] * (1 - ROOM_TOLERANCE);
  };
  const ids = Object.keys(cells).filter((id) => plans.has(id) && boxes[id] !== undefined);
  const isWide = (id: string): boolean => {
    const [box, plan] = [boxes[id], plans.get(id)];
    return box !== undefined && plan !== undefined && box.height > 0 && box.width / box.height > (plan.units.width / plan.units.height) * (1 + ROOM_TOLERANCE);
  };
  return { width: new Set(ids.filter(hasRoom('width'))), height: new Set(ids.filter(hasRoom('height'))), cell: new Set(ids), wide: new Set(ids.filter(isWide)) };
}

/** An axis counts as stretched when the paper is longer than the units at their scale by more than this share of it. */
const STRETCH_TOLERANCE = 1e-9;

/** Where an edge `e` of an axis of length `length` lies: 0 in its first third (an edge at exactly a third included), 1 in its last, 0.5 between. */
const thirdOf = (edge: number, length: number): number => (edge <= length / 3 ? 0 : edge >= (length * 2) / 3 ? 1 : 0.5);

/** The share of the extra length an edge-to-edge span gets under `map`: a(end) − a(start), a = 0, 0.5 or 1 by third. */
export function spanGain(start: number, end: number, length: number): number {
  return thirdOf(end, length) - thirdOf(start, length);
}

interface AxisMap {
  /** Units of the axis, the paper's length, the scale of the units in the paper. */
  length: number;
  paper: number;
  scale: number;
  /** Every coordinate maps to the middle: no child can take room on this axis. */
  centred: boolean;
}

/** A coordinate of the units, mapped to the paper by the side it is near (D4). */
function mapped(edge: number, axis: AxisMap): number {
  const { length, paper, scale } = axis;
  const third = axis.centred ? 0.5 : thirdOf(edge, length);
  if (third === 0) return edge * scale;
  if (third === 1) return paper - (length - edge) * scale;
  return paper / 2 + (edge - length / 2) * scale;
}

/** One axis of a child's place: its start and length, as fractions of the paper. */
function spreadSpan(start: number, size: number, grows: boolean, axis: AxisMap): { start: number; size: number } {
  const from = start * axis.length;
  const to = (start + size) * axis.length;
  if (grows && !axis.centred) {
    const first = mapped(from, axis);
    return { start: first / axis.paper, size: (mapped(to, axis) - first) / axis.paper };
  }
  const length = (to - from) * axis.scale;
  const centre = mapped((from + to) / 2, axis);
  return { start: (centre - length / 2) / axis.paper, size: length / axis.paper };
}

/** Children's fractions of `units` → fractions of a paper of size `paper` (D4). An axis that is not stretched keeps its fractions as written. */
export function spreadPlaces(children: ReadonlyArray<{ element: Element; place: Box }>, units: Size, paper: Size): Map<string, Box> {
  const scale = Math.min(paper.width / units.width, paper.height / units.height);
  const isStretched = (key: 'width' | 'height') => paper[key] - units[key] * scale > STRETCH_TOLERANCE * paper[key];
  const axisOf = (key: 'width' | 'height'): AxisMap | null =>
    isStretched(key) ? { length: units[key], paper: paper[key], scale, centred: !children.some(({ element }) => stretchAxes(element)[key]) } : null;
  const across = axisOf('width');
  const down = axisOf('height');
  const out = new Map<string, Box>();
  for (const { element, place } of children) {
    const grows = stretchAxes(element);
    const x = across ? spreadSpan(place.x, place.width, grows.width, across) : { start: place.x, size: place.width };
    const y = down ? spreadSpan(place.y, place.height, grows.height, down) : { start: place.y, size: place.height };
    out.set(element.id, { x: x.start, y: y.start, width: x.size, height: y.size });
  }
  return out;
}

/** A state with a box; a written state may be anything, `null` included. */
const hasBox = (state: ElementState | null | undefined): state is ElementState & Box =>
  typeof state === 'object' && state !== null && [state.x, state.y].every((value) => typeof value === 'number') && [state.width, state.height].every((value) => typeof value === 'number' && value > 0);

/**
 * The places of the children of every panel whose box has another shape than its units (D4), in element order (a panel
 * before its children), a nested panel by its world shape. `places`: the children's fractions of their panel's units;
 * `units`: each panel's; `skip`: panels with places of their own (the compact look). Panels of their units' shape are left out.
 */
export function spreadChildren(states: Readonly<Record<string, ElementState>>, places: ReadonlyMap<string, Box>, units: ReadonlyMap<string, Size>, elements: readonly Element[], skip: ReadonlySet<string>): Map<string, Box> {
  const out = new Map<string, Box>();
  const worlds = new Map<string, Size>();
  const childrenOf = new Map<string, Element[]>();
  for (const element of elements) if (element.parentId !== undefined && places.has(element.id)) childrenOf.set(element.parentId, [...(childrenOf.get(element.parentId) ?? []), element]);
  for (const element of elements) {
    const own = units.get(element.id);
    const world = worldSize(element, states, worlds, out, places);
    if (world === undefined) continue;
    worlds.set(element.id, world);
    const children = childrenOf.get(element.id);
    if (own === undefined || children === undefined || skip.has(element.id)) continue;
    const spread = spreadPlaces(children.map((child) => ({ element: child, place: places.get(child.id) as Box })), own, world);
    const changed = children.some((child) => !sameBox(spread.get(child.id), places.get(child.id)));
    if (changed) for (const [id, box] of spread) out.set(id, box);
  }
  return out;
}

/** The size of an element in the world: its own box at the top, its place in its parent's world size below. */
function worldSize(element: Element, states: Readonly<Record<string, ElementState>>, worlds: ReadonlyMap<string, Size>, spread: ReadonlyMap<string, Box>, places: ReadonlyMap<string, Box>): Size | undefined {
  if (element.parentId === undefined) {
    const state = states[element.id];
    return hasBox(state) ? { width: state.width, height: state.height } : undefined;
  }
  const parent = worlds.get(element.parentId);
  const place = spread.get(element.id) ?? places.get(element.id);
  return parent && place ? { width: place.width * parent.width, height: place.height * parent.height } : undefined;
}

const sameBox = (a: Box | undefined, b: Box | undefined): boolean => a !== undefined && b !== undefined && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
