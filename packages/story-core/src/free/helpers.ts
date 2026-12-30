import { DEMO_FRAME, type Element, type ElementState, type Frame, type Snapshot, type Transition } from '../types';
import { anchoredIn, keptAcross, viewAnchors, type PictureIndex } from '../areas/anchor-fields';
import { withSharedStatWidths } from '../areas/stat-widths';
import { compactChildren } from '../areas/compact';
import { shrunkLabels } from '../areas/overflow';
import { fadedStates, readDim, readLit } from '../areas/fade';
import { REVEAL_ONE_BY_ONE, REVEAL_TOGETHER, isOneByOne, oneByOneSteps, withAreaFields } from '../areas/free-fields';
import { resolvePicture, withExplicitBoxes, type ResolvedPicture } from '../areas/picture';
import type { Box } from '../verbs/arrange';
import { expandCards, type ScriptElement } from '../verbs/cards';
import { withChildren } from '../verbs/children';
import { arrangedWithCells, readArrange, type KnownSizes } from './arrange';
import { ESTIMATE_MEASURING, type Measuring } from '../measure';
import { expandPanels } from './panel';
import { decidedPlans, panelPlan, resolvedPlans, spreadChildren, typedPlans, withWords, type PanelPlan, type PanelPlans } from './panel-size';
import { joinedRoom, roomToGrow, storedRoom, type PanelRoom, type StoredRoom } from './panel-room';
import { readPictureTypes, type PanelType } from './panel-types';
import { readRenamedField } from './aliases';
import { readReveal, splitBeats } from './reveal';
import { helperElements, readHelpers, withFullSlots, withHelpers } from './moves';
import { countOnce, stepPictures } from './steps';
import { hasHelpers, timedStepMoves, timedTransitions, type ExpandedSnapshot } from './timing';
import { expandTemplates } from './templates';
import { contentFaults } from './content-faults';
import { unknownFieldFaults } from './fields';
import { pickedLooks, readVariants, unshownPicks, variantDefinitionFaults, withLooks, withoutWrittenLooks, type Variants } from './variants';
import { TEXT_VERSION_MARK, isVersionOf, textVersions, type TextVersions } from '../areas/texts';
import { hugHeightsOf } from '../areas/contents';
import { withLayoutPace } from '../staging/pace';
import { stagingFaults } from '../staging/read';
import { frameOfViewport, moveView, stillView, type StillView, type ViewSource } from '../staging/viewport';
import { writtenStill, writtenViews } from '../staging/written-views';

/**
 * The helpers a free scene may use, turned into plain project parts before it is assembled:
 * inline cards (`{ "kind": "card", "title": … }`) become a card and its parts; `arrange` places
 * elements; `reveal` brings the elements of one key snapshot in, step by step; every composite's
 * parts get their boxes inside it. A scene that uses none of them comes back as it was.
 */

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isRecord) : []);

export interface ExpandedScene {
  scene: Json;
  faults: string[];
  /** Snapshots whose move into them a move helper timed (`slots` or the `stagger` of the transition). */
  choreographed?: string[];
  /** The panels each picture (step pictures included, by snapshot id) draws in the compact look (F7). */
  compact?: Record<string, string[]>;
  /** The ids of the scene's panels (TM P8.3): the shape check skips them, their children keep their size (D4). */
  panels?: string[];
  /** The units each panel's children are written in (RS P5): the check of the place under a speaker gives its edges in them. */
  units?: Record<string, { width: number; height: number }>;
  /** The panels of each picture (by snapshot id) that could still grow on each axis in their cell (TM P8.fix, B2): the faults offer `hug` only for them. */
  room?: Record<string, StoredRoom>;
}

/** The compact panels of an expanded scene as the design checks read them. */
export const compactPanels = (compact: Readonly<Record<string, readonly string[]>>): ReadonlyMap<string, ReadonlySet<string>> =>
  new Map(Object.entries(compact).map(([id, ids]) => [id, new Set(ids)]));


interface Expanded {
  elements: Element[];
  /** Panel children: their boxes as fractions of their panel. */
  places: ReadonlyMap<string, Box>;
  sizes: KnownSizes;
  /** Each panel's plan: its type and `sizing` (TM P8.4). */
  plans: PanelPlans;
  /** A panel's plan as another type (a picture's `types`, D7); undefined for an id that is no panel. */
  planOf: (id: string, type: PanelType) => PanelPlan | undefined;
  /** The variants of each element by id (TT P5), read from the expanded records. */
  variants: ReadonlyMap<string, Variants>;
  faults: string[];
}

/**
 * The elements of a scene expanded. `variantsFaulted`: `variantDefinitionFaults` already faulted the written variants, so a
 * variant that does not read after its slots are filled is not faulted again (with misleading words).
 */
function expandedElements(scene: Json, measuring: Measuring, requirePanelTypes: boolean, variantsFaulted = false): Expanded {
  const templated = expandTemplates(list(scene.elements), scene.templates);
  // What the layout could not measure stops here: it runs before the project is validated.
  const unread = templated.faults.length > 0 ? templated.faults : contentFaults(templated.elements);
  if (unread.length > 0) return { elements: [], places: new Map(), sizes: new Map(), plans: new Map(), planOf: () => undefined, variants: new Map(), faults: unread };
  const read = readVariants(templated.elements);
  if (read.faults.length > 0 && !variantsFaulted) return { elements: [], places: new Map(), sizes: new Map(), plans: new Map(), planOf: () => undefined, variants: new Map(), faults: read.faults };
  const { variants } = read;
  const panels = expandPanels(templated.elements, measuring, requirePanelTypes);
  const failed = (faults: string[]): Expanded => ({ elements: [], places: panels.places, sizes: panels.sizes, plans: resolvedPlans(panels.types, panels.sizings, panels.sizes), planOf: () => undefined, variants, faults });
  if (panels.faults.length > 0) return failed(panels.faults);
  // What the move helpers draw themselves: placeholders behind everything, lines on top.
  const drawn = helperElements(list(scene.snapshots), new Set(panels.elements.map((element) => String(element.id))));
  const placeholders = drawn.filter((element) => isRecord(element.content) && element.content.kind === 'shape');
  const lines = drawn.filter((element) => !placeholders.includes(element));
  try {
    const elements = expandCards([...placeholders, ...panels.elements, ...lines] as unknown as ScriptElement[]);
    // D5 (TM P8.5): a panel that grows for its words knows, from them, the units it asks for.
    const words = { elements, places: panels.places, measuring };
    const plans = resolvedPlans(panels.types, panels.sizings, panels.sizes, words);
    const planOf = (id: string, type: PanelType): PanelPlan | undefined => {
      const units = panels.sizes.get(id);
      return units === undefined ? undefined : withWords(panelPlan(type, panels.sizings.get(id), units, units), id, words);
    };
    return { elements, places: panels.places, sizes: panels.sizes, plans, planOf, variants, faults: [] };
  } catch (error) {
    return failed([`A card could not be read: ${error instanceof Error ? error.message : String(error)}`]);
  }
}

/**
 * Panel children in their places wherever their panel is: fields the model wrote for a child (opacity, value, draw) stay.
 * A panel whose box has another shape than its units keeps its children's sizes (`spreadChildren`, D4).
 * The children of a compact panel (F7) take their compact places (in the box it has when its cell made it smaller, D8,
 * TM P8.9); the ones it hides wait unseen at their own. A label
 * whose words do not fit its place shrinks, alone or with the other copies of its template part (`fit`, TT P3), down to 70%
 * of it but never below 56 as seen at `seenScale`, its key frame's (`shrunkLabels`, TM P6.4, P6.fix, P6.fix2); the children
 * of compact panels are grouped apart. `full`: the same states with the waiting elements of `slots` at their full places: the
 * labels are fitted there, so a small waiting copy never lowers the copies that are seen, and its own words have their size when it arrives.
 */
function placed(states: Record<string, ElementState>, panels: { places: ReadonlyMap<string, Box>; sizes: KnownSizes }, elements: readonly Element[], options: { full: Record<string, ElementState>; compact?: ReadonlySet<string>; capped?: ReadonlySet<string>; measuring: Measuring; seenScale: number }): Record<string, ElementState> {
  const { full, compact = new Set<string>(), capped = new Set<string>(), measuring, seenScale } = options;
  const { places } = panels;
  const next = { ...states };
  const ids = new Set<string>();
  // D8 (TM P8.9): a compact panel its cell made smaller lays its row out in the box it has.
  const cappedBoxes = new Map([...capped].flatMap((id) => {
    const state = states[id];
    return state && typeof state.width === 'number' && typeof state.height === 'number' ? [[id, { width: state.width, height: state.height }] as const] : [];
  }));
  const compactLook = compact.size === 0 ? null : compactChildren(compact, elements, measuring, cappedBoxes);
  // D4 (TM P8.3): a panel whose box has another shape than its units never stretches its children.
  const spread = spreadChildren(states, places, panels.sizes, elements, compact);
  for (const element of elements) {
    const place = compactLook?.places.get(element.id) ?? spread.get(element.id) ?? places.get(element.id);
    if (!place || element.parentId === undefined || !next[element.parentId]) continue;
    const isHidden = compactLook?.hidden.has(element.id) ?? false;
    next[element.id] = { ...next[element.id], ...place, opacity: isHidden ? 0 : (next[element.id]?.opacity ?? 1) };
    ids.add(element.id);
  }
  const compactIds = new Set(compactLook ? [...compactLook.places.keys(), ...compactLook.hidden] : []);
  return ids.size === 0 ? next : shrunkLabels(next, elements, ids, measuring, seenScale, compactIds, full);
}

/** The view of a written snapshot, or of a step of its reveal: its viewport and camera, or those of a neighbour (`speaker`). */
const viewIn = (views: ViewSource, snapshot: Json): StillView => stillView(views, writtenStill(snapshot));

/** The scale a snapshot's camera shows the world at (its viewport's width / the camera's); 1 without a camera. */
function seenScaleOf(views: ViewSource, snapshot: Json): number {
  const { viewport, camera } = viewIn(views, snapshot);
  return viewport.width / camera.width;
}

const isKeySnapshot = (snapshot: Json): boolean => snapshot.kind === undefined || snapshot.kind === 'key';

/**
 * The seen scale each written snapshot's panel labels take their readable floor from (product owner, "key frames decide",
 * TM P6.fix2): a key snapshot's own camera; an interim snapshot's the key snapshot before it in the written order (the
 * key it moves on from), else the first key after it, else its own when the scene has no key. So a label keeps its key
 * frame's size in the in-between pictures, and between two keys the timeline moves its box from one size to the other.
 * The steps of a `reveal` are pictures of their written snapshot and share its camera, so they share its floor too.
 */
function floorScales(snapshots: readonly Json[], views: ViewSource): number[] {
  const own = snapshots.map((snapshot) => seenScaleOf(views, snapshot));
  const keys = snapshots.flatMap((snapshot, index) => (isKeySnapshot(snapshot) ? [index] : []));
  return snapshots.map((snapshot, index) => {
    if (isKeySnapshot(snapshot)) return own[index];
    const key = keys.filter((at) => at < index).pop() ?? keys.find((at) => at > index);
    return key === undefined ? own[index] : own[key];
  });
}

/** Where a snapshot stands among the pictures with areas: the one before it (D9) and what the engine drew so far (D12). */
interface Chain {
  before: ResolvedPicture | undefined;
  drawn: ReadonlyMap<string, Element>;
  /** The version of each text this snapshot's `texts` names (F10). */
  texts: Readonly<Record<string, string>> | undefined;
  /** The seen scale of the key snapshot whose readable floor its panel labels keep (`floorScales`). */
  seenScale: number;
  /** The views of the scene's pictures. */
  views: ViewSource;
}

/** A snapshot as its areas are measured: one that the speaker fills has no camera of its own and takes its neighbour's. */
const underSpeaker = (snapshot: Json, { camera }: StillView): Json => (isRecord(snapshot.staging) && snapshot.staging.kind === 'speaker' ? { ...snapshot, camera } : snapshot);

/**
 * The picture of a snapshot with areas, and the fields that meet them (D2, D10), as the P2 readers read them.
 * Without areas a string `reveal` is left as it is: the readers ignore it, as before (a `build` beside it still reveals).
 */
function withAreas(snapshot: Json, expanded: Expanded, chain: Chain, where: string, measuring: Measuring): { source: Json; picture: ResolvedPicture | null; faults: string[] } {
  const { before, drawn, texts, views } = chain;
  const view = viewIn(views, snapshot);
  const picture = resolvePicture(underSpeaker(snapshot, view), { elements: expanded.elements, sizes: expanded.sizes, plans: expanded.plans, frame: frameOfViewport(view.viewport, views.frame), drawn, measuring, ...(before ? { before } : {}), ...(texts ? { texts } : {}) });
  const hasContents = snapshot.contents !== undefined && snapshot.contents !== null;
  const missing = picture === null && hasContents ? [`${where}: "contents" needs "areas": name the areas of the picture first.`] : [];
  if (picture === null && snapshot.walkthrough !== undefined) missing.push(`${where}: walkthrough needs areas: an aside or a nav for the items.`);
  if (picture === null && snapshot.pin !== undefined) missing.push(`${where}: pin needs areas.`);
  if (picture === null) missing.push(...Object.keys(texts ?? {}).map((id) => `${where}: texts names "${id}", which no header area of the picture holds.`));
  const fields = withAreaFields(snapshot, picture, where);
  const faults = [...(picture?.faults ?? []), ...missing, ...fields.faults];
  const { reveal, ...source } = fields.snapshot;
  if (picture === null || typeof reveal !== 'string') return { source: fields.snapshot, picture, faults };
  if (reveal === REVEAL_TOGETHER) return { source, picture, faults };
  if (!isOneByOne(reveal)) return { source, picture, faults: [...faults, `${where}: reveal "${reveal}" is not known; write "${REVEAL_ONE_BY_ONE}" or { "steps": [ … ] }.`] };
  return { source: picture.faults.length > 0 ? source : { ...source, reveal: { steps: oneByOneSteps(picture, before) } }, picture, faults };
}

/** A written snapshot expanded, and the heights its panels' bodies asked for where it placed them first (D5, TM P8.6). */
type SnapshotExpansion = ExpandedSnapshot & { hugHeights: Readonly<Record<string, number>>; room: PanelRoom };

/** A written snapshot as its pictures (the whole one and the steps of its reveal), faded by `dim` and `lit`, with the looks its `variants` picks (TT P5) on every picture. */
function expandSnapshot(written: Json, expanded: Expanded, known: ReadonlySet<string>, chain: Chain, measuring: Measuring): SnapshotExpansion {
  const { elements, places, sizes, plans } = expanded;
  const where = `Snapshot "${String(written.id)}"`;
  // TT P5: a look is picked with `variants`, never written in `states`.
  const { snapshot, faults: lookFaults } = withoutWrittenLooks(written, where);
  const areas = withAreas(snapshot, expanded, chain, where, measuring);
  const { source, picture: area } = areas;
  const arrange = readArrange(source.arrange, where, known);
  const read = readRenamedField(source, 'reveal', where);
  const reveal = readReveal(read.value, where, known, read.written);
  const { helpers, faults: helperFaults } = readHelpers(source, where, known);
  const dim = readDim(snapshot.dim, where, known);
  const lit = readLit(snapshot.lit, where, known);
  const picks = pickedLooks(snapshot.variants, { variants: expanded.variants, elements, where });
  const faults = [...areas.faults, ...arrange.faults, ...read.faults, ...reveal.faults, ...helperFaults, ...dim.faults, ...lit.faults, ...picks.faults, ...lookFaults];
  const { arrange: _arrange, reveal: _reveal, build: _build, slots: _slots, fill: _fill, open: _open, move: _move, areas: _areas, contents: _contents, dim: _dim, lit: _lit, walkthrough: _walkthrough, pin: _pin, texts: _texts, types: _types, variants: _variants, ...own } = snapshot;
  const rest = area !== null && area.faults.length === 0 ? { ...own, areas: area.stored } : own;
  const states = (isRecord(snapshot.states) ? snapshot.states : {}) as Record<string, ElementState>;
  const specs = arrange.specs;
  const { seenScale } = chain;
  const base = (shown?: ReadonlySet<string>): Record<string, ElementState> => (area ? { ...states, ...withExplicitBoxes(states, area.boxes(shown)) } : states);
  const arrangedAt = (shown: ReadonlySet<string> | undefined, own: PanelPlans) => arrangedWithCells(base(shown), specs, elements, shown, sizes, measuring, own);
  const wholeArranged = arrangedAt(undefined, plans);
  // D5: the whole picture decides a panel's height; the steps of its reveal keep it.
  const hugHeights = { ...hugHeightsOf(wholeArranged.cells), ...area?.hugHeights };
  const stepPlans = decidedPlans(plans, hugHeights);
  const room = joinedRoom(area?.room, roomToGrow(wholeArranged.cells, wholeArranged.states, stepPlans));
  const picture = (shown?: ReadonlySet<string>): Record<string, ElementState> => {
    const arrangedStates = (shown === undefined ? wholeArranged : arrangedAt(shown, stepPlans)).states;
    const full = withFullSlots(helpers, states, arrangedStates);
    return {
      ...withChildren(elements, placed(withHelpers(helpers, states, arrangedStates), { places, sizes }, elements, { full, ...(area ? { compact: area.compact, capped: area.cappedCompact } : {}), measuring, seenScale }), undefined, undefined, undefined, measuring),
      ...area?.drawn.states,
    };
  };
  const whole = picture();
  // F6: dim and lit fade the whole picture and every step of it.
  const fadeWith = (each: Record<string, ElementState>) => fadedStates(each, { dim: dim.dim, lit: lit.lit, written: states, picture: area, where });
  if (area === null || area.faults.length === 0) faults.push(...fadeWith(whole).faults, ...unshownPicks(picks.named, whole, where));
  // TT P5: the looks the snapshot's variants pick, on every picture of it (the whole one, each step of a reveal).
  const fade = (each: Json): Json => ({ ...each, states: withLooks(fadeWith(each.states as Record<string, ElementState>).states, picks.looks) });
  if (faults.length > 0 || reveal.reveal === null) return { pictures: [fade({ ...rest, states: whole })], reveal: null, helpers, picture: area, faults, hugHeights, room };
  const placedIds = [...specs.flatMap((spec) => spec.ids), ...(area?.leafOf.keys() ?? [])];
  const pictures = countOnce([...stepPictures(rest, reveal.reveal, placedIds, whole, picture, area?.drawn.lines), { ...rest, states: whole }].map(fade));
  return { pictures, reveal: reveal.reveal, helpers, picture: area, faults, hugHeights, room };
}

/** A free scene with its helpers turned into plain project parts. */
const stateOf = (snapshot: Json, id: string): Json | undefined => {
  const states = snapshot.states;
  const state = isRecord(states) ? states[id] : undefined;
  return isRecord(state) ? state : undefined;
};

/** Digits after the point of a written number, at most 2: 4.6 has 1. */
const digitsOf = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? Math.min(2, (String(value).split('.')[1] ?? '').length) : 0);

/** A number keeps the decimals it is written with (4.6 shows as 4.6, not 5), in its content or in any picture, unless it sets its own. */
export function withStatDecimals(elements: readonly Element[], snapshots: readonly Json[]): Element[] {
  return elements.map((element) => {
    const { content } = element;
    if (content.kind !== 'stat' || content.decimals !== undefined) return element;
    const values = [content.value, ...snapshots.map((snapshot) => stateOf(snapshot, element.id)?.value)];
    const decimals = Math.max(...values.map(digitsOf));
    return decimals === 0 ? element : { ...element, content: { ...content, decimals } };
  });
}

/** F10: the versions of the texts whose words a picture changes, each right after its text (so it is drawn where the text is). */
function withVersions(expanded: Expanded, scene: Json): { expanded: Expanded; versions: TextVersions } {
  const versions = textVersions(list(scene.snapshots), expanded.elements);
  if (versions.elements.length === 0) return { expanded, versions };
  const elements = expanded.elements.flatMap((element) => [element, ...versions.elements.filter((version) => isVersionOf(version.id, element.id))]);
  return { expanded: { ...expanded, elements }, versions };
}

/** What the pictures pass on about their panels, in written order. */
interface PanelChain {
  /** D5 (TM P8.6, X2): the height in units the bodies of a panel asked for in the first key picture that placed it. */
  decided: ReadonlyMap<string, number>;
  /** D7 (TM P8.8): the type each panel is drawn as, from the picture whose `types` names it on. */
  drawnAs: ReadonlyMap<string, PanelType>;
  panelIds: ReadonlySet<string>;
}

/** The plans a written snapshot places its panels with, the faults of its `types`, and the types drawn from it on (its `types` hold from it on). */
function picturePlans(snapshot: Json, expanded: Expanded, chain: PanelChain): { plans: PanelPlans; drawnAs: ReadonlyMap<string, PanelType>; faults: string[] } {
  const read = readPictureTypes(snapshot.types, `Snapshot "${String(snapshot.id)}"`, chain.panelIds);
  const drawnAs = Object.keys(read.types).length === 0 ? chain.drawnAs : new Map([...chain.drawnAs, ...Object.entries(read.types)]);
  return { plans: decidedPlans(typedPlans(expanded.plans, drawnAs, expanded.planOf), chain.decided), drawnAs, faults: read.faults };
}

/** The heights a picture decided that no picture before it did (D5). */
const newHeights = (decided: ReadonlyMap<string, number>, heights: Readonly<Record<string, number>>): Array<[string, number]> => Object.entries(heights).filter(([id]) => !decided.has(id));

/** The written snapshots expanded in order, and the heights of their panels' bodies (D5). */
interface SnapshotRun {
  snapshots: Json[];
  done: Map<string, ExpandedSnapshot>;
  drawn: Map<string, Element>;
  beforeOf: Map<ResolvedPicture, ResolvedPicture | undefined>;
  faults: string[];
  /** The heights the key pictures decided, and, for a panel no key picture places, the first interim picture's. */
  decided: Map<string, number>;
  /**
   * Whether an interim picture measured a panel's bodies before the key picture that decides its height, and that key picture
   * made it taller than its units and than the interim one did (X2): the run is done again (P8.fix2).
   */
  isEarly: boolean;
  /** The panels with room to grow in each picture, step pictures included (B2). */
  room: Record<string, StoredRoom>;
}

/** The heights an interim picture places its panels with: those decided so far, and the seeded ones of panels still to be decided. */
const withSeed = (decided: ReadonlyMap<string, number>, seed: ReadonlyMap<string, number>): ReadonlyMap<string, number> =>
  seed.size === 0 ? decided : new Map([...[...seed].filter(([id]) => !decided.has(id)), ...decided]);

/** Whether a key picture made a panel an interim picture measured first taller than its units and than the interim picture did (X2). */
const isEarlyGrowth = (decided: ReadonlyMap<string, number>, interim: ReadonlyMap<string, number>, sizes: KnownSizes): boolean =>
  [...interim].some(([id, height]) => {
    const key = decided.get(id);
    return key !== undefined && key > height && key > (sizes.get(id)?.height ?? Infinity);
  });

/**
 * The written snapshots expanded in order (D9: the chain of pictures with areas follows the written order; a picture without
 * areas breaks it). A key picture decides the height of the bodies of the panels it places first (X2: "key frames decide");
 * an interim picture before it measures its own, and the run says so (`isEarly`). `seed`: the heights a first run's key
 * pictures decided, given only to the interim pictures before the key picture that decides each (P8.fix2): a key picture
 * before it keeps its own size rules, and the deciding picture decides again.
 */
function expandSnapshots(written: readonly Json[], expanded: Expanded, versions: TextVersions, measuring: Measuring, views: ViewSource, seed: ReadonlyMap<string, number>): SnapshotRun {
  const run: SnapshotRun = { snapshots: [], done: new Map(), drawn: new Map(), beforeOf: new Map(), faults: [], decided: new Map(), isEarly: false, room: {} };
  const known = new Set(expanded.elements.map((element) => element.id));
  const interim = new Map<string, number>();
  const scales = floorScales(written, views);
  let chain: PanelChain = { decided: run.decided, drawnAs: new Map(), panelIds: new Set(expanded.sizes.keys()) };
  let before: ResolvedPicture | undefined;
  for (const [index, snapshot] of written.entries()) {
    const plans = picturePlans(snapshot, expanded, isKeySnapshot(snapshot) ? chain : { ...chain, decided: withSeed(run.decided, seed) });
    chain = { ...chain, drawnAs: plans.drawnAs };
    const one = expandSnapshot(snapshot, { ...expanded, plans: plans.plans }, known, { before, drawn: run.drawn, texts: versions.bySnapshot.get(String(snapshot.id)), seenScale: scales[index], views }, measuring);
    const heights = newHeights(run.decided, one.hugHeights);
    for (const [id, height] of heights) if (isKeySnapshot(snapshot)) run.decided.set(id, height);
    else if (!interim.has(id)) interim.set(id, height);
    run.faults.push(...plans.faults, ...one.faults);
    run.snapshots.push(...one.pictures);
    run.done.set(String(snapshot.id), one);
    for (const picture of one.pictures) run.room[String(picture.id)] = storedRoom(one.room);
    if (one.picture) run.beforeOf.set(one.picture, before);
    before = one.picture ?? undefined;
    for (const element of one.picture?.drawn.elements ?? []) if (!run.drawn.has(element.id)) run.drawn.set(element.id, element);
  }
  run.isEarly = isEarlyGrowth(run.decided, interim, expanded.sizes);
  for (const [id, height] of interim) if (!run.decided.has(id)) run.decided.set(id, height);
  return run;
}

/** The written snapshots expanded; done again, with the heights the key pictures decided, when an interim picture came first (X2). */
function expandedSnapshots(written: readonly Json[], expanded: Expanded, versions: TextVersions, measuring: Measuring, views: ViewSource): SnapshotRun {
  const first = expandSnapshots(written, expanded, versions, measuring, views, new Map());
  return first.isEarly ? expandSnapshots(written, expanded, versions, measuring, views, first.decided) : first;
}

/**
 * A free scene with its helpers turned into plain project parts. `measuring`: the measurer and font its texts are laid out
 * with (omitted: the estimate). `requirePanelTypes` (spec v3, TM P8): a panel without a `type` is a fault; otherwise it is `generic`.
 * `frame`: the output (16:9 when omitted); a picture is laid out in the part of it that its `staging` leaves the animation.
 */
export function expandFreeScene(scene: Json, options: { measuring?: Measuring; requirePanelTypes?: boolean; frame?: Frame } = {}): ExpandedScene {
  const measuring = options.measuring ?? ESTIMATE_MEASURING;
  // Fields the engine does not read are faults: a field of spec v3 written in the wrong place, or misspelled.
  const definitions = variantDefinitionFaults(scene);
  const frame = options.frame ?? DEMO_FRAME;
  const fields = [...unknownFieldFaults(scene), ...stagingFaults(list(scene.snapshots), frame), ...definitions];
  const read = expandedElements(scene, measuring, options.requirePanelTypes ?? false, definitions.length > 0);
  if (fields.length > 0 || read.faults.length > 0) return { scene, faults: [...fields, ...read.faults] };
  const versioned = withVersions(read, scene);
  const { versions } = versioned;
  // G12: numbers one entry sets side by side take one natural width, so they have one type size.
  const expanded = { ...versioned.expanded, elements: withSharedStatWidths(versioned.expanded.elements, list(scene.snapshots), measuring) };
  const { elements } = expanded;
  const known = new Set(elements.map((element) => element.id));
  let beats = list(scene.beats);
  const views = writtenViews(scene, frame);
  const { snapshots, done, drawn, beforeOf, room, faults: pictureFaults } = expandedSnapshots(list(scene.snapshots), expanded, versions, measuring, views);
  const faults = [...versions.faults, ...pictureFaults];
  const pictures = new Map(snapshots.map((snapshot) => [String(snapshot.id), (isRecord(snapshot.states) ? snapshot.states : {}) as Record<string, ElementState>]));
  const bases = new Map(versions.elements.flatMap((version) => {
    const base = version.id.slice(0, version.id.lastIndexOf(TEXT_VERSION_MARK));
    return [[version.id, base], [base, base]] as const;
  }));
  const baseOf = (id: string): string | undefined => bases.get(id);
  const parents = new Map(elements.flatMap((element) => (element.parentId === undefined ? [] : [[element.id, element.parentId] as const])));
  const stills = new Map(views.stills.map((still) => [still.id, still]));
  const isInStep = (fromId: string, toId: string): boolean => {
    const [from, to] = [stills.get(fromId), stills.get(toId)];
    return from !== undefined && to !== undefined && moveView(views, from, to, 0, 'settle').isResized;
  };
  const timed = timedTransitions(list(scene.transitions), done, pictures, known, baseOf, (id) => parents.get(id), isInStep);
  faults.push(...timed.faults);
  let { transitions } = timed;
  for (const [id, one] of done) {
    if (one.reveal === null) continue;
    const split = splitBeats(id, one.reveal.steps.length, beats, transitions);
    faults.push(...split.faults);
    beats = split.beats;
    transitions = split.transitions;
  }
  transitions = withLayoutPace(timedStepMoves(transitions, done, pictures), snapshots);
  const choreographed = [...new Set([...[...done].filter(([, one]) => hasHelpers(one.helpers)).map(([id]) => id), ...timed.staggered])];
  const all = withStatDecimals([...drawn.values(), ...elements], snapshots);
  const index: PictureIndex = { pictureOf: new Map([...done.values()].flatMap((one) => one.pictures.map((picture) => [String(picture.id), one.picture] as const))), beforeOf };
  const anchored = viewAnchors({ elements: all, snapshots: snapshots as unknown as Snapshot[], transitions: transitions as unknown as Transition[], viewOf: (snapshot) => viewIn(views, snapshot as unknown as Json), anchoredIn: anchoredIn(index), keptAcross: keptAcross(index) });
  const compact = Object.fromEntries([...done.values()].flatMap((one) => (one.picture && one.picture.compact.size > 0 ? one.pictures.map((picture) => [String(picture.id), [...(one.picture?.compact ?? [])]]) : [])));
  return { scene: { ...scene, elements: anchored, snapshots, beats, transitions }, faults, choreographed, ...(Object.keys(compact).length > 0 ? { compact } : {}), panels: [...expanded.sizes.keys()], units: Object.fromEntries(expanded.sizes), room };
}
