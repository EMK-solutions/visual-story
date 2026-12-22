import type { AgentMode } from '@/lib/storyboard-doc';
import type { CreateRunState, FinishedAnswer } from './use-create-run';

/** The steps of a run under way, in the words the studio shows. Pure. */

export type AskingState = Extract<CreateRunState, { kind: 'asking' }>;

export interface RunStep {
  words: string;
  seconds: number;
}

/** The times of `finished` and `now` add up to `total`. */
export interface RunView {
  finished: readonly RunStep[];
  now: RunStep;
  total: number;
}

const WRITING: Readonly<Record<AgentMode, string>> = { 'key-frames': 'Writing the storyboard', animated: 'Writing the animated draft', update: 'Writing the changes' };
const WRITTEN: Readonly<Record<AgentMode, string>> = { 'key-frames': 'Storyboard written', animated: 'Animated draft written', update: 'Changes written' };

/** Before the run: the changes are saved first. */
export const SAVING_VIEW: RunView = { finished: [], now: { words: 'Saving your changes…', seconds: 0 }, total: 0 };

const problems = (count: number): string => `${count} ${count === 1 ? 'problem' : 'problems'}`;
/** The answers after the first are the passes. */
const passesOf = (answer: FinishedAnswer): number => answer.most - 1;

/** Whether the model writes an answer now: not after an answer without faults, nor after the last one. */
export function isAnswering({ answers }: AskingState): boolean {
  const last = answers.at(-1);
  return last === undefined || (last.faults > 0 && last.number < last.most);
}

function finishedWords(mode: AgentMode, answer: FinishedAnswer): string {
  if (answer.number === 1) return WRITTEN[mode];
  if (answer.faults === 0) return 'Problems fixed';
  return `Pass ${answer.number - 1} of ${passesOf(answer)} done · ${problems(answer.faults)} left`;
}

function wordsNow(state: AskingState): string {
  const last = state.answers.at(-1);
  if (last === undefined) return WRITING[state.mode];
  return isAnswering(state) ? `Fixing ${problems(last.faults)} · pass ${last.number} of ${passesOf(last)}` : 'Finishing';
}

/** `elapsed`: whole seconds since the start. */
export function runView(state: AskingState, elapsed: number): RunView {
  const ends = state.answers.map((answer) => Math.floor((answer.endedAt - state.startedAt) / 1000));
  const lastEnd = ends.at(-1) ?? 0;
  // The page's tick can be up to a second behind the last answer.
  const total = Math.max(elapsed, lastEnd);
  return {
    finished: state.answers.map((answer, index) => ({ words: finishedWords(state.mode, answer), seconds: (ends[index] ?? 0) - (ends[index - 1] ?? 0) })),
    now: { words: wordsNow(state), seconds: total - lastEnd },
    total,
  };
}
