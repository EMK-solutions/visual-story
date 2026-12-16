import { expandCards, withChildren, type Element, type ElementState, type ScriptElement } from '@visual-flow/story-core';
import { arranged, readArrange, type Area, type ArrangeSpec, type KnownSizes } from './free-arrange';
import { expandPanels } from './free-panel';
import { readBuild, splitBeats, stepId, waiting, type BuildSpec } from './free-build';
import { helperElements, helperTiming, openPlan, readHelpers, withHelpers, type Helpers } from './free-moves';
import { expandTemplates } from './free-templates';

/**
 * The helpers a free scene may use, turned into plain project parts before it is assembled:
 * inline cards (`{ "kind": "card", "title": … }`) become a card and its parts; `arrange` places
 * elements; `build` brings the elements of one key snapshot in, step by step; every composite's
 * parts get their boxes inside it. A scene that uses none of them comes back as it was.
 */

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isRecord) : []);

export interface ExpandedScene {
  scene: Json;
  faults: string[];
  /** Snapshots whose move in a move helper timed. */
  choreographed?: string[];
}

interface Expanded {
  elements: Element[];
  /** Panel children: their boxes as fractions of their panel. */
  places: ReadonlyMap<string, Area>;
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
function placed(states: Record<string, ElementState>, places: ReadonlyMap<string, Area>, elements: readonly Element[]): Record<string, ElementState> {
  const next = { ...states };
  for (const element of elements) {
    const place = places.get(element.id);
    if (!place || element.parentId === undefined || !next[element.parentId]) continue;
    next[element.id] = { ...next[element.id], ...place, opacity: next[element.id]?.opacity ?? 1 };
  }
  return next;
}

/** One snapshot with its helpers applied: its own picture, and the pictures of its build steps before it. */
interface ExpandedSnapshot {
  pictures: Json[];
  build: BuildSpec | null;
  helpers: Helpers;
  faults: string[];
}

function expandSnapshot(snapshot: Json, expanded: Expanded, known: ReadonlySet<string>): ExpandedSnapshot {
  const { elements, places, sizes } = expanded;
  const where = `Snapshot "${String(snapshot.id)}"`;
  const arrange = readArrange(snapshot.arrange, where, known);
  const build = readBuild(snapshot.build, where, known);
  const { helpers, faults: helperFaults } = readHelpers(snapshot, where, known);
  const opening = helpers.open ? openPlan(helpers.open, isArea(snapshot.camera) ? snapshot.camera : undefined) : null;
  if (helpers.open && !opening) helperFaults.push(`${where}: open needs the snapshot's "camera" or an "area".`);
  const faults = [...arrange.faults, ...build.faults, ...helperFaults];
  const { arrange: _arrange, build: _build, fill: _fill, open: _open, move: _move, ...rest } = snapshot;
  const states = (isRecord(snapshot.states) ? snapshot.states : {}) as Record<string, ElementState>;
  const specs = [...arrange.specs, ...(opening?.specs ?? []).map((spec) => ({ ...spec, ids: spec.ids.filter((id) => typeof states[id]?.x !== 'number') }))];
  const picture = (shown?: ReadonlySet<string>): Record<string, ElementState> =>
    withChildren(elements, placed(withHelpers(helpers, states, arranged(states, specs, elements, shown, sizes)), places, elements));
  const whole = picture();
  if (faults.length > 0 || build.build === null) return { pictures: [{ ...rest, states: whole }], build: null, helpers, faults };
  return { pictures: [...stepPictures(rest, build.build, arrange.specs, whole, picture), { ...rest, states: whole }], build: build.build, helpers, faults };
}

const isArea = (value: unknown): value is { x: number; y: number; width: number; height: number } =>
  isRecord(value) && ['x', 'y', 'width', 'height'].every((key) => typeof value[key] === 'number');
const hasHelpers = (helpers: Helpers): boolean => helpers.fill.length > 0 || helpers.open !== null || helpers.move !== null;

/** The moves into pictures that use helpers, with the timing (and path) the helpers give; what the model wrote wins. */
function timedTransitions(transitions: Json[], done: ReadonlyMap<string, ExpandedSnapshot>, pictures: ReadonlyMap<string, Record<string, ElementState>>): Json[] {
  return transitions.map((transition) => {
    const into = done.get(String(transition.toSnapshotId));
    const before = pictures.get(String(transition.fromSnapshotId));
    const after = pictures.get(String(transition.toSnapshotId));
    if (!into || !hasHelpers(into.helpers) || !before || !after) return transition;
    const { timing, path } = helperTiming(into.helpers, before, after);
    const own = isRecord(transition.timing) ? transition.timing : {};
    return { ...transition, timing: { ...timing, ...own }, ...(path ? { path } : {}) };
  });
}

/** The pictures of steps 1 to n−1: what has arrived stands (made room for, with `reflow`), the rest waits unseen. */
function stepPictures(
  snapshot: Json,
  build: BuildSpec,
  specs: readonly ArrangeSpec[],
  whole: Record<string, ElementState>,
  picture: (shown?: ReadonlySet<string>) => Record<string, ElementState>,
): Json[] {
  const arrangedIds = new Set(specs.flatMap((spec) => spec.ids));
  const building = new Set(build.steps.flat());
  return build.steps.slice(0, -1).map((_, index) => {
    const arrived = new Set(build.steps.slice(0, index + 1).flat());
    const shown = new Set([...arrangedIds].filter((id) => !building.has(id) || arrived.has(id)));
    const base = build.reflow ? picture(shown) : whole;
    const states = { ...base };
    for (const id of building) {
      if (arrived.has(id) || !whole[id]) continue;
      states[id] = waiting(whole[id], build.enter);
    }
    return { ...snapshot, id: stepId(String(snapshot.id), index + 1), title: `${String(snapshot.title ?? snapshot.id)} (${index + 1}/${build.steps.length})`, kind: 'interim', states };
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
  for (const snapshot of list(scene.snapshots)) {
    const one = expandSnapshot(snapshot, expanded, known);
    faults.push(...one.faults);
    snapshots.push(...one.pictures);
    done.set(String(snapshot.id), one);
  }
  const pictures = new Map(snapshots.map((snapshot) => [String(snapshot.id), (isRecord(snapshot.states) ? snapshot.states : {}) as Record<string, ElementState>]));
  let transitions = timedTransitions(list(scene.transitions), done, pictures);
  for (const [id, one] of done) {
    if (one.build === null) continue;
    const split = splitBeats(id, one.build.steps.length, beats, transitions);
    faults.push(...split.faults);
    beats = split.beats;
    transitions = split.transitions;
  }
  const choreographed = [...done].filter(([, one]) => hasHelpers(one.helpers)).map(([id]) => id);
  return { scene: { ...scene, elements: withStatDecimals(elements, snapshots), snapshots, beats, transitions }, faults, choreographed };
}
