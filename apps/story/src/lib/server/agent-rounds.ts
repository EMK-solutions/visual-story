import { isSpaceAdvice, type ChatFn, type ChatMessage } from '@visual-flow/story-core';
import { retryNote } from './agent-fields';

/**
 * The rounds of an agent route (SB P3.5): up to three answers in one chat, a retry note after each faulty one, as
 * `/api/v3-agent` does. Shared by `/api/storyboard-agent`; `v3-agent` keeps its own loop for now.
 */

export const MAX_ROUNDS = 3;

/** The user turn after an answer with faults. `standing`: the answer so far that a correction changes; null when the whole answer is asked for again. */
export type RetryNote = (faults: readonly string[], standing: string | null) => string;

export interface RoundOptions {
  /** Omitted: `retryNote`. */
  retry?: RetryNote;
}

export interface RoundReport {
  seconds: number;
  answerChars: number;
  faults: string[];
  /** Matters of taste (`isSpaceAdvice`): sent along with faults, never a reason to ask again. Omitted: none. */
  advice?: string[];
}

/** Told of each checked answer, `round` from 1. Must not throw. */
export type OnRound = (report: RoundReport, round: number) => void;

export interface ChatRoundOptions extends RoundOptions {
  onRound?: OnRound;
  /** The most answers. Omitted: `MAX_ROUNDS`. */
  most?: number;
}

/** One answer checked: what it built (null when nothing) and its faults. */
export interface Checked<T> {
  value: T | null;
  faults: string[];
  /** The whole answer so far, as text, when the next answer may send its changes only (`storyboard-corrections.ts`). */
  standing?: string;
}

/** Checks an answer; `before`: the `standing` of the check before it, null when there is none. */
export type AnswerCheck<T> = (answer: string, before: string | null) => Checked<T>;

/** The last round whose answer built a value: the value, the round (from 1) and its answer. */
export interface Built<T> {
  value: T;
  round: number;
  answer: string;
}

export interface Rounds<T> {
  attempts: RoundReport[];
  built: Built<T> | null;
  /** The last answer. */
  answer: string;
  /** The last answer has no faults. */
  ok: boolean;
  /** The answer so far, when the next one may be a correction of it. */
  standing: string | null;
}

/** The fault of an answer whose check broke: the reason is for the log, not for the model or the page. */
export const UNCHECKED_ANSWER =
  'The answer could not be checked: a part of it has a form that cannot be laid out. Compare every element, key frame and scene with the forms in the guide, and write each with all the fields it needs.';

/** `check(answer)`; a check that throws makes one faulty answer, so that the run goes on and what it cost is reported. */
function checkedAnswer<T>(check: AnswerCheck<T>, answer: string, before: string | null): Checked<T> {
  try {
    return check(answer, before);
  } catch (error) {
    console.error('The check of a model answer broke.', error);
    return { value: null, faults: [UNCHECKED_ANSWER], ...(before === null ? {} : { standing: before }) };
  }
}

const secondsSince = (started: number): number => Math.round((Date.now() - started) / 100) / 10;

/** What is reported of one answer: its faults, the matters of taste apart. */
function reportOf<T>(answer: string, { faults }: Checked<T>, seconds: number): RoundReport {
  const advice = faults.filter(isSpaceAdvice);
  return { seconds, answerChars: answer.length, faults: faults.filter((fault) => !isSpaceAdvice(fault)), ...(advice.length > 0 ? { advice } : {}) };
}

/** Adds one checked answer to the rounds so far; never changes them. */
function withRound<T>(rounds: Rounds<T>, answer: string, checked: Checked<T>, seconds: number): Rounds<T> {
  const attempts = [...rounds.attempts, reportOf(answer, checked, seconds)];
  const built = checked.value === null ? rounds.built : { value: checked.value, round: attempts.length, answer };
  return { attempts, built, answer, ok: attempts.at(-1)?.faults.length === 0, standing: checked.standing ?? null };
}

const NO_ROUNDS = { attempts: [], built: null, answer: '', ok: false, standing: null } as const;

/** Up to three answers (`options.most`) in one chat that starts with `messages`; after a faulty one, the answer and the retry note (`options.retry`) are added and the model asked again. `options.onRound` is told of each checked answer, the last one too. `built`: the last round whose answer built a value. A check that throws counts as a fault (`UNCHECKED_ANSWER`); a chat that throws ends the rounds. */
export async function chatRoundsFrom<T>(
  chat: ChatFn,
  messages: readonly ChatMessage[],
  check: AnswerCheck<T>,
  options: ChatRoundOptions = {},
): Promise<Rounds<T>> {
  const { retry = retryNote, onRound, most = MAX_ROUNDS } = options;
  let turns: ChatMessage[] = [...messages];
  let rounds: Rounds<T> = { ...NO_ROUNDS, attempts: [] };
  for (let round = 1; round <= most; round += 1) {
    const started = Date.now();
    const answer = await chat([...turns]);
    const checked = checkedAnswer(check, answer, rounds.standing);
    const seconds = secondsSince(started);
    rounds = withRound(rounds, answer, checked, seconds);
    const report = rounds.attempts.at(-1);
    if (report !== undefined) onRound?.(report, round);
    if (rounds.ok) break;
    turns = [...turns, { role: 'assistant', content: answer }, { role: 'user', content: retry(checked.faults, rounds.standing) }];
  }
  return rounds;
}

/** `chatRoundsFrom` a chat of `[system, user]`. */
export function chatRounds<T>(chat: ChatFn, system: string, user: string, check: AnswerCheck<T>): Promise<Rounds<T>> {
  return chatRoundsFrom(
    chat,
    [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    check,
  );
}

/** Mode answers: each answer checked in order; `done` when the last has no faults or three were given; `next` = the retry note (`options.retry`) when not done. */
export function answerRounds<T>(
  answers: readonly string[],
  check: AnswerCheck<T>,
  options: RoundOptions = {},
): Rounds<T> & { done: boolean; next?: string } {
  const { retry = retryNote } = options;
  const rounds = answers.reduce<Rounds<T>>((so, answer) => withRound(so, answer, checkedAnswer(check, answer, so.standing), 0), { ...NO_ROUNDS, attempts: [] });
  const done = rounds.ok || rounds.attempts.length >= MAX_ROUNDS;
  return done ? { ...rounds, done } : { ...rounds, done, next: retry([...(rounds.attempts.at(-1)?.faults ?? []), ...(rounds.attempts.at(-1)?.advice ?? [])], rounds.standing) };
}
