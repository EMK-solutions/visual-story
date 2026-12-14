/** The move into a picture, stretched over its line: each item that waits arrives in its own time. */
import type { Element, ElementState, Project, Snapshot, TimingWindow, TransitionSegment, VoiceCue } from '../types';
import { arrivingItems, lineage } from './arrivals';
import { CUE_REST_SECONDS, LINE_DRAW_SECONDS } from './pacing';

export interface CuedMove {
  project: Project;
  move: TransitionSegment;
  cues: readonly VoiceCue[];
  lastSnapshotId: string;
  /** End of the beat's first speech segment. With one segment, the end of its block. */
  endSeconds: number;
}

interface Span {
  startSeconds: number;
  endSeconds: number;
}

/**
 * The same move, lasting until its last item is there. Items with a cue, and the
 * lines to them, get their own time; everything else moves at the same second and
 * in the same way as before. The same segment object when no cue applies. Cues of
 * elements that are unknown or not new have no effect.
 */
export function stretched({ project, move, cues, lastSnapshotId, endSeconds }: CuedMove): TransitionSegment {
  const items = new Set(arrivingItems(project, move, lastSnapshotId).map(({ id }) => id));
  const own = new Map<string, Span>(cues.filter(({ elementId }) => items.has(elementId)).map((cue) => [cue.elementId, cue]));
  const { startSeconds } = move;
  if (own.size === 0 || endSeconds <= startSeconds) return move;
  const [from, to] = [move.fromSnapshotId, move.toSnapshotId].map((id) => project.story.snapshots.find((snapshot) => snapshot.id === id));
  if (!from || !to) return move;
  for (const [id, span] of lineSpans(project.story.elements, from, to, own)) own.set(id, span);

  const ends = [...own.values()].map((span) => span.endSeconds);
  const ownEnd = startSeconds + move.durationSeconds;
  // Whatever the cues say, a moment is left to hold the finished picture.
  const lastEnd = Math.min(Math.max(ownEnd, endSeconds - CUE_REST_SECONDS), Math.max(ownEnd, ...ends));
  const durationSeconds = lastEnd - startSeconds;
  if (!(durationSeconds > 0)) return move;
  const share = (seconds: number): number => Math.min(1, Math.max(0, (seconds - startSeconds) / durationSeconds));
  const factor = move.durationSeconds / durationSeconds;
  const timing: Record<string, TimingWindow> = {};
  for (const id of new Set([...Object.keys(from.states), ...Object.keys(to.states)])) {
    const span = own.get(id);
    const { start, end } = move.timing?.[id] ?? { start: 0, end: 1 };
    timing[id] = span ? { start: share(span.startSeconds), end: share(span.endSeconds) } : { start: start * factor, end: end * factor };
  }
  return { ...move, durationSeconds, timing };
}

/** A new line to an item that waits draws when both its ends are there. */
function lineSpans(elements: readonly Element[], from: Snapshot, to: Snapshot, cued: ReadonlyMap<string, Span>): [string, Span][] {
  const byId = new Map(elements.map((element) => [element.id, element]));
  const arrivalOf = (id: string): number[] => lineage(byId, id).flatMap((each) => cued.get(each)?.endSeconds ?? []);
  return elements.flatMap(({ id, content }): [string, Span][] => {
    if (content.kind !== 'connector' || isDrawn(from.states[id]) || !isDrawn(to.states[id])) return [];
    const arrivals = [...arrivalOf(content.fromId), ...arrivalOf(content.toId)];
    if (arrivals.length === 0) return [];
    const ready = Math.max(...arrivals);
    return [[id, { startSeconds: ready, endSeconds: ready + LINE_DRAW_SECONDS }]];
  });
}

const isDrawn = (state: ElementState | undefined): boolean => state !== undefined && state.opacity > 0.01 && (state.draw ?? 1) > 0.01;
