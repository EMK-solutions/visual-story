import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { appPerson } from '@/lib/auth/client-token';
import type { RunAnswer, RunLine } from '@/lib/run-lines';
import { AGENT_MODES, type AgentMode } from '@/lib/storyboard-doc';
import { storiesInDatabase } from '../story-store';
import { beginModelRun, outcomeOfLine, runOutcomeSchema, type AgentRequest, type RunOutcome } from './agent-call';
import { hostedRunStore } from './hosted-runs';

/**
 * Runs of our server's model that go on after the answer of the tool that started them: a harness stops a tool long
 * before a run ends, so it asks again (ADR-027). One run at a time per storyboard; a run of the studio page is not known here.
 */

export const RUN_TIMES = {
  /** How often a run gives a sign of life. */
  beatMs: 5_000,
  /** A run without an end that is silent for longer has died. */
  silentMs: 30_000,
  /** How long one question waits for the end, and how often it looks. */
  waitMs: 40_000,
  lookMs: 1_000,
  /** The wait ends this long before the token of the app does: time for one more read and the answer. */
  beforeTokenEndMs: 5_000,
  /** How long one write may take. Shorter than a beat, and short enough for all tries of the last state within the silence. */
  writeMs: 3_000,
  /** The pauses before the last state is written again when that failed: no later write makes up for it. */
  lastWriteMs: [1_000, 2_000, 4_000],
} as const;

const DIED = 'The run stopped before its end. Look at the versions in get_storyboard. Ask the person before you start again.';
const NOT_MADE = 'The storyboard could not be made.';

export const RUN_ID = /^run-[0-9a-f]{12}$/;
const newRunId = (): string => `run-${randomBytes(6).toString('hex')}`;

export interface GenerationRun {
  /** `run-` and 12 hex digits. */
  id: string;
  storyboardId: string;
  editionId: string;
  mode: AgentMode;
  /** Milliseconds. */
  startedAt: number;
  /** The last sign of life; of a run that has ended, its end. Higher with each state of a run, so it also tells the newer of two. */
  seenAt: number;
  /** Each checked answer. */
  answers: RunAnswer[];
  /** Null while it works. */
  outcome: RunOutcome | null;
}

/** A run as it is stored. */
export const generationRunSchema: z.ZodType<GenerationRun> = z.object({
  id: z.string().regex(RUN_ID),
  storyboardId: z.string(),
  editionId: z.string(),
  mode: z.enum(AGENT_MODES),
  startedAt: z.number(),
  seenAt: z.number(),
  answers: z.array(z.object({ number: z.number().int(), most: z.number().int(), faults: z.number().int() })),
  outcome: runOutcomeSchema.nullable(),
});

/** Where runs are kept: the last one of each storyboard. */
export interface RunStore {
  /** Takes the place of the storyboard's run. False while another one is alive there. */
  claim(run: GenerationRun): Promise<boolean>;
  /** Writes the run; nothing happens when another one has its place, or when a newer state of the run is there: a write can arrive late. */
  write(run: GenerationRun): Promise<void>;
  /** Frees the place of a run that was refused before it began. */
  drop(run: GenerationRun): Promise<void>;
  read(storyboardId: string): Promise<GenerationRun | null>;
}

const isDead = ({ outcome, seenAt }: GenerationRun): boolean => outcome === null && Date.now() - seenAt > RUN_TIMES.silentMs;
const isAlive = (run: GenerationRun): boolean => run.outcome === null && !isDead(run);

const RUNS = Symbol.for('visualstory.generation-runs');

/** By storyboard id. On `globalThis`, because every route can have its own copy of this module. */
function runs(): Map<string, GenerationRun> {
  const holder = globalThis as { [RUNS]?: Map<string, GenerationRun> };
  return (holder[RUNS] ??= new Map());
}

const hasItsPlace = ({ id, storyboardId }: GenerationRun): boolean => runs().get(storyboardId)?.id === id;

const MEMORY_STORE: RunStore = {
  claim: async (run) => {
    const before = runs().get(run.storyboardId);
    if (before !== undefined && isAlive(before)) return false;
    runs().set(run.storyboardId, run);
    return true;
  },
  write: async (run) => {
    const there = runs().get(run.storyboardId);
    if (there?.id === run.id && there.seenAt <= run.seenAt) runs().set(run.storyboardId, run);
  },
  drop: async (run) => {
    if (hasItsPlace(run)) runs().delete(run.storyboardId);
  },
  read: async (storyboardId) => runs().get(storyboardId) ?? null,
};

/** The store of one call of a tool, or of one run: the memory of this server, or the database where the stories are there. */
export const runStore = (): RunStore => (storiesInDatabase() ? hostedRunStore() : MEMORY_STORE);

/** The outcome of a run, read to its last line. */
async function readOutcome(lines: AsyncIterable<RunLine>, onAnswer: (answer: RunAnswer) => void): Promise<RunOutcome> {
  for await (const line of lines) {
    if (line.type === 'answer') onAnswer({ number: line.number, most: line.most, faults: line.faults });
    if (line.type === 'result' || line.type === 'error') return outcomeOfLine(line);
  }
  throw new Error('The lines of the run ended without a result.');
}

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Writes a state and gives up after a while. The write may still arrive: the store then keeps the newer state. */
async function writeInTime(store: RunStore, run: GenerationRun): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('the store did not answer in time')), RUN_TIMES.writeMs);
  });
  try {
    await Promise.race([store.write(run), late]);
  } finally {
    clearTimeout(timer);
  }
}

async function writeLast(store: RunStore, run: GenerationRun): Promise<void> {
  for (const ms of RUN_TIMES.lastWriteMs) {
    try {
      return await writeInTime(store, run);
    } catch {
      await pause(ms);
    }
  }
  await writeInTime(store, run);
}

/** Writes how far a run is, from now on also every few seconds, until it is ended or stopped. */
interface RunReport {
  answer(answer: RunAnswer): void;
  /** Writes the last state. Never rejects. */
  end(outcome: RunOutcome): Promise<void>;
  /** Only ends the signs of life. */
  stop(): void;
}

function reportRun(store: RunStore, first: GenerationRun): RunReport {
  let run = first;
  let written = Promise.resolve();
  const writeState = (next: GenerationRun): Promise<void> => writeInTime(store, next);
  // One after the other. A write that fails or takes too long is made up for by the next one. A state that a newer one has
  // overtaken while it waited is left out: each state holds all answers, and the last one must be written within the silence.
  const report = (change: Partial<Pick<GenerationRun, 'answers' | 'outcome'>>, write: (next: GenerationRun) => Promise<void>): void => {
    const next: GenerationRun = { ...run, ...change, seenAt: Math.max(Date.now(), run.seenAt + 1) };
    run = next;
    written = written.then(() => (next === run ? write(next) : undefined)).catch((error: unknown) => console.error('mcp: the state of a run was not written', error));
  };
  const beat = setInterval(() => report({}, writeState), RUN_TIMES.beatMs);
  const stop = (): void => clearInterval(beat);
  return {
    answer: (answer) => report({ answers: [...run.answers, answer] }, writeState),
    end: async (outcome) => {
      stop();
      report({ outcome }, (last) => writeLast(store, last));
      await written;
    },
    stop,
  };
}

/** Follows a run to its end. Never rejects. */
async function follow(report: RunReport, lines: AsyncIterable<RunLine>): Promise<void> {
  const outcome = await readOutcome(lines, report.answer).catch((error: unknown): RunOutcome => {
    console.error('mcp: a run failed', error);
    return { kind: 'failed', error: NOT_MADE, costUsd: null };
  });
  await report.end(outcome);
}

/** `ended`: the server must live until then; it never rejects. `taken`: another run works on this storyboard. */
export type StartedRun = { kind: 'started'; run: GenerationRun; ended: Promise<void> } | { kind: 'taken'; run: GenerationRun | null };

/** Starts a run and does not wait for its end. Throws what `begin` throws when the run is refused before the first question. */
export async function startRun(request: AgentRequest, begin: typeof beginModelRun = beginModelRun): Promise<StartedRun> {
  const { storyboardId, editionId, mode } = request;
  const store = runStore();
  const now = Date.now();
  const run: GenerationRun = { id: newRunId(), storyboardId, editionId, mode, startedAt: now, seenAt: now, answers: [], outcome: null };
  if (!(await store.claim(run))) return { kind: 'taken', run: await store.read(storyboardId) };
  // Before the first question: until the run begins the storyboard is read, and a silent run would lose its place.
  const report = reportRun(store, run);
  try {
    const lines = await begin(request);
    return { kind: 'started', run, ended: follow(report, lines) };
  } catch (error) {
    report.stop();
    // A place that is not given back is free after the silence. The refusal is what the harness must read.
    await store.drop(run).catch((fault: unknown) => console.error('mcp: a refused run kept its place', fault));
    throw error;
  }
}

/** Until when one question waits. Every look needs the token of the app; without an app only the usual wait counts. */
function waitEnd(): number {
  const usual = Date.now() + RUN_TIMES.waitMs;
  const app = appPerson();
  return app === null ? usual : Math.min(usual, app.endsAt - RUN_TIMES.beforeTokenEndMs);
}

/**
 * The run as soon as it has ended, or as it is after the wait. Null: no such run.
 * It asks the store and does not listen to the run: on a hosted site another server may do the work.
 */
export async function waitForRun(storyboardId: string, runId: string): Promise<GenerationRun | null> {
  const store = runStore();
  const until = waitEnd();
  for (;;) {
    const run = await store.read(storyboardId);
    if (run === null || run.id !== runId) return null;
    if (isDead(run)) return { ...run, outcome: { kind: 'failed', error: DIED, costUsd: null } };
    if (run.outcome !== null || Date.now() >= until) return run;
    await pause(Math.min(RUN_TIMES.lookMs, until - Date.now()));
  }
}
