import type { Element, ElementState, Frame } from '../types';
import type { Box } from '../verbs/arrange';
import type { ArrangedCell, KnownSizes } from '../free/arrange';
import { decidedPlans, huggedSizes, type PanelPlans } from '../free/panel-size';
import { NO_ROOM, roomToGrow, type PanelRoom } from '../free/panel-room';
import { readRenamedField } from '../free/aliases';
import { naturalSize } from '../verbs/children';
import { ESTIMATE_MEASURING, type Measuring } from '../measure';
import { compactIds, compactSize, type CompactHistory } from './compact';
import { idsOf, placeContents } from './contents';
import { withKept, without } from './continuity';
import { drawnParts, withLines, type DrawnParts } from './drawn';
import { contentNeeds } from './needs';
import { areaTree, type AreaTree } from './parse';
import { resolveAreas, type ResolvedGrid } from './resolve';
import { diagramIds } from './diagram';
import { cornerBoxes, cornerFaults, pinnedTwice, pinTarget, readPin, withLeafPins, type PinCorner, type PinSpec } from './pin';
import { readAreasSpec, readContents } from './schema';
import { isDiagramContents, type AreaContents, type AreaRole, type AreaShow, type ResolvedArea, type SnapshotArea } from './types';
import { withTextVersions } from './texts';
import { readWalkthrough, withWalkthrough } from './walkthrough';

/**
 * One picture with areas measured: its areas in the view (or the camera window), the contents in effect
 * (kept ones included, D8), the boxes they give, the backdrops and dividers the engine draws, and the areas
 * as the project stores them (`Snapshot.areas`).
 */

export interface PictureContext {
  elements: readonly Element[];
  sizes: KnownSizes;
  /** The frame the picture's camera fills: its viewport (`frameOfViewport`), the output without a staging. */
  frame: Frame;
  /** The previous picture with areas in the chain (D9). */
  before?: ResolvedPicture;
  /** What the engine drew for the scene's earlier pictures, by id: a backdrop with another look takes a new id (D12). */
  drawn?: ReadonlyMap<string, Element>;
  /** The version of each text whose words this picture changes (`texts`, F10), by the text's id. */
  texts?: Readonly<Record<string, string>>;
  /** The measurer and font the texts of the picture are measured with (needs, cells, compact panels, pins); omitted: the estimate. */
  measuring?: Measuring;
  /** The panels' plans: their type and `sizing` (TM P8.4). */
  plans?: PanelPlans;
}

export interface ResolvedPicture {
  id: string;
  areas: ResolvedArea[];
  grids: ResolvedGrid[];
  /** The contents in effect, kept ones included (D8). */
  contents: Readonly<Record<string, AreaContents>>;
  /** The show entries in effect, kept ones included. */
  show: Readonly<Record<string, AreaShow>>;
  /** The leaf each placed element is in. */
  leafOf: ReadonlyMap<string, string>;
  /** Computed boxes of placed elements; `shown` as in `placeContents`. */
  boxes: (shown?: ReadonlySet<string>) => Record<string, Box>;
  slots: Array<Record<string, unknown>>;
  drawn: DrawnParts;
  stored: SnapshotArea[];
  /** The panels in their compact look (F7). */
  compact: ReadonlySet<string>;
  /** The compact panels whose cell was smaller than their compact size: their children take `compactPlacesIn` their box (D8, TM P8.9). */
  cappedCompact: ReadonlySet<string>;
  /** The heights, in their units, the bodies of panels asked for in this picture (D5, TM P8.6). */
  hugHeights: Readonly<Record<string, number>>;
  /** The panels that could still grow on each axis in their cell (TM P8.fix, B2): the faults offer `hug` only for them. */
  room: PanelRoom;
  /** The history before, overlaid with this picture's placements. */
  history: CompactHistory;
  /** The corner pins in effect: this picture's and those of the pictures before that it does not place (F9). */
  pins: Readonly<Record<string, PinCorner>>;
  /** The ids of the picture's `walkthrough`, in order; empty without one (F8). */
  walkthrough: readonly string[];
  /** The leaves whose contents the picture keeps from the picture before (D8). */
  kept: readonly string[];
  faults: string[];
}

type Json = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const entries = (value: unknown): unknown[] => (value === undefined ? [] : Array.isArray(value) ? value : [value]);
const isBox = (value: unknown): value is Box =>
  typeof value === 'object' && value !== null && ['x', 'y', 'width', 'height'].every((key) => typeof (value as Json)[key] === 'number');

/** A picture that could not be measured: only its faults. */
const faulty = (id: string, faults: string[]): ResolvedPicture => ({
  id,
  areas: [],
  grids: [],
  contents: {},
  show: {},
  leafOf: new Map(),
  boxes: () => ({}),
  slots: [],
  drawn: { elements: [], states: {}, backdrops: {}, lines: {} },
  stored: [],
  compact: new Set(),
  cappedCompact: new Set(),
  hugHeights: {},
  room: NO_ROOM,
  history: new Map(),
  pins: {},
  walkthrough: [],
  kept: [],
  faults,
});

const storedArea = (area: ResolvedArea, idsByLeaf: Readonly<Record<string, string[]>>): SnapshotArea => ({
  name: area.name,
  role: area.role,
  level: area.level,
  ...(area.parent === undefined ? {} : { parent: area.parent }),
  box: area.box,
  ...(area.isLeaf ? { ids: idsByLeaf[area.name] ?? [] } : {}),
});

/** Ids the snapshot places with its own `arrange` and `slots`: a kept area leaves them to those. */
export function placedOutside(snapshot: Json, where: string): Set<string> {
  const slots = readRenamedField(snapshot, 'slots', where).value;
  const ids = [...entries(snapshot.arrange), ...entries(slots)].flatMap((entry) => (isRecord(entry) && Array.isArray(entry.ids) ? entry.ids : []));
  return new Set(ids.filter((id): id is string => typeof id === 'string'));
}

/** The centre of a box written in full in `states`, or undefined. */
function writtenCentre(states: unknown, id: string): { x: number; y: number } | undefined {
  const state = isRecord(states) ? states[id] : undefined;
  return isBox(state) ? { x: state.x + state.width / 2, y: state.y + state.height / 2 } : undefined;
}

/** Kept leaves (D8) without the ids the picture's own `states` move away (a full box whose centre lies outside the leaf); null when none moves. */
function withoutMovedAway(contents: Readonly<Record<string, AreaContents>>, kept: readonly string[], areas: readonly ResolvedArea[], states: unknown): Record<string, AreaContents> | null {
  const isAway = (id: string, box: Box): boolean => {
    const centre = writtenCentre(states, id);
    return centre !== undefined && (centre.x < box.x || centre.x > box.x + box.width || centre.y < box.y || centre.y > box.y + box.height);
  };
  let isChanged = false;
  const next = Object.entries(contents).flatMap(([name, entry]): Array<[string, AreaContents]> => {
    const box = areas.find((area) => area.name === name)?.box;
    if (!kept.includes(name) || box === undefined) return [[name, entry]];
    const away = new Set(idsOf(entry).filter((id) => isAway(id, box)));
    if (away.size === 0) return [[name, entry]];
    isChanged = true;
    const left = without(entry, away);
    return left === null ? [] : [[name, left]];
  });
  return isChanged ? Object.fromEntries(next) : null;
}

/** The presets that write contents (F8, F9), applied in the order of *Design, P5.4*, with D8 between them. */
function presetContents(snapshot: Json, tree: AreaTree, written: Readonly<Record<string, AreaContents>>, context: PictureContext, where: string) {
  const { before } = context;
  const walk = readWalkthrough(snapshot.walkthrough, where);
  const walked = walk.walkthrough === null ? { contents: { ...written }, faults: [] } : withWalkthrough(tree, written, walk.walkthrough, where);
  const read = readPin(snapshot.pin, where, context.elements);
  const pin: PinSpec | null = read.pin;
  const target = pin === null ? { faults: [] } : pinTarget(tree, pin, where);
  const pinned = pin?.ids ?? [];
  const twice = pin === null ? [] : pinnedTwice(walked.contents, pinned, target.leaf, where);
  const isWritten = target.leaf !== undefined && walked.contents[target.leaf] !== undefined;
  const early = isWritten && target.leaf !== undefined ? withLeafPins(walked.contents, target.leaf, pinned, where) : { contents: walked.contents, faults: [] };
  const outside = placedOutside(snapshot, where);
  const kept = withKept(tree, early.contents, before, new Set([...outside, ...pinned]));
  const late = !isWritten && target.leaf !== undefined ? withLeafPins(kept.contents, target.leaf, pinned, where) : { contents: kept.contents, faults: [] };
  const placed = new Set([...outside, ...Object.values(late.contents).flatMap(idsOf)]);
  const carried = Object.entries(before?.pins ?? {}).filter(([id]) => !placed.has(id) && !pinned.includes(id));
  const own = target.corner === undefined ? [] : pinned.map((id) => [id, target.corner] as const);
  const faults = [...walk.faults, ...walked.faults, ...read.faults, ...target.faults, ...twice, ...early.faults, ...late.faults];
  return { contents: late.contents, show: kept.show, kept: kept.kept, pins: Object.fromEntries([...carried, ...own]) as Record<string, PinCorner>, leafPins: target.leaf === undefined ? [] : pinned, walkthrough: walk.walkthrough?.ids ?? [], faults };
}

/** The leaf of each id the contents place, before they are placed. */
const leavesOf = (contents: Readonly<Record<string, AreaContents>>): Map<string, string> =>
  new Map(Object.entries(contents).flatMap(([leaf, entry]) => idsOf(entry).map((id) => [id, leaf] as const)));

/** The sizes with the compact panels at their compact size (F7), and the compact ids that have one. */
function compactSizes(input: { leafOf: ReadonlyMap<string, string>; roles: Readonly<Record<string, AreaRole>>; before?: ResolvedPicture; pinned: ReadonlySet<string> }, context: PictureContext, measuring: Measuring) {
  const { elements, sizes } = context;
  const candidates = compactIds(input.leafOf, (leaf) => input.roles[leaf] ?? 'section', input.before?.history, input.pinned, sizes);
  const next = new Map(sizes);
  const compact = new Set<string>();
  for (const id of candidates) {
    const panel = elements.find((element) => element.id === id);
    const look = panel === undefined ? null : compactSize(panel, elements, measuring);
    if (look === null) continue;
    next.set(id, look.size);
    compact.add(id);
  }
  return { sizes: next, compact };
}

/** Design pixels: the height of a corner pin that is not a compact panel. */
const PIN_HEIGHT = 110;

/** The size a corner pin takes, design pixels: its known (or compact) size, else its natural one, 110 high at its own proportions. */
function pinSize(id: string, sizes: KnownSizes, elements: readonly Element[], measuring: Measuring): { width: number; height: number } {
  const element = elements.find((each) => each.id === id);
  const own = sizes.get(id) ?? (element === undefined ? { width: PIN_HEIGHT, height: PIN_HEIGHT } : naturalSize(element, elements, measuring));
  return own.height > 0 ? { width: (own.width * PIN_HEIGHT) / own.height, height: PIN_HEIGHT } : { width: PIN_HEIGHT, height: PIN_HEIGHT };
}
/** The contents of a picture before they are measured: presets, D8 and the title morph applied. */
function contentsInEffect(snapshot: Json, tree: AreaTree, written: Readonly<Record<string, AreaContents>>, context: PictureContext, where: string) {
  const preset = presetContents(snapshot, tree, written, context, where);
  const texted = context.texts === undefined ? { contents: preset.contents, faults: [] } : withTextVersions(preset.contents, tree, context.texts, where);
  return { ...preset, contents: texted.contents, faults: [...preset.faults, ...texted.faults] };
}

type InEffect = ReturnType<typeof contentsInEffect>;

/** The areas measured and the contents placed in them, the corner pins, and what the engine draws. */
function measuredPicture(snapshot: Json, tree: AreaTree, kept: InEffect, context: PictureContext, where: string) {
  const { frame, elements } = context;
  const measuring = context.measuring ?? ESTIMATE_MEASURING;
  const view = isBox(snapshot.camera) ? snapshot.camera : { x: 0, y: 0, width: frame.designWidth, height: frame.designHeight };
  const unit = view.width / frame.designWidth;
  const pinned = new Set([...kept.leafPins, ...Object.keys(kept.pins)]);
  const { sizes, compact } = compactSizes({ leafOf: leavesOf(kept.contents), roles: tree.roles, pinned, ...(context.before ? { before: context.before } : {}) }, context, measuring);
  const levels = new Map([...tree.byName].map(([name, node]) => [name, node.level]));
  const laidOut = (plans: PanelPlans | undefined) => {
    // D5 (TM P8.5): an `auto` track gives a panel that grows for its words the room they ask for; a compact panel sizes itself.
    const needSizes = huggedSizes(sizes, new Map([...(plans ?? [])].filter(([id]) => !compact.has(id))));
    const measure = (contents: Readonly<Record<string, AreaContents>>) => resolveAreas(tree, view, unit, contentNeeds({ contents, roles: new Map(Object.entries(tree.roles)), levels, elements, sizes: needSizes, unit, compact, measuring }), where);
    const measured = measure(kept.contents);
    const contents = withoutMovedAway(kept.contents, kept.kept, measured.areas, snapshot.states) ?? kept.contents;
    const layout = contents === kept.contents ? measured : measure(contents);
    const placeWith = (planned: PanelPlans | undefined, shown?: ReadonlySet<string>) => placeContents({ leaves: layout.areas, contents, elements, sizes, unit, where, compact, measuring, ...(planned ? { plans: planned } : {}), ...(shown ? { shown } : {}) });
    return { contents, layout, placeWith, placement: placeWith(plans) };
  };
  const first = laidOut(context.plans);
  // D5: the whole picture decides a panel's height; the steps of its reveal keep it. B4 (TM P8.fix): the picture is laid out
  // again with the heights it decided, so its `auto` tracks give them room as in every later picture, and two equal pictures are equal.
  const { hugHeights } = first.placement;
  const stepPlans = context.plans === undefined ? undefined : decidedPlans(context.plans, hugHeights);
  const isTaller = Object.entries(hugHeights).some(([id, height]) => height > (context.plans?.get(id)?.units.height ?? height));
  const { contents, layout, placeWith, placement: second } = isTaller ? laidOut(stepPlans) : first;
  const placement = { ...second, hugHeights };
  const place = (shown?: ReadonlySet<string>) => placeWith(stepPlans, shown);
  const corner = cornerBoxes(kept.pins, view, unit, (each) => pinSize(each, sizes, elements, measuring));
  const drawn = withLines(drawnParts(tree, layout, kept.show, unit, context.drawn), placement.lines);
  const names = new Set(elements.map((element) => element.id));
  const reserved = drawn.elements.filter((element) => names.has(element.id)).map((element) => `${where}: "${element.id}" is a name the engine uses for areas; rename the element.`);
  const faults = [...layout.faults, ...placement.faults, ...reserved, ...cornerFaults(corner, placement.boxes, where)];
  const room = pictureRoom(snapshot, contents, placement, new Map([...(stepPlans ?? [])].filter(([each]) => !compact.has(each))));
  return { contents, layout, place, placement, corner, drawn, compact, room, faults };
}

/**
 * The room of a picture's panels for the advice of its faults (B2, TM P8.fix3): a panel whose box `states` writes is placed
 * by that box, not by its cell or its diagram, so its advice follows the box it ends with.
 */
function pictureRoom(snapshot: Json, contents: Readonly<Record<string, AreaContents>>, placement: { cells: Readonly<Record<string, ArrangedCell>>; boxes: Readonly<Record<string, Box>> }, plans: PanelPlans): PanelRoom {
  const written = isRecord(snapshot.states) ? (snapshot.states as Readonly<Record<string, Partial<ElementState>>>) : {};
  const isPlaced = (id: string): boolean => !hasWrittenBox(written[id]);
  const cells = Object.fromEntries(Object.entries(placement.cells).filter(([id]) => isPlaced(id)));
  const diagram = new Set(Object.values(contents).flatMap((entry) => (isDiagramContents(entry) ? diagramIds(entry) : [])).filter(isPlaced));
  return roomToGrow(cells, placement.boxes, plans, diagram);
}

/** A snapshot's areas and contents measured; null when it has no `areas` (`null` counts as none). With faults, everything but `faults` is empty. */
export function resolvePicture(snapshot: Json, context: PictureContext): ResolvedPicture | null {
  if (snapshot.areas === undefined || snapshot.areas === null) return null;
  const id = String(snapshot.id);
  const where = `Snapshot "${id}"`;
  const read = readAreasSpec(snapshot.areas, where);
  const written = readContents(snapshot.contents, where);
  const built = read.spec === null ? { tree: null, faults: [] } : areaTree(read.spec, where);
  const early = [...read.faults, ...written.faults, ...built.faults];
  if (built.tree === null || early.length > 0) return faulty(id, early);
  const kept = contentsInEffect(snapshot, built.tree, written.contents, context, where);
  if (kept.faults.length > 0) return faulty(id, kept.faults);
  const { contents, layout, place, placement, corner, drawn, compact, room, faults } = measuredPicture(snapshot, built.tree, kept, context, where);
  if (faults.length > 0) return faulty(id, faults);
  const leafOf = new Map(Object.entries(placement.idsByLeaf).flatMap(([leaf, ids]) => ids.map((each) => [each, leaf] as const)));
  const roleOf = (leaf: string): AreaRole => layout.areas.find((area) => area.name === leaf)?.role ?? 'section';
  const history = new Map(context.before?.history);
  for (const [each, leaf] of leafOf) history.set(each, { role: roleOf(leaf), isCompact: compact.has(each) });
  return {
    id,
    areas: layout.areas,
    grids: layout.grids,
    contents,
    show: kept.show,
    leafOf,
    boxes: (shown) => ({ ...(shown === undefined ? placement.boxes : place(shown).boxes), ...corner }),
    slots: placement.slots,
    drawn,
    stored: layout.areas.map((area) => storedArea(area, placement.idsByLeaf)),
    compact,
    cappedCompact: new Set(placement.capped),
    hugHeights: placement.hugHeights,
    room,
    history,
    pins: kept.pins,
    walkthrough: kept.walkthrough,
    kept: kept.kept,
    faults: [],
  };
}

const hasWrittenBox = (state: Partial<ElementState> | undefined): boolean =>
  state !== undefined && ['x', 'y', 'width', 'height'].every((key) => typeof state[key as keyof ElementState] === 'number');

/** D3: a written box (all four numbers) wins; otherwise the computed box, with the written fields beyond the box on top and `opacity` 1 unless written. */
export function withExplicitBoxes(written: Readonly<Record<string, ElementState>>, computed: Readonly<Record<string, Box>>): Record<string, ElementState> {
  return Object.fromEntries(
    Object.entries(computed).map(([id, box]) => {
      const own = written[id] as Partial<ElementState> | undefined;
      const state = hasWrittenBox(own) ? { ...(own as ElementState) } : { ...own, ...box };
      return [id, { ...state, opacity: own?.opacity ?? 1 }];
    }),
  );
}
