import type { WrittenName } from './aliases';
import type { ElementState } from '../types';

/**
 * Reveal in a free scene: one key snapshot whose elements arrive in steps, one step per
 * speech segment of its beat. Code writes the in-between pictures (interim snapshots with a
 * beat each), so the key snapshot stays the one main picture. Works for any element: a step
 * names ids, and the children of an element come with it.
 */

export const REVEAL_ENTRANCES = ['fade', 'rise', 'left', 'right', 'grow'] as const;
export type RevealEntrance = (typeof REVEAL_ENTRANCES)[number];

export interface RevealSpec {
  /** One list of element ids per step; a plain id is a step of its own. */
  steps: string[][];
  enter: RevealEntrance;
  /** Arranged elements make room as they arrive, instead of waiting at their final place. */
  reflow: boolean;
}

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The reveal of a snapshot, or the faults that make it unusable. */
export function readReveal(value: unknown, where: string, known: ReadonlySet<string>, written: Extract<WrittenName, 'reveal' | 'build'> = 'reveal'): { reveal: RevealSpec | null; faults: string[] } {
  if (value === undefined) return { reveal: null, faults: [] };
  const at = `${where}: ${written}`;
  if (!isRecord(value) || !Array.isArray(value.steps)) return { reveal: null, faults: [`${at} must be { "steps": [ … ] }.`] };
  const steps = value.steps.map((step) => (typeof step === 'string' ? [step] : Array.isArray(step) ? step.filter((id): id is string => typeof id === 'string') : []));
  const faults: string[] = [];
  if (steps.length < 2) faults.push(`${at} needs at least two steps.`);
  if (steps.some((step) => step.length === 0)) faults.push(`${at}: every step names at least one element.`);
  const unknown = steps.flat().filter((id) => !known.has(id));
  if (unknown.length > 0) faults.push(`${at} names elements that do not exist: ${unknown.join(', ')}.`);
  const enter = value.enter ?? 'rise';
  if (!REVEAL_ENTRANCES.includes(enter as RevealEntrance)) faults.push(`${at}: "enter" must be one of ${REVEAL_ENTRANCES.join(', ')}.`);
  if (faults.length > 0) return { reveal: null, faults };
  return { reveal: { steps, enter: enter as RevealEntrance, reflow: value.reflow === true }, faults: [] };
}

/** Where an element waits before it arrives, unseen. */
export function waiting(box: ElementState, enter: RevealEntrance): ElementState {
  const hidden = { ...box, opacity: 0 };
  if (enter === 'rise') return { ...hidden, y: box.y + box.height * 0.35 };
  if (enter === 'left') return { ...hidden, x: box.x - box.width * 0.5 };
  if (enter === 'right') return { ...hidden, x: box.x + box.width * 0.5 };
  if (enter === 'grow') return { ...hidden, x: box.x + box.width * 0.2, y: box.y + box.height * 0.2, width: box.width * 0.6, height: box.height * 0.6 };
  return hidden;
}

/** The id of the picture after `step` steps (counted from 1); the last step is the key snapshot itself. */
export const stepId = (snapshotId: string, step: number): string => `${snapshotId}--step-${step}`;

/**
 * Splits the beat of a revealed snapshot into one beat per step, retargets the move into it to its
 * first step, and adds the moves between the steps. Returns faults when the beat does not fit.
 */
export function splitBeats(
  snapshotId: string,
  stepCount: number,
  beats: readonly Json[],
  transitions: readonly Json[],
): { beats: Json[]; transitions: Json[]; faults: string[] } {
  const own = beats.filter((beat) => beat.snapshotId === snapshotId);
  if (own.length !== 1) return { beats: [...beats], transitions: [...transitions], faults: [`Snapshot "${snapshotId}" is revealed in steps, so exactly one beat may show it; ${own.length} do.`] };
  const beat = own[0];
  const segments = [beat.speechSegmentId, ...(Array.isArray(beat.moreSegmentIds) ? beat.moreSegmentIds : [])];
  if (segments.length !== stepCount) {
    return {
      beats: [...beats],
      transitions: [...transitions],
      faults: [`Snapshot "${snapshotId}" is revealed in ${stepCount} steps, but its beat speaks ${segments.length} segment(s). Give one step per segment: list the further segments in "moreSegmentIds", or change the steps.`],
    };
  }
  const ids = Array.from({ length: stepCount }, (_, index) => (index === stepCount - 1 ? snapshotId : stepId(snapshotId, index + 1)));
  const split = ids.map((id, index) => ({ id: `${String(beat.id)}--step-${index + 1}`, snapshotId: id, speechSegmentId: segments[index] }));
  const nextBeats = beats.flatMap((each) => (each === beat ? split : [each]));
  const retargeted = transitions.map((move) => (move.toSnapshotId === snapshotId ? { ...move, toSnapshotId: ids[0] } : move));
  // Ids are kept from when `reveal` was `build`, so the same answer compiles to the same project.
  const between = ids.slice(1).map((id, index) => ({
    id: `${snapshotId}--build-${index + 1}`,
    fromSnapshotId: ids[index],
    toSnapshotId: id,
    durationSeconds: 0.8,
    ease: 'settle',
  }));
  return { beats: nextBeats, transitions: [...retargeted, ...between], faults: [] };
}
