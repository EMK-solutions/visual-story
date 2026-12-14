import { describeMotionIssue, stateAt, stopTime, type KeySnapshotGroup, type KeySnapshotRef, type MotionIssue, type MovedSnapshot, type NotApplied, type OutlineBeat, type Project, type RemovedSnapshot, type RevisionNote } from '@visual-flow/story-core';
import type { DraftKind, DraftOutlineResponse, GenerateResponse, ModelChoice, ModelReport, ModelUsage, ProviderId, ReviseSpecRequest, RevisedSpecResponse } from './lab-api';
import { reviewFrom, stepLetter, type StoryReview } from './review';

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
  /** The issues of each failed attempt, in order. Absent in older runs. */
  attemptIssues?: string[][];
  attempts?: number;
  seconds?: number;
  provider?: ProviderId;
  model?: string;
  usage?: ModelUsage;
  costUsd?: number | null;
  guideVersion?: string;
  /** The request failed (model unreachable, bad input). */
  error?: string;
}

export interface ScriptAttempt {
  at: string;
  /** `auto` right after the draft; `manual` from *Generate script*; `compile` from a storyboard spec, in code; `revision` from *Revise with notes* (KS5). */
  trigger: 'auto' | 'manual' | 'compile' | 'revision';
  /** The outline or spec text the script was made from. */
  outline: string;
  /** The tester changed the drafted outline before generating. */
  outlineEdited: boolean;
  ok: boolean;
  /** The model's scripts did not play and the outline's baseline was used. */
  fallback: { issues: string[] } | null;
  issues: string[];
  /** The issues of each failed attempt, in order. Absent in older runs and for scripts written by the story agent. */
  attemptIssues?: string[][];
  attempts?: number;
  seconds?: number;
  provider?: ProviderId;
  model?: string;
  usage?: ModelUsage;
  costUsd?: number | null;
  guideVersion?: string;
  script: unknown;
  error?: string;
  /** For a revision: the spec it revised, the notes and approvals it was sent, the notes the model could not carry out, and the key snapshots that are gone. */
  revision?: { from: string; notes: RevisionNote[]; approved: KeySnapshotRef[]; notApplied?: NotApplied[]; removed?: RemovedSnapshot[]; moved?: MovedSnapshot[]; unchanged?: boolean };
}

export type RunRating = 'good' | 'ok' | 'bad';

export interface TestRun {
  id: string;
  set: string;
  createdAt: string;
  updatedAt: string;
  brief: string;
  /** The model picked for the run; every agent call of the run uses it. Absent in runs saved before the picker. */
  model?: ModelChoice;
  /** The run whose brief this one replays on another model. */
  rerunOf?: string;
  /** What the run drafted. Absent: an outline (runs before KS3). */
  kind?: DraftKind;
  /** The run drafted from a script the author wrote, which is then in `brief`: its name, if it was saved, and the seconds per segment that the model was told (null: estimated). Absent: a brief. */
  narration?: { name: string | null; seconds: number[] | null };
  /** Not a draft: the saved version of a story, kept before a revision replaced it. */
  archived?: true;
  /** The drafted outline, or the drafted spec for a `spec` run. */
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

/** The model fields of a response, as logged on an attempt. */
function modelFields(report: ModelReport) {
  return { seconds: report.seconds, provider: report.provider, model: report.model, usage: report.usage, costUsd: report.costUsd };
}

export function outlineAttempt(at: Date, result: DraftOutlineResponse | Error): OutlineAttempt {
  if (result instanceof Error) return { at: at.toISOString(), ok: false, text: null, issues: [], error: result.message };
  return {
    at: at.toISOString(),
    ok: result.ok,
    text: result.outline,
    issues: result.issues,
    ...(result.attemptIssues ? { attemptIssues: result.attemptIssues } : {}),
    attempts: result.attempts,
    ...modelFields(result),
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
    ...modelFields(result),
    guideVersion: result.guideVersion,
    script: result.script,
  };
}

/** A storyboard spec compiled into a script, in code. */
export function specAttempt(at: Date, spec: string, drafted: string | null, script: unknown): ScriptAttempt {
  return {
    at: at.toISOString(),
    trigger: 'compile',
    outline: spec,
    outlineEdited: drafted !== null && spec.trim() !== drafted.trim(),
    ok: true,
    fallback: null,
    issues: [],
    script,
  };
}

/** A spec revised from review notes by a model; its script compiles in code (null when the revision did not compile). */
export function revisionAttempt(
  at: Date,
  request: ReviseSpecRequest,
  result: RevisedSpecResponse | Error,
  script: unknown,
): ScriptAttempt {
  const base = {
    at: at.toISOString(),
    trigger: 'revision' as const,
    outlineEdited: false,
    fallback: null,
    revision: { from: request.spec, notes: request.notes, approved: request.approved },
  };
  if (result instanceof Error) return { ...base, outline: request.spec, ok: false, issues: [], script: null, error: result.message };
  return {
    ...base,
    outline: result.outline ?? request.spec,
    ok: result.ok && script != null,
    issues: result.issues,
    ...(result.attemptIssues ? { attemptIssues: result.attemptIssues } : {}),
    attempts: result.attempts,
    ...modelFields(result),
    guideVersion: result.guideVersion,
    script,
    revision: { ...base.revision, notApplied: result.notApplied, removed: result.removed, moved: result.moved, unchanged: result.unchanged },
  };
}

/** What the run drafted. */
export function runKind(run: TestRun): DraftKind {
  return run.kind ?? 'outline';
}

/** "claude-opus-5-5", or "" for runs saved before the picker. */
export function runModel(run: TestRun): string {
  return run.model?.model ?? run.outline.model ?? '';
}

/** Total estimated cost of a run's agent calls, or null when no call had a price. */
export function runCost(run: TestRun): number | null {
  const costs = [run.outline.costUsd, ...run.scripts.map((attempt) => attempt.costUsd)].filter(
    (cost): cost is number => typeof cost === 'number',
  );
  return costs.length === 0 ? null : Math.round(costs.reduce((sum, cost) => sum + cost, 0) * 10_000) / 10_000;
}

/** The latest attempt that has pictures. Its `outline` is the text they were made from. */
export function latestPictures({ scripts }: Pick<TestRun, 'scripts'>): ScriptAttempt | null {
  return [...scripts].reverse().find((attempt) => attempt.script != null) ?? null;
}

/** One word for a run's state in the list. */
export function runStatus(run: TestRun): string {
  if (!run.outline.ok) return `${runKind(run)} failed`;
  if (runKind(run) === 'spec') return run.scripts.length > 0 ? 'compiled' : 'not compiled';
  const last = run.scripts.at(-1);
  if (!last) return 'no script';
  if (last.fallback) return 'baseline';
  return last.ok ? 'script ok' : 'script failed';
}

/** One row of the contact sheet: the draft or one revision of a run. */
export interface SheetRow {
  label: string;
  /** The stored script, or null when the attempt has none. */
  script: unknown;
  /** The review notes a revision was made from; empty for the draft. */
  notes: RevisionNote[];
  /** Why there is no script, or the issues of the attempt. */
  issues: string[];
}

/** The draft (one row) and each revision (one row with its notes) of a run, with the scripts they stored. */
export function sheetRows(run: TestRun): SheetRow[] {
  const draft = run.scripts.find((attempt) => attempt.trigger !== 'revision');
  const rows: SheetRow[] = [
    draft?.script != null
      ? { label: 'Draft', script: draft.script, notes: [], issues: [] }
      : { label: 'Draft', script: null, notes: [], issues: [NO_SCRIPT, ...run.outline.issues] },
  ];
  run.scripts
    .filter((attempt) => attempt.trigger === 'revision')
    .forEach((attempt, index) => {
      const issues = attempt.script != null ? [] : [NO_SCRIPT, ...(attempt.error ? [attempt.error] : attempt.issues)];
      rows.push({ label: `Revision ${index + 1}`, script: attempt.script ?? null, notes: attempt.revision?.notes ?? [], issues });
    });
  return rows;
}

const NO_SCRIPT = 'This run stored no script.';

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

/** Everything said while a key snapshot builds up, in order: the line of each still that leads to it, then its own. */
export function spokenLines(group: { key: { beatId: string }; interim: ReadonlyArray<{ beatId: string }> }, lines: Readonly<Record<string, string>>): string[] {
  return [...group.interim, group.key].flatMap(({ beatId }) => (lines[beatId] ? [lines[beatId]] : []));
}

/** One small still under a key still: an interim step, or the worst moment of a crossing. */
export interface StepStill {
  /** `1.2a` for an interim still, `1.2x` for the worst crossing moment. */
  label: string;
  timeSeconds: number;
  /** The label, then the line spoken there, or the crossing in words. */
  caption: string;
}

/** The still at a time in a form that compares equal when nothing new is to see: boxes and camera, rounded. */
function stillSignature(project: Project, timeSeconds: number): string {
  const { elements, camera } = stateAt(project, timeSeconds);
  const boxes = elements
    .filter((element) => element.opacity > 0.01)
    .map((element) => [element.elementId, Math.round(element.x), Math.round(element.y), Math.round(element.width), Math.round(element.height), Math.round(element.opacity * 20)]);
  return JSON.stringify([boxes, [camera.x, camera.y, camera.width, camera.height].map(Math.round)]);
}

/**
 * The small stills of the `steps` sheet under one key still: its interim stills in order,
 * then the worst crossing moment on the way to it. An interim still with the same boxes and
 * camera as the still before it (the previous key still for the first) is left out.
 * `before` is the key beat of the previous group, `issues` the project's motion issues.
 */
export function stepStills(
  project: Project,
  group: KeySnapshotGroup,
  before: OutlineBeat | null,
  label: string,
  lines: Readonly<Record<string, string>>,
  issues: readonly MotionIssue[],
): StepStill[] {
  const stills: StepStill[] = [];
  let previous = before ? stillSignature(project, stopTime(before)) : null;
  group.interim.forEach((beat, index) => {
    const timeSeconds = stopTime(beat);
    const signature = stillSignature(project, timeSeconds);
    if (signature === previous) return;
    previous = signature;
    const name = `${label}${stepLetter(index + 1)}`;
    stills.push({ label: name, timeSeconds, caption: [name, lines[beat.beatId]].filter(Boolean).join(' ') });
  });
  const from = before ? before.startSeconds + before.durationSeconds : 0;
  const worst = issues
    .filter((issue) => issue.kind === 'crossing' && issue.seconds >= from && issue.seconds < group.key.startSeconds)
    .reduce<MotionIssue | null>((best, issue) => ((issue.overlap ?? 0) > (best?.overlap ?? 0) ? issue : best), null);
  if (worst) {
    const name = `${label}x`;
    stills.push({ label: name, timeSeconds: worst.seconds, caption: `${name} ${describeMotionIssue(project, worst)}` });
  }
  return stills;
}
