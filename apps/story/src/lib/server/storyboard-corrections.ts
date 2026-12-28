import { mendAnswer, mergeUpdateAnswer, parseAnswer } from '@visual-flow/story-core';
import type { StoryboardMode } from '@/lib/storyboard-doc';
import type { Checked } from './agent-rounds';
import { currentIconName } from './icons';

/**
 * The corrections of a create (ADR-026): after a faulty first answer the model sends only what it changes, which is
 * merged into the answer so far, as an update is merged into its version (ADR-013). An answer that is whole all the
 * same is taken as it is. Also reads every answer of the studio with its small mistakes of form put right.
 */

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const recordsOf = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isRecord) : []);

/** `parseAnswer`, with the small mistakes of form put right (`mendAnswer`); null when it is no JSON. */
export const readAnswer = (text: string): unknown => mendAnswer(parseAnswer(text), { iconName: currentIconName });

export const NO_JSON = 'The answer is not valid JSON.';

/** Whether a correction could be a whole story: its own scenes show its own pictures only. */
function looksWhole(answer: Json): boolean {
  const pictures = new Set(recordsOf(answer.snapshots).map(({ id }) => id));
  const beats = recordsOf(answer.scenes).flatMap(({ beats: own }) => recordsOf(own));
  return beats.length > 0 && recordsOf(answer.elements).length > 0 && beats.every(({ snapshotId }) => pictures.has(snapshotId));
}

interface Read<T> {
  answer: Json;
  checked: Checked<T>;
}

/** Whether `one` is the better reading of the same answer: it builds where the other does not, or has fewer faults. */
const isBetter = <T>(one: Checked<T>, other: Checked<T>): boolean =>
  one.value !== null && (other.value === null || one.faults.length < other.faults.length);

/**
 * One answer of a create checked. `before`: the answer so far, as text; null for the first one. `check` judges a whole
 * story. The result names the story so far (`standing`), which the next correction changes; an answer that cannot be
 * read leaves it as it was.
 */
export function checkCorrected<T>(mode: StoryboardMode, text: string, before: string | null, check: (answer: Json) => Checked<T>): Checked<T> {
  const standing = before === null ? {} : { standing: before };
  const parsed = readAnswer(text);
  if (parsed === null) return { value: null, faults: [NO_JSON], ...standing };
  if (!isRecord(parsed)) return { value: null, faults: ['The answer is not one JSON object.'], ...standing };
  const own = (): Read<T> => ({ answer: parsed, checked: check(parsed) });
  const { answer, checked } = before === null ? own() : corrected(mode, parsed, before, check, own);
  return { ...checked, standing: JSON.stringify(answer) };
}

function corrected<T>(mode: StoryboardMode, changes: Json, before: string, check: (answer: Json) => Checked<T>, own: () => Read<T>): Read<T> {
  const merged = mergeUpdateAnswer(parseAnswer(before), changes, { isDraft: mode === 'animated' });
  if (merged.answer === null) return own();
  const whole = check(merged.answer);
  const read: Read<T> = { answer: merged.answer, checked: { ...whole, faults: [...merged.faults, ...whole.faults] } };
  if (read.checked.faults.length === 0 || !looksWhole(changes)) return read;
  const alone = own();
  return isBetter(alone.checked, read.checked) ? alone : read;
}

const CHANGED_LISTS: Readonly<Record<StoryboardMode, string>> = {
  'key-frames': '"elements", "snapshots" (each with its "hint"), "keyVisuals" and "scenes"',
  animated: '"elements", "snapshots", "transitions" and "scenes"',
};
const REMOVABLE: Readonly<Record<StoryboardMode, string>> = { 'key-frames': 'keyVisuals', animated: 'transitions' };

/** The user turn after a faulty answer of a create: only the changes are asked for. */
export const correctionNote = (mode: StoryboardMode, faults: readonly string[]): string =>
  [
    '## Faults of your story so far',
    '',
    ...faults,
    '',
    'Your story is kept as it is. Fix the faults and send **only what you change**, as one JSON object, nothing else:',
    '',
    `- ${CHANGED_LISTS[mode]}: only the new and changed entries, each complete with its "id"; an entry you send takes the place of the one with its id. "templates", "icons" and "palette": only the names you change.`,
    `- "remove": { "elements": [], "snapshots": [], "${REMOVABLE[mode]}": [] }: the ids of what goes. Leave out every list you have nothing for.`,
    '- What you do not send stays exactly as it is. A fault can come from an entry it does not name: then change that one.',
  ].join('\n');
