import type { LetterPart, TextStep } from './types';

/** The list of an author's steps: a new one put in, and the list kept short. Pure. */

/** Presses on one control that follow each other this closely are one step. */
export const ONE_STEP_MS = 1500;
/** The most steps a version keeps. */
export const MAX_TEXT_STEPS = 500;

type Mergeable = Extract<TextStep['change'], { from: unknown }>;
const hasFrom = (change: TextStep['change']): change is Mergeable => 'from' in change;

/** The letters a change is for, of a stat. */
export const partOf = (change: TextStep['change']): LetterPart | undefined => ('part' in change ? change.part : undefined);

/** Whether the later step only goes on with the earlier one. */
function isSameControl({ elementId, isOwn, change: a }: TextStep, { elementId: other, isOwn: isOtherOwn, change: b }: TextStep): boolean {
  return elementId === other && isOwn === isOtherOwn && a.kind === b.kind && partOf(a) === partOf(b) && (a.kind !== 'words' || b.kind !== 'words' || a.field === b.field);
}

/** Both as one step: it starts where the earlier one did. */
function merged(earlier: TextStep, later: TextStep): TextStep {
  if (!hasFrom(earlier.change) || !hasFrom(later.change)) return later;
  return { ...later, change: { ...later.change, from: earlier.change.from } as TextStep['change'] };
}

/** Kinds whose steps do not depend on the steps between them. */
const isFree = ({ isOwn, change: { kind } }: TextStep): boolean => !(isOwn && kind === 'words') && kind !== 'box' && kind !== 'lines' && kind !== 'size';

/** The list with the oldest step that a later one replaces taken into that one; the same list when there is none. */
function compacted(steps: readonly TextStep[]): readonly TextStep[] {
  for (const [index, step] of steps.entries()) {
    if (!isFree(step)) continue;
    const next = steps.findIndex((later, at) => at > index && isSameControl(step, later));
    const later = steps[next];
    if (later !== undefined) return steps.map((one, at) => (at === next ? merged(step, later) : one)).filter((_, at) => at !== index);
  }
  return steps;
}

/** The steps with a new one; null when there is no room for it. `isApart`: never part of the one before, as a drag. */
export function withTextStep(steps: readonly TextStep[], step: TextStep, isApart = false): TextStep[] | null {
  const last = steps.at(-1);
  const isOn = !isApart && last !== undefined && isSameControl(last, step) && last.frameId === step.frameId && step.change.kind !== 'words' && Date.parse(step.at) - Date.parse(last.at) <= ONE_STEP_MS;
  if (isOn) return [...steps.slice(0, -1), merged(last, step)];
  const room = steps.length < MAX_TEXT_STEPS ? steps : compacted(steps);
  return room.length < MAX_TEXT_STEPS ? [...room, step] : null;
}
