import { cameraOrFrame } from '../camera';
import { parentOrder, resolveWorldStates } from '../nesting';
import type { Element, ElementState, Snapshot, TimingWindow } from '../types';
import { DRAW_WINDOW, RETRACT_WINDOW, goTo, requireStill, spoken, withMapRegionsReadyFor, withStates, type StoryDraft, type View } from './builder';
import { FADE_WHILE_LEAVING, LEAVING } from './common';
import { asOneWithMaps, withRegionsBack } from './map-return';
import { partsInPlace } from './map-sizes';
import { closingTiming } from './open-map';

/**
 * The camera goes back to the picture before the latest zoom or travel, and
 * forgets it: two nested zooms take two steps back. The earlier still shows
 * again, or with `copy` a silent still that looks the same, for a picture that
 * changes something in it. Unlike `zoom.return`, other steps may stand in between.
 */
export interface BackStep {
  /** Spoken on the picture. Omitted: silent, and without `copy` the picture rests for a moment. */
  line?: string;
  /** Return to a new still like the earlier one, which then stays as it was. */
  copy?: true;
  title?: string;
  seconds?: number;
  /** Seconds the picture rests when nothing is said on it. Omitted: 1.5. */
  rest?: number;
}

const BACK_SECONDS = 1.4;
/** How long a picture that shows again without a word stays. */
export const REST_SECONDS = 1.5;
const VISIBLE = 0.01;
/** What only the earlier picture has comes as the camera lands. */
const RETURNING: TimingWindow = { start: 0.45, end: 1 };

export function back(before: StoryDraft, step: BackStep): StoryDraft {
  requireStill(before, 'back');
  const view = before.views.at(-1);
  if (!view) throw new Error('"back" needs an earlier "zoom" or "travel" to come back from');
  const draft = withMapRegionsReadyFor(before, requireSnapshot(before, view.snapshotId));
  const restored = restoredDraft(draft, view);
  const from = requireSnapshot(restored, requireStill(draft, 'back').snapshotId);
  const earlier = requireSnapshot(restored, view.snapshotId);
  // Where a region left that still for a corner, it can't also wait there on its map: a new still does that, which looks the same.
  const overview = withRegionsBack(restored.elements, earlier, from.states);
  const isNew = step.copy === true || overview !== earlier;
  const target = step.copy ? copyOf(restored, overview, step) : isNew ? { ...overview, id: nextId(restored), states: untyped(overview.states) } : overview;
  const { from: leaving, to: coming } = withEachOther(restored, from, target);
  const readied = (one: Snapshot, other: Snapshot): Snapshot => withStates(one, withParents(restored.elements, asOneWithMaps(restored.elements, one.states, other.states)));
  const ends = { from: readied(leaving, coming), to: readied(coming, leaving) };
  const others = restored.snapshots.filter(({ id }) => id !== target.id);
  return goTo({ ...restored, snapshots: isNew ? [...others.map(swap(ends.from)), ends.to] : restored.snapshots.map(swap(ends.from)).map(swap(ends.to)) }, ends.to, {
    ...(step.copy || step.line !== undefined ? spoken(step.line) : { line: '', hold: step.rest ?? REST_SECONDS }),
    move: { seconds: step.seconds ?? view.seconds ?? BACK_SECONDS, ease: 'glide', path: 'straight' },
    timing: { ...backTiming(restored.elements, ends.from.states, ends.to.states), ...closingTiming(restored.elements, ends.from.states, ends.to.states) },
  });
}

/** The states without parts whose element has none, such as the name of a region that comes from elsewhere in another move. */
function withParents(elements: readonly Element[], states: Record<string, ElementState>): Record<string, ElementState> {
  const isLoose = ({ id, parentId }: Element): boolean => parentId !== undefined && states[id] !== undefined && !states[id].detached && states[parentId] === undefined;
  const loose = elements.filter(isLoose);
  return loose.length === 0 ? states : withParents(elements, Object.fromEntries(Object.entries(states).filter(([id]) => !loose.some((each) => each.id === id))));
}

const swap = (by: Snapshot) => (snapshot: Snapshot): Snapshot => (snapshot.id === by.id ? by : snapshot);

function requireSnapshot(draft: StoryDraft, id: string): Snapshot {
  const snapshot = draft.snapshots.find((each) => each.id === id);
  if (!snapshot) throw new Error(`Unknown snapshot "${id}"`);
  return snapshot;
}

/** The draft as it was at the earlier picture: what its boxes hold and how they are shaped. Lines drawn since stay away. */
function restoredDraft(draft: StoryDraft, view: View): StoryDraft {
  const isBox = (kind: string): boolean => kind === 'group' || kind === 'card';
  const added = draft.elements.filter(({ id }) => !view.contents[id]).map(({ id }) => id);
  return {
    ...draft,
    views: draft.views.slice(0, -1),
    rooms: view.rooms,
    gone: view.gone,
    ordinary: view.ordinary,
    faint: view.faint,
    held: new Set([...view.held, ...added]),
    elements: draft.elements.map((element) => {
      const content = view.contents[element.id];
      return content && isBox(content.kind) && content !== element.content ? { ...element, content } : element;
    }),
  };
}

const nextId = (draft: StoryDraft): string => `${draft.id}-s${draft.snapshots.length + 1}`;
const untyped = (states: Readonly<Record<string, ElementState>>): Record<string, ElementState> =>
  Object.fromEntries(Object.entries(states).map(([id, { typing: _typing, counting: _counting, ...state }]) => [id, state]));

/** A silent still that looks like the earlier one. Its texts are not typed in again, and its numbers do not count again. */
function copyOf(draft: StoryDraft, snapshot: Snapshot, step: BackStep): Snapshot {
  return {
    id: nextId(draft),
    title: step.title ?? `${snapshot.title} · back`,
    ...(step.line === undefined ? { kind: 'interim' as const } : {}),
    states: untyped(snapshot.states),
    ...(snapshot.camera ? { camera: snapshot.camera } : {}),
  };
}

/**
 * Both stills with every element of the other one, hidden at its own box, so it
 * fades where it stands. One that is hidden here already waits at the other's box,
 * unless a still next to this one shows it: then it is on its way out or in there. What is sized for the
 * camera (markers, labels on a map) has its place from the still itself, as the other's box
 * is right for the other's camera only.
 */
function withEachOther(draft: StoryDraft, from: Snapshot, to: Snapshot): { from: Snapshot; to: Snapshot } {
  // A still may be an end of several moves: what any of them shows keeps its box here.
  const near = neighbours(draft, from.id).map(({ states }) => resolveWorldStates(draft.elements, states));
  const isWaiting = (id: string): boolean => (from.states[id]?.opacity ?? 0) <= VISIBLE && near.every((world) => (world[id]?.opacity ?? 0) <= VISIBLE);
  const fromStates = { ...from.states, ...hiddenLike(to.states, (id) => (from.states[id] ? isWaiting(id) : !comesElsewhere(draft, from.id, id, to.states[id]))) };
  const toStates = { ...to.states, ...hiddenLike(from.states, (id) => !to.states[id] && !comesElsewhere(draft, to.id, id, from.states[id])) };
  // The name of a region goes to where it waits, a little below its place. A marker would leave its city.
  const regionLabels = new Set(draft.elements.flatMap(({ content }) => (content.kind === 'map-region' ? [content.nameId, content.figureId] : [])));
  const moved = (id: string): boolean => !to.states[id] || !regionLabels.has(id);
  const fromSized = { ...fromStates, ...sizedHere(draft, from, fromStates, to.states) };
  return {
    from: { ...from, states: { ...fromSized, ...asOneWithMap(draft.elements, from.states, fromSized, to.states) } },
    to: { ...to, states: { ...toStates, ...Object.fromEntries(Object.entries(sizedHere(draft, to, toStates, from.states)).filter(([id]) => moved(id))) } },
  };
}

/**
 * The parts of a map that comes back to a still without it, with the looks they have there: the map
 * is hidden, and they with it. If they were hidden too they would come slower than their map.
 * Not a region that stands off its map there: nothing here would hide it.
 */
function asOneWithMap(elements: readonly Element[], before: Readonly<Record<string, ElementState>>, states: Readonly<Record<string, ElementState>>, to: Readonly<Record<string, ElementState>>): Record<string, ElementState> {
  const maps = new Set(elements.filter(({ id, content }) => content.kind === 'map' && !before[id] && states[id]).map(({ id }) => id));
  const parts = new Set(maps);
  for (const { id, parentId } of parentOrder(elements)) if (parentId !== undefined && parts.has(parentId)) parts.add(id);
  return Object.fromEntries([...parts].flatMap((id): Array<[string, ElementState]> => {
    const [state, there] = [states[id], to[id]];
    if (before[id] || !state || !there || there.detached) return [];
    const { opacity, highlight, dim } = there;
    return [[id, maps.has(id) ? { ...state, ...(dim === undefined ? {} : { dim }) } : { ...state, opacity, ...(highlight === undefined ? {} : { highlight }) }]];
  }));
}

/** What is hidden on a still and sized for its camera, in its place there: what it does not have itself, and what the other still shows. */
function sizedHere(draft: StoryDraft, still: Snapshot, states: Record<string, ElementState>, other: Readonly<Record<string, ElementState>>): Record<string, ElementState> {
  const boxes = partsInPlace(draft, states, cameraOrFrame(draft.frame, still.camera));
  return Object.fromEntries(
    Object.entries(boxes).flatMap(([id, box]): Array<[string, ElementState]> => {
      const state = states[id];
      const isWanted = state && state.opacity <= VISIBLE && other[id]?.detached !== true && (!still.states[id] || (other[id]?.opacity ?? 0) > VISIBLE);
      return isWanted ? [[id, { ...state, ...box }]] : [];
    }),
  );
}

/**
 * Whether another move into or out of a still shows an element at another box. Without a box
 * on the still it comes and goes in its place in both moves; with one it would slide in the other.
 */
function comesElsewhere(draft: StoryDraft, stillId: string, id: string, box: ElementState | undefined): boolean {
  const isSame = (other: ElementState): boolean => (['x', 'y', 'width', 'height'] as const).every((side) => other[side] === box?.[side]);
  return neighbours(draft, stillId).some(({ states: { [id]: other } }) => other !== undefined && other.opacity > VISIBLE && !isSame(other));
}

/** The stills that a move goes to from this one, or comes from. */
function neighbours({ transitions, snapshots }: StoryDraft, stillId: string): Snapshot[] {
  const ids = new Set(transitions.flatMap(({ fromSnapshotId, toSnapshotId }) => (fromSnapshotId === stillId ? [toSnapshotId] : toSnapshotId === stillId ? [fromSnapshotId] : [])));
  return snapshots.filter(({ id }) => ids.has(id));
}

function hiddenLike(states: Readonly<Record<string, ElementState>>, isWanted: (id: string) => boolean): Record<string, ElementState> {
  return Object.fromEntries(
    Object.entries(states).flatMap(([id, { typing: _typing, counting: _counting, tilt: _tilt, raise: _raise, ...state }]) => (isWanted(id) ? [[id, state.draw === undefined ? { ...state, opacity: 0 } : { ...state, draw: 0 }]] : [])),
  );
}

/**
 * Parts of a map keep their box on the curve of the camera, or their size on the frame would
 * change: markers, their labels, and the names of regions that have another size close up.
 * Such a name is gone first, as there is no room for it further away, and another comes last.
 * Markers come back with the land, which has no window.
 */
function backTiming(elements: readonly Element[], from: Readonly<Record<string, ElementState>>, to: Readonly<Record<string, ElementState>>): Record<string, TimingWindow> {
  const before = resolveWorldStates(elements, from);
  const after = resolveWorldStates(elements, to);
  const isResized = (id: string): boolean => Math.abs((from[id]?.height ?? 0) - (to[id]?.height ?? 0)) > VISIBLE * (to[id]?.height ?? 0);
  const onMap = new Map(
    elements.flatMap(({ id, content }): Array<[string, 'marker' | 'name']> => {
      if (content.kind !== 'marker' && content.kind !== 'map-region') return [];
      const labels = [content.nameId, content.figureId].filter((each) => each !== undefined);
      return content.kind === 'marker' ? [id, ...labels].map((each) => [each, 'marker']) : labels.filter(isResized).map((each) => [each, 'name']);
    }),
  );
  return Object.fromEntries(
    elements.flatMap(({ id, content }): Array<[string, TimingWindow]> => {
      const isLine = content.kind === 'connector';
      const shows = (world: Readonly<Record<string, ElementState>>): boolean => (isLine ? (world[id]?.draw ?? 0) : (world[id]?.opacity ?? 0)) > VISIBLE;
      if (shows(before) === shows(after)) return [];
      const part = onMap.get(id);
      if (part) return shows(before) ? [[id, { ...FADE_WHILE_LEAVING, only: 'opacity' }]] : part === 'name' ? [[id, { ...RETURNING, only: 'opacity' }]] : [];
      return [[id, shows(before) ? (isLine ? RETRACT_WINDOW : LEAVING) : isLine ? DRAW_WINDOW : RETURNING]];
    }),
  );
}
