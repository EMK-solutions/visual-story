import { stagingSchema } from './schema';
import { CONTENT_STAGING, sameStaging, type Staging } from './types';

/**
 * The least duration of a move that changes the layout. It is a floor, not advice: at 0.8 s words that cross the picture
 * are too fast to follow. The stories with a speaker take 1.2 s or more (compared in plan RS, P2.14).
 */
export const MIN_LAYOUT_CHANGE_SECONDS = 0.8;

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether a written duration is a move too short to see a layout change in. 0 is a cut, which stays one. */
const isTooShort = (seconds: unknown): boolean => typeof seconds === 'number' && seconds > 0 && seconds < MIN_LAYOUT_CHANGE_SECONDS;

/** A written staging that reads; what does not read counts as none, and the validation reports it. */
const writtenStaging = (staging: unknown): Staging => {
  const read = stagingSchema.safeParse(staging);
  return read.success ? read.data : CONTENT_STAGING;
};

/**
 * The transitions of a free answer with every move between two different layouts at least `MIN_LAYOUT_CHANGE_SECONDS`
 * long, each `via` leg on its own. Applied once, when an answer is assembled: a stored story is never changed.
 */
export function withLayoutPace(transitions: readonly Json[], snapshots: readonly Json[]): Json[] {
  const stagings = new Map(snapshots.map(({ id, staging }) => [String(id), writtenStaging(staging)]));
  const changesLayout = (fromId: unknown, toId: unknown): boolean => {
    const [from, to] = [stagings.get(String(fromId)), stagings.get(String(toId))];
    return from !== undefined && to !== undefined && !sameStaging(from, to);
  };
  return transitions.map((transition) => {
    const legs: unknown[] = Array.isArray(transition.via) ? transition.via : [];
    const stops = [transition.fromSnapshotId, ...legs.map((leg) => (isRecord(leg) ? leg.snapshotId : undefined)), transition.toSnapshotId];
    const via = legs.map((leg, index) =>
      isRecord(leg) && isTooShort(leg.durationSeconds) && changesLayout(stops[index], stops[index + 1]) ? { ...leg, durationSeconds: MIN_LAYOUT_CHANGE_SECONDS } : leg,
    );
    const paced = via.some((leg, index) => leg !== legs[index]) ? { ...transition, via } : transition;
    if (!isTooShort(transition.durationSeconds) || !changesLayout(stops[stops.length - 2], transition.toSnapshotId)) return paced;
    return { ...paced, durationSeconds: MIN_LAYOUT_CHANGE_SECONDS, ...(transition.ease === 'linear' ? { ease: 'settle' } : {}) };
  });
}
