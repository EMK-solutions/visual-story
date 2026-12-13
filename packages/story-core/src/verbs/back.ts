import { resolveWorldStates } from '../nesting';
import type { Element, ElementState, Snapshot, TimingWindow } from '../types';
import { DRAW_WINDOW, RETRACT_WINDOW, goTo, requireStill, spoken, type StoryDraft, type View } from './builder';
import { FADE_WHILE_LEAVING } from './common';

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
/** What only the picture we leave has is gone before the camera is far; what only the earlier one has comes as it lands. */
const LEAVING: TimingWindow = { start: 0, end: 0.45 };
const RETURNING: TimingWindow = { start: 0.45, end: 1 };

export function back(draft: StoryDraft, step: BackStep): StoryDraft {
  const still = requireStill(draft, 'back');
  const view = draft.views.at(-1);
  if (!view) throw new Error('"back" needs an earlier "zoom" or "travel" to come back from');
  const restored = restoredDraft(draft, view);
  const overview = requireSnapshot(restored, view.snapshotId);
  const target = step.copy ? copyOf(restored, overview, step) : overview;
  const from = requireSnapshot(restored, still.snapshotId);
  const ends = withEachOther(restored, from, target);
  const others = restored.snapshots.filter(({ id }) => id !== target.id);
  return goTo({ ...restored, snapshots: step.copy ? [...others.map(swap(ends.from)), ends.to] : restored.snapshots.map(swap(ends.from)).map(swap(ends.to)) }, ends.to, {
    ...(step.copy || step.line !== undefined ? spoken(step.line) : { line: '', hold: step.rest ?? REST_SECONDS }),
    move: { seconds: step.seconds ?? view.seconds ?? BACK_SECONDS, ease: 'glide', path: 'straight' },
    timing: backTiming(restored.elements, ends.from.states, ends.to.states),
  });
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

/** A silent still that looks like the earlier one. Its texts are not typed in again, and its numbers do not count again. */
function copyOf(draft: StoryDraft, snapshot: Snapshot, step: BackStep): Snapshot {
  const untyped = ({ typing: _typing, counting: _counting, ...state }: ElementState): ElementState => state;
  return {
    id: `${draft.id}-s${draft.snapshots.length + 1}`,
    title: step.title ?? `${snapshot.title} · back`,
    ...(step.line === undefined ? { kind: 'interim' as const } : {}),
    states: Object.fromEntries(Object.entries(snapshot.states).map(([id, state]) => [id, untyped(state)])),
    ...(snapshot.camera ? { camera: snapshot.camera } : {}),
  };
}

/**
 * Both stills with every element of the other one, hidden at its own box, so it
 * fades where it stands. One that is hidden here already waits at the other's box,
 * unless the still before shows it: then it is still on its way out.
 */
function withEachOther(draft: StoryDraft, from: Snapshot, to: Snapshot): { from: Snapshot; to: Snapshot } {
  const before = draft.transitions.filter(({ toSnapshotId }) => toSnapshotId === from.id).at(-1)?.fromSnapshotId;
  const earlier = draft.snapshots.find(({ id }) => id === before);
  const seen = earlier ? resolveWorldStates(draft.elements, earlier.states) : {};
  const isWaiting = (id: string): boolean => (from.states[id]?.opacity ?? 0) <= VISIBLE && (seen[id]?.opacity ?? 0) <= VISIBLE;
  return {
    from: { ...from, states: { ...from.states, ...hiddenLike(to.states, (id) => !from.states[id] || isWaiting(id)) } },
    to: { ...to, states: { ...to.states, ...hiddenLike(from.states, (id) => !to.states[id]) } },
  };
}

function hiddenLike(states: Readonly<Record<string, ElementState>>, isWanted: (id: string) => boolean): Record<string, ElementState> {
  return Object.fromEntries(
    Object.entries(states).flatMap(([id, { typing: _typing, counting: _counting, ...state }]) => (isWanted(id) ? [[id, state.draw === undefined ? { ...state, opacity: 0 } : { ...state, draw: 0 }]] : [])),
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
      if (content.kind !== 'marker' && content.kind !== 'region') return [];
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
