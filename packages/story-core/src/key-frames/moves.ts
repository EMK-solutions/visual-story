import type { ElementState, Project, Snapshot, Transition } from '../types';
import { segmentIdsOf } from '../speech';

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

/** The place an element that is not seen has at one end of a move: where it comes from, or where it goes. */
const hiddenPlace = ({ x, y, width, height, value, draw }: ElementState) => ({ x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height), value, draw });

/** The hidden places at both ends of the elements seen at the other end. */
function hiddenPlaces(from: Snapshot, to: Snapshot, keyOf: (id: string) => string): Json {
  const isSeen = (state: ElementState | undefined): boolean => state !== undefined && state.opacity > SEEN;
  const found: Json = {};
  for (const [side, still, other] of [['from', from, to], ['to', to, from]] as const) {
    for (const [id, state] of Object.entries(still.states)) {
      if (!isSeen(state) && isSeen(other.states[id])) found[`${side} ${keyOf(id)}`] = hiddenPlace(state);
    }
  }
  return found;
}

/** The snapshots the beats show, in order of play. */
const shownInPlay = (project: Project): string[] =>
  project.story.sceneIds.flatMap((sceneId) => (project.story.scenes[sceneId]?.beats ?? []).filter((beat) => segmentIdsOf(beat).length > 0).map((beat) => beat.snapshotId));

export interface FrameMoves {
  /** By the frame the move comes from. */
  into: Map<string, unknown>;
  /** The steps of the frame's reveal and the moves between them; null without one. */
  reveal: unknown;
}

/** The move the player plays between two snapshots: the first written for the pair (`timeline.ts`). */
const playedMove = (project: Project, from: string, to: string): Transition | undefined =>
  project.story.transitions.find((one) => one.fromSnapshotId === from && one.toSnapshotId === to);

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
    const played = { ...rest, ...(timing === undefined ? {} : { timing: renamed(timing, keyOf) }) };
    if (frameOfStep(from) === frameId) {
      const still = stills.get(from);
      steps.set(`${from}>${to}`, { move: played, picture: still === undefined ? null : picture(still, keyOf) });
      return;
    }
    const start = stills.get(from);
    const end = stills.get(to);
    const via = (move?.via ?? []).map((stop) => {
      const still = stills.get(stop.snapshotId);
      return still === undefined ? null : picture(still, keyOf);
    });
    into.set(frameOfStep(from), { move: played, via, hidden: start === undefined || end === undefined ? {} : hiddenPlaces(start, end, keyOf) });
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
export const isMoveWrittenAlike = (before: unknown, after: unknown, frameId: string): boolean => JSON.stringify(writtenFor(before, frameId)) === JSON.stringify(writtenFor(after, frameId));
