import type { ElementState, Project, Snapshot, Transition } from '../types';

/**
 * The move into a key frame of an animated draft (ADR-022), as the player plays it: one move from every frame
 * that comes before it in the beats, and the steps of its reveal. Pure.
 */

/** A step of a reveal is named `<frame>--step-N` (`free/reveal.ts`). */
const STEP = /--step-\d+$/;
export const frameOfStep = (snapshotId: string): string => snapshotId.replace(STEP, '');
export const isStepId = (snapshotId: string): boolean => STEP.test(snapshotId);

/** A state counts as seen above this opacity (as `SEEN_OPACITY`). */
const SEEN = 0.01;

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** Keys of a record by element, renamed so that an engine-numbered element is named the same in both stories. */
const renamed = <T>(record: Readonly<Record<string, T>>, keyOf: (id: string) => string): Record<string, T> =>
  Object.fromEntries(Object.entries(record).map(([id, value]) => [keyOf(id), value]));

const picture = (snapshot: Snapshot, keyOf: (id: string) => string) => ({ camera: snapshot.camera, staging: snapshot.staging, states: renamed(snapshot.states, keyOf) });

/** The states at both ends of the elements seen only at the other end: where they come from, or where they go. */
function hiddenPlaces(from: Snapshot, to: Snapshot, keyOf: (id: string) => string): Json {
  const isSeen = (state: ElementState | undefined): boolean => state !== undefined && state.opacity > SEEN;
  const found: Json = {};
  for (const [side, still, other] of [['from', from, to], ['to', to, from]] as const) {
    for (const [id, state] of Object.entries(still.states)) {
      if (!isSeen(state) && isSeen(other.states[id])) found[`${side} ${keyOf(id)}`] = state;
    }
  }
  return found;
}

/** The snapshots the beats show, in order of play. */
const shownInPlay = (project: Project): string[] =>
  project.story.sceneIds.flatMap((sceneId) => (project.story.scenes[sceneId]?.beats ?? []).map((beat) => beat.snapshotId));

/** The move the player plays between two snapshots: the first written for the pair (`timeline.ts`). */
const playedMove = (project: Project, from: string, to: string): Transition | undefined =>
  project.story.transitions.find((one) => one.fromSnapshotId === from && one.toSnapshotId === to);

/** The stills a move plays through, its two ends included. */
const stillsOf = (project: Project, from: string, to: string): Snapshot[] =>
  [from, ...(playedMove(project, from, to)?.via ?? []).map((stop) => stop.snapshotId), to].flatMap((id) => project.story.snapshots.find((one) => one.id === id) ?? []);

/** The elements seen in a move during which the camera changes: only there an element anchored to the view plays otherwise. */
function seenUnderCamera(stills: readonly Snapshot[]): Set<string> {
  const [first] = stills;
  if (stills.every((one) => sameMove(one.camera, first?.camera))) return new Set();
  return new Set(stills.flatMap((one) => Object.entries(one.states).flatMap(([id, state]) => (state.opacity > SEEN ? [id] : []))));
}

/** The elements that stand still on screen while the camera of this move changes. */
function anchoredIn(project: Project, from: string, to: string, keyOf: (id: string) => string): Record<string, true> {
  const seen = seenUnderCamera(stillsOf(project, from, to));
  return Object.fromEntries(project.story.elements.flatMap((element) => (element.anchor === 'view' && seen.has(element.id) ? [[keyOf(element.id), true] as const] : [])));
}

/**
 * The engine anchors a header to the view by the camera moves of the whole story (`areas/anchor-fields.ts`), so a camera
 * change in one frame can take the anchor away in every other move. An element keeps the anchor it had in `from`
 * wherever a camera move that is still there shows it; one whose anchor the answers write (`isWritten`) is left alone.
 * Pure; `to` itself when nothing changed.
 */
export function withKeptAnchors(from: Project, to: Project, isWritten: (elementId: string) => boolean = () => false): Project {
  const shown = shownInPlay(to);
  const kept = shown.slice(1).flatMap((id, index): Set<string>[] => {
    const [was, is] = [from, to].map((project) => stillsOf(project, shown[index] as string, id));
    const isSame = was !== undefined && is !== undefined && was.length === is.length && was.every((one, at) => sameMove(one.camera, is[at]?.camera));
    return isSame ? [seenUnderCamera(is)] : [];
  });
  const before = new Map(from.story.elements.map((element) => [element.id, element]));
  let isChanged = false;
  const elements = to.story.elements.map((element) => {
    const old = before.get(element.id);
    if (old === undefined || old.anchor === element.anchor || isWritten(element.id) || !kept.some((seen) => seen.has(element.id))) return element;
    isChanged = true;
    const { anchor: _anchor, ...rest } = element;
    return old.anchor === undefined ? rest : { ...rest, anchor: old.anchor };
  });
  return isChanged ? { ...to, story: { ...to.story, elements } } : to;
}

export interface FrameMoves {
  /** By the frame the move comes from. */
  into: Map<string, unknown>;
  /** The steps of the frame's reveal and the moves between them; null without one. */
  reveal: unknown;
}

/** `keyOf`: the name an element is matched by. Values are plain, to compare by value. */
export function movesInto(project: Project, frameId: string, keyOf: (id: string) => string): FrameMoves {
  const stills = new Map(project.story.snapshots.map((one) => [one.id, one]));
  const shown = shownInPlay(project);
  const into = new Map<string, unknown>();
  const steps = new Map<string, unknown>();
  shown.forEach((to, index) => {
    const from = shown[index - 1];
    if (from === undefined || from === to || frameOfStep(to) !== frameId) return;
    const move = playedMove(project, from, to);
    const { id: _id, fromSnapshotId: _from, toSnapshotId: _to, timing, ...rest } = move ?? ({} as Partial<Transition>);
    // What the player fills in for a field left out (`timeline.ts`) is the same move.
    const filled = move === undefined ? rest : { ...rest, ease: move.ease ?? 'settle', path: move.path ?? 'straight', via: move.via ?? [] };
    const played = { ...filled, ...(timing === undefined ? {} : { timing: renamed(timing, keyOf) }) };
    if (frameOfStep(from) === frameId) {
      const still = stills.get(from);
      steps.set(`${from}>${to}`, { move: played, anchored: anchoredIn(project, from, to, keyOf), picture: still === undefined ? null : picture(still, keyOf) });
      return;
    }
    const start = stills.get(from);
    const end = stills.get(to);
    const via = (move?.via ?? []).map((stop) => {
      const still = stills.get(stop.snapshotId);
      return still === undefined ? null : picture(still, keyOf);
    });
    into.set(frameOfStep(from), { move: played, anchored: anchoredIn(project, from, to, keyOf), via, hidden: start === undefined || end === undefined ? {} : hiddenPlaces(start, end, keyOf) });
  });
  return { into, reveal: steps.size === 0 ? null : Object.fromEntries(steps) };
}

/** What an answer writes for the move into a frame: its transitions, its reveal and the stills the moves cross. */
function writtenFor(answer: unknown, frameId: string): { transitions: Json[]; reveal: unknown; via: unknown[] } {
  const record = isRecord(answer) ? answer : {};
  const snapshots = listOf(record.snapshots).filter(isRecord);
  const transitions = listOf(record.transitions)
    .filter(isRecord)
    .filter((one) => one.toSnapshotId === frameId);
  const crossed = transitions.flatMap((one) => listOf(one.via).filter(isRecord)).map((stop) => stop.snapshotId);
  return {
    transitions,
    reveal: snapshots.find((one) => one.id === frameId)?.reveal ?? null,
    via: snapshots.filter((one) => crossed.includes(one.id)),
  };
}

/** The move into a key frame as an answer writes it, as text for the model; `undefined` when it writes nothing of it. */
export function writtenMoveInto(answer: unknown): (frameId: string) => string | undefined {
  return (frameId) => {
    const { transitions, reveal, via } = writtenFor(answer, frameId);
    const parts = [
      ...transitions.map((one) => JSON.stringify(one)),
      ...(reveal === null ? [] : [`"reveal" of "${frameId}": ${JSON.stringify(reveal)}`]),
      ...via.map((one) => JSON.stringify(one)),
    ];
    return parts.length === 0 ? undefined : parts.join(', ');
  };
}

/** Whether two answers write the move into a frame the same. */
export const isMoveWrittenAlike = (before: unknown, after: unknown, frameId: string): boolean => sameMove(writtenFor(before, frameId), writtenFor(after, frameId));

const BOX_FIELDS: ReadonlySet<string> = new Set(['x', 'y', 'width', 'height']);

/**
 * Two moves alike within the tolerances of a still (`compare.ts`), so an engine's rounding is no difference. A box of
 * an attached child is in fractions of its parent, told by its small numbers. A field left out counts as `undefined`.
 */
export function sameMove(a: unknown, b: unknown, field = ''): boolean {
  if (typeof a === 'number' && typeof b === 'number') {
    const isPixels = BOX_FIELDS.has(field) && Math.max(Math.abs(a), Math.abs(b)) > 2;
    return Math.abs(a - b) <= (isPixels ? 0.5 : 0.0005);
  }
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((one, index) => sameMove(one, b[index]));
  if (isRecord(a) && isRecord(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => sameMove(a[key], b[key], key));
  return a === b;
}
