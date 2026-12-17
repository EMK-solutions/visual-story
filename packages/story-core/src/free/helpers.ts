import { DEMO_FRAME, type Element, type ElementState } from '../types';
import { REVEAL_ONE_BY_ONE, REVEAL_TOGETHER, isOneByOne, oneByOneSteps, withAreaFields } from '../areas/free-fields';
import { areaMoveTiming, backdropSwapTiming } from '../areas/move-timing';
import { resolvePicture, withExplicitBoxes, type ResolvedPicture } from '../areas/picture';
import type { Box } from '../verbs/arrange';
import { expandCards, type ScriptElement } from '../verbs/cards';
import { withChildren } from '../verbs/children';
import { arranged, readArrange, type KnownSizes } from './arrange';
import { expandPanels } from './panel';
import { readRenamedField } from './aliases';
import { readReveal, splitBeats, stepId, waiting, type RevealSpec } from './reveal';
import { helperElements, helperTiming, readHelpers, readStagger, staggerTiming, withHelpers, type Helpers } from './moves';
import { expandTemplates } from './templates';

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
}

interface Expanded {
  elements: Element[];
  /** Panel children: their boxes as fractions of their panel. */
  places: ReadonlyMap<string, Box>;
  sizes: KnownSizes;
  faults: string[];
}

function expandedElements(scene: Json): Expanded {
  const templated = expandTemplates(list(scene.elements), scene.templates);
  if (templated.faults.length > 0) return { elements: [], places: new Map(), sizes: new Map(), faults: templated.faults };
  const panels = expandPanels(templated.elements);
  if (panels.faults.length > 0) return { elements: [], places: panels.places, sizes: panels.sizes, faults: panels.faults };
  // What the move helpers draw themselves: placeholders behind everything, lines on top.
  const drawn = helperElements(list(scene.snapshots), new Set(panels.elements.map((element) => String(element.id))));
  const placeholders = drawn.filter((element) => isRecord(element.content) && element.content.kind === 'shape');
  const lines = drawn.filter((element) => !placeholders.includes(element));
  try {
    return { elements: expandCards([...placeholders, ...panels.elements, ...lines] as unknown as ScriptElement[]), places: panels.places, sizes: panels.sizes, faults: [] };
  } catch (error) {
    return { elements: [], places: panels.places, sizes: panels.sizes, faults: [`A card could not be read: ${error instanceof Error ? error.message : String(error)}`] };
  }
}

/** Panel children in their places wherever their panel is: fields the model wrote for a child (opacity, value, draw) stay. */
function placed(states: Record<string, ElementState>, places: ReadonlyMap<string, Box>, elements: readonly Element[]): Record<string, ElementState> {
  const next = { ...states };
  for (const element of elements) {
    const place = places.get(element.id);
    if (!place || element.parentId === undefined || !next[element.parentId]) continue;
    next[element.id] = { ...next[element.id], ...place, opacity: next[element.id]?.opacity ?? 1 };
  }
  return next;
}

/** One snapshot with its helpers applied: its own picture, and the pictures of its reveal steps before it. */
interface ExpandedSnapshot {
  pictures: Json[];
  reveal: RevealSpec | null;
  helpers: Helpers;
  /** Its areas measured; null for a picture without areas. */
  picture: ResolvedPicture | null;
  faults: string[];
}

/** Where a snapshot stands among the pictures with areas: the one before it (D9) and what the engine drew so far (D12). */
interface Chain {
  before: ResolvedPicture | undefined;
  drawn: ReadonlyMap<string, Element>;
}

/**
 * The picture of a snapshot with areas, and the fields that meet them (D2, D10), as the P2 readers read them.
 * Without areas a string `reveal` is left as it is: the readers ignore it, as before (a `build` beside it still reveals).
 */
function withAreas(snapshot: Json, expanded: Expanded, chain: Chain, where: string): { source: Json; picture: ResolvedPicture | null; faults: string[] } {
  const { before, drawn } = chain;
  const picture = resolvePicture(snapshot, { elements: expanded.elements, sizes: expanded.sizes, frame: DEMO_FRAME, drawn, ...(before ? { before } : {}) });
  const hasContents = snapshot.contents !== undefined && snapshot.contents !== null;
  const missing = picture === null && hasContents ? [`${where}: "contents" needs "areas": name the areas of the picture first.`] : [];
  const fields = withAreaFields(snapshot, picture, where);
  const faults = [...(picture?.faults ?? []), ...missing, ...fields.faults];
  const { reveal, ...source } = fields.snapshot;
  if (picture === null || typeof reveal !== 'string') return { source: fields.snapshot, picture, faults };
  if (reveal === REVEAL_TOGETHER) return { source, picture, faults };
  if (!isOneByOne(reveal)) return { source, picture, faults: [...faults, `${where}: reveal "${reveal}" is not known; write "${REVEAL_ONE_BY_ONE}" or { "steps": [ … ] }.`] };
  return { source: picture.faults.length > 0 ? source : { ...source, reveal: { steps: oneByOneSteps(picture, before) } }, picture, faults };
}

function expandSnapshot(snapshot: Json, expanded: Expanded, known: ReadonlySet<string>, chain: Chain): ExpandedSnapshot {
  const { elements, places, sizes } = expanded;
  const where = `Snapshot "${String(snapshot.id)}"`;
  const areas = withAreas(snapshot, expanded, chain, where);
  const { source, picture: area } = areas;
  const arrange = readArrange(source.arrange, where, known);
  const read = readRenamedField(source, 'reveal', where);
  const reveal = readReveal(read.value, where, known, read.written);
  const { helpers, faults: helperFaults } = readHelpers(source, where, known);
  const faults = [...areas.faults, ...arrange.faults, ...read.faults, ...reveal.faults, ...helperFaults];
  const { arrange: _arrange, reveal: _reveal, build: _build, slots: _slots, fill: _fill, open: _open, move: _move, areas: _areas, contents: _contents, ...own } = snapshot;
  const rest = area !== null && area.faults.length === 0 ? { ...own, areas: area.stored } : own;
  const states = (isRecord(snapshot.states) ? snapshot.states : {}) as Record<string, ElementState>;
  const specs = arrange.specs;
  const base = (shown?: ReadonlySet<string>): Record<string, ElementState> => (area ? { ...states, ...withExplicitBoxes(states, area.boxes(shown)) } : states);
  const picture = (shown?: ReadonlySet<string>): Record<string, ElementState> => ({
    ...withChildren(elements, placed(withHelpers(helpers, states, arranged(base(shown), specs, elements, shown, sizes)), places, elements)),
    ...area?.drawn.states,
  });
  const whole = picture();
  if (faults.length > 0 || reveal.reveal === null) return { pictures: [{ ...rest, states: whole }], reveal: null, helpers, picture: area, faults };
  const placedIds = [...specs.flatMap((spec) => spec.ids), ...(area?.leafOf.keys() ?? [])];
  return { pictures: [...stepPictures(rest, reveal.reveal, placedIds, whole, picture), { ...rest, states: whole }], reveal: reveal.reveal, helpers, picture: area, faults };
}

const hasHelpers = (helpers: Helpers): boolean => helpers.slots.length > 0;
const hasAreas = (one: ExpandedSnapshot | undefined): boolean => one !== undefined && one.picture !== null && one.picture.faults.length === 0;

/**
 * The moves into pictures with the timing their helpers give, and the moves with a `stagger`, timed by it
 * (its path too); what the model wrote for an element wins. Also the snapshots whose move a helper timed.
 */
function timedTransitions(
  transitions: Json[],
  done: ReadonlyMap<string, ExpandedSnapshot>,
  pictures: ReadonlyMap<string, Record<string, ElementState>>,
  known: ReadonlySet<string>,
): { transitions: Json[]; staggered: string[]; faults: string[] } {
  const faults: string[] = [];
  const staggered: string[] = [];
  const timed = transitions.map((entry) => {
    const { stagger: staggerField, ...transition } = entry;
    const spec = readStagger(staggerField, `Transition "${String(entry.id)}": stagger`, known, faults);
    const into = done.get(String(transition.toSnapshotId));
    const before = pictures.get(String(transition.fromSnapshotId));
    const after = pictures.get(String(transition.toSnapshotId));
    // D11: between two pictures with areas, and only without a stagger.
    const from = done.get(String(transition.fromSnapshotId));
    const derived = !spec && hasAreas(from) && hasAreas(into);
    if (!before || !after || ((!into || !hasHelpers(into.helpers)) && !spec && !derived)) return transition;
    if (spec) staggered.push(String(transition.toSnapshotId));
    const own = isRecord(transition.timing) ? transition.timing : {};
    const helped = into && hasHelpers(into.helpers) ? helperTiming(into.helpers, before, after) : {};
    const path = spec ? (spec.path ?? (typeof transition.path === 'string' ? transition.path : 'arc')) : transition.path;
    const swapped = derived ? backdropSwapTiming(from?.picture?.drawn.backdrops ?? {}, into?.picture?.drawn.backdrops ?? {}) : {};
    const timing = { ...(derived ? { ...areaMoveTiming(before, after), ...swapped } : {}), ...helped, ...(spec ? staggerTiming(spec, before, after) : {}), ...own };
    return { ...transition, timing, ...(path !== undefined ? { path } : {}) };
  });
  return { transitions: timed, staggered, faults };
}

/** The pictures of steps 1 to n−1: what has arrived stands (made room for, with `reflow`), the rest waits unseen. */
function stepPictures(
  snapshot: Json,
  reveal: RevealSpec,
  placedIds: readonly string[],
  whole: Record<string, ElementState>,
  picture: (shown?: ReadonlySet<string>) => Record<string, ElementState>,
): Json[] {
  const arrangedIds = new Set(placedIds);
  const building = new Set(reveal.steps.flat());
  return reveal.steps.slice(0, -1).map((_, index) => {
    const arrived = new Set(reveal.steps.slice(0, index + 1).flat());
    const shown = new Set([...arrangedIds].filter((id) => !building.has(id) || arrived.has(id)));
    const base = reveal.reflow ? picture(shown) : whole;
    const states = { ...base };
    for (const id of building) {
      if (arrived.has(id) || !whole[id]) continue;
      states[id] = waiting(whole[id], reveal.enter);
    }
    return { ...snapshot, id: stepId(String(snapshot.id), index + 1), title: `${String(snapshot.title ?? snapshot.id)} (${index + 1}/${reveal.steps.length})`, kind: 'interim', states };
  });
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

export function expandFreeScene(scene: Json): ExpandedScene {
  const expanded = expandedElements(scene);
  const { elements, faults } = expanded;
  if (faults.length > 0) return { scene, faults };
  const known = new Set(elements.map((element) => element.id));
  let beats = list(scene.beats);
  const snapshots: Json[] = [];
  const done = new Map<string, ExpandedSnapshot>();
  const drawn = new Map<string, Element>();
  // D9: the chain of pictures with areas follows the written order; a picture without areas breaks it.
  let before: ResolvedPicture | undefined;
  for (const snapshot of list(scene.snapshots)) {
    const one = expandSnapshot(snapshot, expanded, known, { before, drawn });
    faults.push(...one.faults);
    snapshots.push(...one.pictures);
    done.set(String(snapshot.id), one);
    before = one.picture ?? undefined;
    for (const element of one.picture?.drawn.elements ?? []) if (!drawn.has(element.id)) drawn.set(element.id, element);
  }
  const pictures = new Map(snapshots.map((snapshot) => [String(snapshot.id), (isRecord(snapshot.states) ? snapshot.states : {}) as Record<string, ElementState>]));
  const timed = timedTransitions(list(scene.transitions), done, pictures, known);
  faults.push(...timed.faults);
  let { transitions } = timed;
  for (const [id, one] of done) {
    if (one.reveal === null) continue;
    const split = splitBeats(id, one.reveal.steps.length, beats, transitions);
    faults.push(...split.faults);
    beats = split.beats;
    transitions = split.transitions;
  }
  const choreographed = [...new Set([...[...done].filter(([, one]) => hasHelpers(one.helpers)).map(([id]) => id), ...timed.staggered])];
  const all = [...drawn.values(), ...elements];
  return { scene: { ...scene, elements: withStatDecimals(all, snapshots), snapshots, beats, transitions }, faults, choreographed };
}
