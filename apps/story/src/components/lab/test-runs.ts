import type { DraftOutlineResponse, GenerateResponse } from './lab-api';
import { reviewFrom, type StoryReview } from './review';

/**
 * The lab's test log: one run per *Draft outline*, holding the brief, the
 * drafted outline (or its error), every script generated from it, the
 * storyboard review and the tester's feedback. Saved as
 * `apps/story/test-runs/<set>/<id>.json` for bulk analysis.
 */

export interface OutlineAttempt {
  at: string;
  ok: boolean;
  /** The drafted outline text, or null when no draft had the right shape. */
  text: string | null;
  issues: string[];
  attempts?: number;
  seconds?: number;
  model?: string;
  guideVersion?: string;
  /** The request failed (model unreachable, bad input). */
  error?: string;
}

export interface ScriptAttempt {
  at: string;
  /** `auto` right after the draft; `manual` from *Generate script*. */
  trigger: 'auto' | 'manual';
  /** The outline text the script was generated from. */
  outline: string;
  /** The tester changed the drafted outline before generating. */
  outlineEdited: boolean;
  ok: boolean;
  /** The model's scripts did not play and the outline's baseline was used. */
  fallback: { issues: string[] } | null;
  issues: string[];
  attempts?: number;
  seconds?: number;
  model?: string;
  guideVersion?: string;
  script: unknown;
  error?: string;
}

export type RunRating = 'good' | 'ok' | 'bad';

export interface TestRun {
  id: string;
  set: string;
  createdAt: string;
  updatedAt: string;
  brief: string;
  outline: OutlineAttempt;
  scripts: ScriptAttempt[];
  /** Storyboard approvals and notes per section, for the run's latest script. */
  review: StoryReview;
  rating?: RunRating;
  feedback: string;
}

const pad = (value: number) => String(value).padStart(2, '0');

/** `20261210-2041`: sortable, kebab-safe. */
export function stamp(date: Date): string {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

export function newSetName(date: Date): string {
  return `set-${stamp(date)}${pad(date.getSeconds())}`;
}

/** Sorts by time; the suffix keeps two runs in one minute apart. */
export function newRunId(date: Date, suffix: string): string {
  return `run-${stamp(date)}${pad(date.getSeconds())}-${suffix}`;
}

export function outlineAttempt(at: Date, result: DraftOutlineResponse | Error): OutlineAttempt {
  if (result instanceof Error) return { at: at.toISOString(), ok: false, text: null, issues: [], error: result.message };
  return {
    at: at.toISOString(),
    ok: result.ok,
    text: result.outline,
    issues: result.issues,
    attempts: result.attempts,
    seconds: result.seconds,
    model: result.model,
    guideVersion: result.guideVersion,
  };
}

export interface ScriptContext {
  trigger: ScriptAttempt['trigger'];
  outline: string;
  drafted: string | null;
}

export function scriptAttempt(at: Date, context: ScriptContext, result: GenerateResponse | Error): ScriptAttempt {
  const base = {
    at: at.toISOString(),
    trigger: context.trigger,
    outline: context.outline,
    outlineEdited: context.drafted !== null && context.outline.trim() !== context.drafted.trim(),
  };
  if (result instanceof Error) return { ...base, ok: false, fallback: null, issues: [], script: null, error: result.message };
  return {
    ...base,
    ok: result.ok,
    fallback: result.fallback ?? null,
    issues: result.issues,
    attempts: result.attempts,
    seconds: result.seconds,
    model: result.model,
    guideVersion: result.guideVersion,
    script: result.script,
  };
}

/** One word for a run's state in the list. */
export function runStatus(run: TestRun): string {
  if (!run.outline.ok) return 'outline failed';
  const last = run.scripts.at(-1);
  if (!last) return 'no script';
  if (last.fallback) return 'baseline';
  return last.ok ? 'script ok' : 'script failed';
}

export async function fetchRuns(set: string): Promise<TestRun[]> {
  const response = await fetch(`/api/test-runs?set=${encodeURIComponent(set)}`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Could not load the test runs (${response.status})`);
  const data = (await response.json()) as { runs: TestRun[] };
  // Runs saved before per-frame review hold only section verdicts.
  return data.runs.map((run) => ({ ...run, review: reviewFrom(run.review) }));
}

export async function saveRun(run: TestRun): Promise<void> {
  const response = await fetch('/api/test-runs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ set: run.set, run }),
  });
  if (!response.ok) throw new Error(`Could not save the test run (${response.status})`);
}
