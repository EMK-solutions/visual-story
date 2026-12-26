import { frameOfStep, isStepId } from './moves';
import { shownBeats } from './read';

/**
 * The transitions of a merged animated draft (ADR-022): what is played stays as it was unless a change was sent,
 * and every two frames that follow each other have a move. Pure.
 */

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const recordsOf = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isRecord) : []);

const pairKey = (from: unknown, to: unknown): string => `${String(from)}\u0000${String(to)}`;
const keyOf = (move: Json): string => pairKey(move.fromSnapshotId, move.toSnapshotId);

/** The pairs of frames that follow each other in the beats. */
function pairsOf(answer: Json): [string, string][] {
  const shown = shownBeats(answer).map((beat) => beat.snapshotId);
  return shown.slice(1).flatMap((to, index): [string, string][] => (shown[index] === to ? [] : [[shown[index] as string, to]]));
}

/** A transition the answer may name although its ends are not frames: into or between the steps of a reveal. */
const isOfStep = ({ fromSnapshotId, toSnapshotId }: Json): boolean => [fromSnapshotId, toSnapshotId].some((id) => typeof id === 'string' && isStepId(id) && frameOfStep(id) !== id);

/** The sent transitions that can be played in `answer`, and a fault for each other one: it is left out, so the base's stays. */
export function usableTransitions(answer: Json, sent: unknown): { sent: unknown; faults: string[] } {
  if (!Array.isArray(sent)) return { sent, faults: [] };
  const pairs = new Set(pairsOf(answer).map(([from, to]) => pairKey(from, to)));
  const isUsable = (move: unknown): boolean => !isRecord(move) || typeof move.id !== 'string' || pairs.has(keyOf(move)) || isOfStep(move);
  const faults = sent.filter((move) => !isUsable(move)).map((move) => `Transition "${String((move as Json).id)}" needs "fromSnapshotId" and "toSnapshotId" of two key frames that follow each other in the beats. Send it complete.`);
  return { sent: sent.filter(isUsable), faults };
}

/** The move made for two frames that now follow each other and that no transition of either answer joins. */
const defaultMove = (from: string, to: string): Json => ({ id: `move-${from}-${to}`, fromSnapshotId: from, toSnapshotId: to, durationSeconds: 1, ease: 'settle' });

/**
 * `merged`: the merged answer, its transitions in the base's order with the sent ones in place. A sent transition is
 * the only one of its pair (the player takes the first); a move of frames that followed each other in `base` and no
 * longer do goes; a new pair gets a default move.
 */
export function withPlayedMoves(base: Json, merged: Json, sent: unknown): Json {
  const sentIds = new Set(recordsOf(sent).map((move) => move.id));
  // One without an id was not merged, so it takes the place of nothing.
  const sentPairs = new Set(recordsOf(sent).filter((move) => typeof move.id === 'string').map(keyOf));
  const pairs = pairsOf(merged);
  const played = new Set(pairs.map(([from, to]) => pairKey(from, to)));
  const stale = new Set(pairsOf(base).map(([from, to]) => pairKey(from, to)).filter((key) => !played.has(key)));
  const kept = recordsOf(merged.transitions).filter((move) => !stale.has(keyOf(move)) && (sentIds.has(move.id) || !sentPairs.has(keyOf(move))));
  const joined = new Set(kept.map(keyOf));
  const made = [...new Map(pairs.filter(([from, to]) => !joined.has(pairKey(from, to))).map(([from, to]) => [pairKey(from, to), defaultMove(from, to)])).values()];
  return { ...merged, transitions: [...kept, ...made] };
}

/**
 * The snapshots of a merged draft: the base's in their order, stills that no beat shows where they were (headers and
 * changed words follow the written order), each new key frame before the next frame the beats show, and each new still
 * that a move passes through before the frame that move leads to.
 */
export function withNewFramesPlaced(base: Json, merged: Json): Json {
  if (!Array.isArray(merged.snapshots)) return merged;
  const old = new Set(recordsOf(base.snapshots).map((one) => one.id));
  const shown = shownBeats(merged).map((beat) => beat.snapshotId);
  const isNew = (one: unknown): one is Json => isRecord(one) && !old.has(one.id) && shown.includes(String(one.id));
  const placeOf = (one: Json): number => shown.indexOf(String(one.id));
  const added = merged.snapshots.filter(isNew).sort((a, b) => placeOf(a) - placeOf(b));
  const snapshots = added.reduce<unknown[]>(
    (list, one) => {
      const next = shown.slice(placeOf(one) + 1).find((id) => list.some((other) => isRecord(other) && other.id === id));
      const at = next === undefined ? list.length : list.findIndex((other) => isRecord(other) && other.id === next);
      return [...list.slice(0, at), one, ...list.slice(at)];
    },
    merged.snapshots.filter((one) => !isNew(one)),
  );
  return { ...merged, snapshots: withCrossedPlaced(merged, old, snapshots) };
}

/** The new stills no beat shows, each before the frame its transition leads to. */
function withCrossedPlaced(merged: Json, old: ReadonlySet<unknown>, snapshots: readonly unknown[]): unknown[] {
  const leadsTo = new Map(recordsOf(merged.transitions).flatMap((move) => recordsOf(move.via).map((stop) => [stop.snapshotId, move.toSnapshotId] as const)));
  const shown = new Set<unknown>(shownBeats(merged).map((beat) => beat.snapshotId));
  const isCrossed = (one: unknown): one is Json => isRecord(one) && !old.has(one.id) && !shown.has(one.id) && leadsTo.has(one.id);
  const crossed = snapshots.filter(isCrossed);
  const rest = snapshots.filter((one) => !isCrossed(one));
  return rest.flatMap((one) => [...(isRecord(one) ? crossed.filter((still) => leadsTo.get(still.id) === one.id) : []), one]).concat(crossed.filter((still) => !rest.some((one) => isRecord(one) && one.id === leadsTo.get(still.id))));
}
