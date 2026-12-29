import { NextRequest } from 'next/server';
import { z } from 'zod';
import type { ChatMessage } from '@visual-flow/story-core';
import { POST } from '@/app/api/storyboard-agent/route';
import { runLines } from '@/components/create/read-run';
import type { RunLine } from '@/lib/run-lines';
import type { AgentMode } from '@/lib/storyboard-doc';
import { foldFaults } from './fold-faults';
import { harnessWords } from './run-words';
import { ToolError } from './tool';

/**
 * The runs of `/api/storyboard-agent`, called in process: what a run is, is decided there and not copied (ADR-027).
 * The call keeps the async context of the request, and with it the log-in.
 */

/** A run on a stored storyboard, as the route takes it. */
export interface AgentRequest {
  mode: AgentMode;
  storyboardId: string;
  /** Always named: the variant was found before. */
  editionId: string;
  /** With `sceneIds`: null for a first run. Without them: only for an update. */
  basedOn?: string | null;
  sceneIds?: readonly string[];
}

/** The most faults and warnings an outcome holds. */
const OUTCOME_LIMITS = { faults: 10, warnings: 20 } as const;

const notAppliedSchema = z.array(z.object({ noteId: z.string(), partly: z.boolean(), reason: z.string() }));
const checkedFields = {
  /** How many answers were checked. */
  answers: z.number().int(),
  faultsLeft: z.number().int(),
  /** The first of them, in words. */
  faults: z.array(z.string()).max(OUTCOME_LIMITS.faults),
  notApplied: notAppliedSchema,
  /** Null when not known. */
  costUsd: z.number().nullable(),
  seconds: z.number(),
};
export const runOutcomeSchema = z.discriminatedUnion('kind', [
  /**
   * `basedOn`: the version it was built on (its other scenes are kept, or its notes carried out); left out when there is none.
   * `toCheck`: the notes of an update whose part came back the same; left out when there is none.
   */
  z.object({ kind: z.literal('kept'), versionId: z.string(), basedOn: z.string().optional(), ...checkedFields, warnings: z.array(z.string()).max(OUTCOME_LIMITS.warnings), toCheck: z.array(z.string()).optional() }),
  z.object({ kind: z.literal('not-kept'), ...checkedFields }),
  z.object({ kind: z.literal('failed'), error: z.string(), costUsd: z.number().nullable() }),
]);
/** What a run came to. Small and plain, so it can be stored. */
export type RunOutcome = z.output<typeof runOutcomeSchema>;

/** One round of answers of another model, checked. */
export type OwnRound = { isDone: false; number: number; faults: number; next: string } | { isDone: true; outcome: RunOutcome };

const errorSchema = z.object({ error: z.string() });
const messagesSchema = z.object({ messages: z.array(z.object({ role: z.enum(['system', 'user', 'assistant']), content: z.string() })) });
/** Only the fields used here: the project and the prompt are dropped. */
const resultSchema = z.object({
  done: z.boolean(),
  attempts: z.array(z.object({ faults: z.array(z.string()) })).min(1),
  projectAttempt: z.number().int().min(1).nullable(),
  next: z.string().optional(),
  costUsd: z.number().nullable(),
  seconds: z.number(),
  notApplied: notAppliedSchema.default([]),
  saved: z
    .object({
      version: z.object({
        id: z.string(),
        basedOn: z.string().optional(),
        input: z.object({ run: z.object({ warnings: z.array(z.string()).optional() }).optional() }),
        update: z.object({ toCheck: z.array(z.string()).optional() }).optional(),
      }),
    })
    .nullable(),
});
type RunResult = z.output<typeof resultSchema>;

/** The value in this form, or a plain error: the reason is for the log and not for the harness. */
function readAs<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const read = schema.safeParse(value);
  if (!read.success) throw new Error('A response of the storyboard agent could not be read.', { cause: read.error });
  return read.data;
}

/** Asks the route. Throws a `ToolError` with its sentence when it refuses. */
async function callAgent(request: AgentRequest, run: Record<string, unknown>): Promise<Response> {
  const body = JSON.stringify({ ...request, ...run });
  const response = await POST(new NextRequest('http://localhost/api/storyboard-agent', { method: 'POST', body }));
  if (response.ok) return response;
  throw new ToolError(harnessWords(readAs(errorSchema, await response.json()).error));
}

/** The faults of the answer that was built when it was kept, else of the last one. */
function faultsOf({ attempts, projectAttempt, saved }: RunResult): string[] {
  const shown = saved !== null && projectAttempt !== null ? attempts[projectAttempt - 1] : attempts.at(-1);
  return shown?.faults ?? [];
}

function outcomeOf(result: RunResult): RunOutcome {
  const { attempts, notApplied, costUsd, seconds, saved } = result;
  const faults = faultsOf(result);
  const checked = { answers: attempts.length, faultsLeft: faults.length, faults: foldFaults(faults).slice(0, OUTCOME_LIMITS.faults), notApplied, costUsd, seconds };
  if (saved === null) return { kind: 'not-kept', ...checked };
  const { id, basedOn, input, update } = saved.version;
  const warnings = (input.run?.warnings ?? []).slice(0, OUTCOME_LIMITS.warnings);
  const toCheck = update?.toCheck === undefined ? {} : { toCheck: update.toCheck };
  return { kind: 'kept', versionId: id, ...(basedOn === undefined ? {} : { basedOn }), ...checked, warnings, ...toCheck };
}

/** The turns of a run, as our own model gets them. Calls no model. */
export async function agentPrompt(request: AgentRequest): Promise<readonly ChatMessage[]> {
  const response = await callAgent(request, { run: 'prompt' });
  return readAs(messagesSchema, await response.json()).messages;
}

/** Checks all answers of another model so far; a version is kept when the round is done. `source`: the model that wrote them. */
export async function checkOwnAnswers(request: AgentRequest, answers: readonly string[], source: string): Promise<OwnRound> {
  const response = await callAgent(request, { run: 'answers', answers, source });
  const result = readAs(resultSchema, await response.json());
  if (result.done) return { isDone: true, outcome: outcomeOf(result) };
  const faults = faultsOf(result);
  // The retry note holds the faults one per line: the harness reads them folded.
  const next = readAs(z.string(), result.next).replace(faults.join('\n'), () => foldFaults(faults).join('\n'));
  return { isDone: false, number: result.attempts.length, faults: faults.length, next };
}

/** Starts a run of our server's model. Throws a `ToolError` when it is refused before the first question. */
export async function beginModelRun(request: AgentRequest): Promise<AsyncGenerator<RunLine, void, undefined>> {
  const { body } = await callAgent(request, { run: 'model', stream: true });
  if (body === null) throw new Error('A run of the storyboard agent has no lines.');
  return runLines(body);
}

/** The outcome of the last line of a run: its result or its error. An error line without a cost paid for no answer. */
export function outcomeOfLine(line: Extract<RunLine, { type: 'result' | 'error' }>): RunOutcome {
  if (line.type === 'result') return outcomeOf(readAs(resultSchema, line.result));
  return { kind: 'failed', error: line.error, costUsd: line.costUsd === undefined ? 0 : line.costUsd };
}
