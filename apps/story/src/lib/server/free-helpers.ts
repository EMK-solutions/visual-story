import { expandCards, withChildren, type Element, type ElementState, type ScriptElement } from '@visual-flow/story-core';
import { arranged, readArrange, type Area, type ArrangeSpec, type KnownSizes } from './free-arrange';
import { expandPanels } from './free-panel';
import { readBuild, splitBeats, stepId, waiting, type BuildSpec } from './free-build';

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
}

interface Expanded {
  elements: Element[];
  /** Panel children: their boxes as fractions of their panel. */
  places: ReadonlyMap<string, Area>;
  sizes: KnownSizes;
  faults: string[];
}

function expandedElements(scene: Json): Expanded {
  const panels = expandPanels(list(scene.elements));
  if (panels.faults.length > 0) return { elements: [], places: panels.places, sizes: panels.sizes, faults: panels.faults };
  try {
    return { elements: expandCards(panels.elements as unknown as ScriptElement[]), places: panels.places, sizes: panels.sizes, faults: [] };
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
function expandSnapshot(snapshot: Json, expanded: Expanded, known: ReadonlySet<string>): { pictures: Json[]; build: BuildSpec | null; faults: string[] } {
  const { elements, places, sizes } = expanded;
  const where = `Snapshot "${String(snapshot.id)}"`;
  const arrange = readArrange(snapshot.arrange, where, known);
  const build = readBuild(snapshot.build, where, known);
  const faults = [...arrange.faults, ...build.faults];
  const { arrange: _arrange, build: _build, ...rest } = snapshot;
  const states = (isRecord(snapshot.states) ? snapshot.states : {}) as Record<string, ElementState>;
  const picture = (shown?: ReadonlySet<string>): Record<string, ElementState> => withChildren(elements, placed(arranged(states, arrange.specs, elements, shown, sizes), places, elements));
  const whole = picture();
  if (faults.length > 0 || build.build === null) return { pictures: [{ ...rest, states: whole }], build: null, faults };
  return { pictures: [...stepPictures(rest, build.build, arrange.specs, whole, picture), { ...rest, states: whole }], build: build.build, faults };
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
  let transitions = list(scene.transitions);
  const snapshots: Json[] = [];
  for (const snapshot of list(scene.snapshots)) {
    const done = expandSnapshot(snapshot, expanded, known);
    faults.push(...done.faults);
    snapshots.push(...done.pictures);
    if (done.build === null) continue;
    const split = splitBeats(String(snapshot.id), done.build.steps.length, beats, transitions);
    faults.push(...split.faults);
    beats = split.beats;
    transitions = split.transitions;
  }
  return { scene: { ...scene, elements: withStatDecimals(elements, snapshots), snapshots, beats, transitions }, faults };
}
