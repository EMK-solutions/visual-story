import type { AgentMode, StoryboardNote } from '@/lib/storyboard-doc';
import { aboutSeconds, type ModeEstimate } from '@/lib/storyboard-estimate';
import type { RunOutcome } from './agent-call';
import { creditsOf } from './credits';
import type { GenerationRun } from './generation-runs';
import { harnessWords } from './run-words';
import { cutText, listField, VERSION_LIMITS } from './version-page';

/** Estimates and runs as tools answer with them. Pure. */

type Fields = Readonly<Record<string, unknown>>;

export const OWN_MODEL = 'With your own model (get_own_model_request) it costs no credits.';
const ALL_CARRIED_OUT = 'All notes were carried out.';
const CHECK_NOTES = 'The parts that the notes of notesToCheck are about came back unchanged: look at these notes with the person.';

const MS_PER_SECOND = 1000;
const secondsBetween = (from: number, to: number): number => Math.round((to - from) / MS_PER_SECOND);

/** One answer of the model, and the most answers a run asks for. */
export function estimateLine({ model, seconds, costUsd, basisNote }: ModeEstimate): Fields {
  return {
    model: model.label,
    ...(seconds === null ? {} : { time: { oneAnswer: aboutSeconds(seconds.one), most: aboutSeconds(seconds.most) } }),
    ...(costUsd === null ? {} : { credits: { oneAnswer: creditsOf(costUsd.one), most: creditsOf(costUsd.most) } }),
    from: basisNote ?? 'Not measured yet: the first run shows it.',
  };
}

/** The most characters of a note in an answer: enough to know which one it is. */
const NOTE_CHARS = 120;

/** What a run came to, whoever wrote the answers; without its cost. `notes`: those of the storyboard, for the words of the ones not carried out or to check. */
export function outcomeAnswer(outcome: RunOutcome, notes: readonly StoryboardNote[] = [], mode?: AgentMode): Fields {
  if (outcome.kind === 'failed') return { state: 'failed', error: harnessWords(outcome.error) };
  const { answers, faultsLeft, faults, notApplied } = outcome;
  const withNote = <T extends { noteId: string }>(entry: T): T & { note?: string } => {
    const note = notes.find(({ id }) => id === entry.noteId);
    return note === undefined ? entry : { ...entry, note: cutText(note.text, NOTE_CHARS) };
  };
  const toCheck = outcome.kind === 'kept' ? (outcome.toCheck ?? []) : [];
  const isAllDone = mode === 'update' && outcome.kind === 'kept' && notApplied.length === 0 && toCheck.length === 0;
  return {
    ...(outcome.kind === 'kept' ? { state: 'done', versionId: outcome.versionId } : { state: 'nothing kept' }),
    answers,
    faultsLeft,
    ...listField('faults', faults),
    ...(outcome.kind === 'kept' ? listField('warnings', outcome.warnings) : {}),
    ...listField('notApplied', notApplied.map(withNote)),
    ...listField('notesToCheck', toCheck.map((noteId) => withNote({ noteId })), VERSION_LIMITS.notApplied),
    ...(toCheck.length > 0 ? { check: CHECK_NOTES } : {}),
    ...(isAllDone ? { carriedOut: ALL_CARRIED_OUT } : {}),
  };
}

/** How far a run of our server's model is, or what it came to. `now` in milliseconds, `notes` as in `outcomeAnswer`. */
export function runAnswer({ mode, startedAt, seenAt, answers, outcome }: GenerationRun, now: number, notes: readonly StoryboardNote[] = []): Fields {
  if (outcome === null) {
    return { state: 'working', seconds: secondsBetween(startedAt, now), answers, next: 'Call get_generation again with the same runId.' };
  }
  const credits = creditsOf(outcome.costUsd);
  return {
    ...outcomeAnswer(outcome, notes, mode),
    ...(outcome.kind === 'failed' ? { ownModel: OWN_MODEL } : {}),
    ...(credits === null ? {} : { credits }),
    // Of a run that has ended, `seenAt` is its end.
    seconds: outcome.kind === 'failed' ? secondsBetween(startedAt, seenAt) : Math.round(outcome.seconds),
  };
}
