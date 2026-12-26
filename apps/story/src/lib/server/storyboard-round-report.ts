import { HINT_MOVES, keyFrameLabels, SEEN_OPACITY, type KeyFramesSheet, type Project, type Snapshot } from '@visual-flow/story-core';
import { z } from 'zod';
import { JUDGE_CRITERIA, judgeAnswerSchema, type JudgeCriterion } from '@/lib/judge-types';
import { NO_REASON } from './storyboard-update';
import { ROUND_STEPS, roundNoteIds, spentOf, type LedgerEntry, type RoundState, type UpdateTargets } from './storyboard-round';

/**
 * The tables of a Storyboard studio test round (SB P6): rows read from the route's and the judge's answers, and the
 * markdown of `summary.md`. Pure: the runner `scripts/storyboard-round.ts` reads the files and writes the summary.
 * Plan: docs/product-modules/story/plans/storyboard-studio/P6-test-round.md (Design § P6.3).
 */

const MISSING = '—';
const SPREAD_PRECISION = 100;
const SECONDS_PRECISION = 100;
const SECONDS_DECIMAL = 10;
const MEAN_DIGITS = 1;
const CELL_USD_DIGITS = 3;
const TOP_FAULTS = 10;
const RATIO_PRECISION = 1e6;

const attemptSchema = z.looseObject({ seconds: z.number(), answerChars: z.number(), faults: z.array(z.string()) });
const usageSchema = z.looseObject({ calls: z.number(), inputTokens: z.number(), outputTokens: z.number(), cachedInputTokens: z.number() });
const savedSchema = z.looseObject({
  doc: z.looseObject({ approvals: z.array(z.looseObject({ versionId: z.string(), frameId: z.string() })) }),
  version: z.looseObject({ id: z.string() }),
});
const notAppliedSchema = z.looseObject({ noteId: z.string(), partly: z.boolean(), reason: z.string() });

/** The fields of a route answer the report reads (`<story>/<step>.json`); loose objects, so the whole answer may be kept. */
export const agentAnswerSchema = z.looseObject({
  ok: z.boolean(),
  done: z.boolean(),
  guideVersion: z.string(),
  attempts: z.array(attemptSchema),
  projectAttempt: z.number().nullable(),
  project: z.unknown(),
  sheet: z.unknown(),
  usage: usageSchema.nullable(),
  costUsd: z.number().nullable(),
  seconds: z.number(),
  saved: savedSchema.nullable(),
  notApplied: z.array(notAppliedSchema).optional(),
});
export type AgentAnswer = z.output<typeof agentAnswerSchema>;

const sheetSchema = z.object({
  rows: z.array(
    z.object({
      snapshotId: z.string(),
      sceneId: z.string(),
      title: z.string(),
      segmentIds: z.array(z.string()),
      hint: z.object({ moves: z.array(z.enum(HINT_MOVES)), text: z.string(), keeps: z.array(z.string()) }).nullable(),
    }),
  ),
  keyVisuals: z.array(z.object({ id: z.string(), name: z.string(), role: z.string(), elementId: z.string(), frames: z.array(z.string()) })),
});

/** A loose read of a sheet (rows: snapshotId, sceneId, title, segmentIds, hint {moves, text, keeps} | null; keyVisuals: id, name, role, elementId, frames). Null when it does not read. Round sheets are stored without blocks and the report does not use them: `blocks` is `[]`. */
export function sheetOf(value: unknown): KeyFramesSheet | null {
  const read = sheetSchema.safeParse(value);
  return read.success ? { ...read.data, blocks: [] } : null;
}

/** A fault of the fixed input: starts `Key frame "<id>" (<label>) is fixed (` or `Key visual "<id>" is fixed (`. */
export function isFixedFault(fault: string): boolean {
  return /^Key frame "[^"]*" \([^)]*\) is fixed \(/.test(fault) || /^Key visual "[^"]*" is fixed \(/.test(fault);
}

export interface RunRow {
  answers: number;
  faultsPerAnswer: number[];
  faultsLeft: number | null;
  kept: boolean;
  costUsd: number | null;
  seconds: number;
  inputTokens: number | null;
  outputTokens: number | null;
}

/** `faultsLeft`: the faults of the round that built the project (`projectAttempt`), null when none built. `kept`: `saved !== null`. */
export function runRow(answer: AgentAnswer): RunRow {
  const built = answer.projectAttempt === null ? undefined : answer.attempts[answer.projectAttempt - 1];
  return {
    answers: answer.attempts.length,
    faultsPerAnswer: answer.attempts.map((attempt) => attempt.faults.length),
    faultsLeft: built === undefined ? null : built.faults.length,
    kept: answer.saved !== null,
    costUsd: answer.costUsd,
    seconds: answer.seconds,
    inputTokens: answer.usage?.inputTokens ?? null,
    outputTokens: answer.usage?.outputTokens ?? null,
  };
}

export type UpdateKind = 'kept' | 'stopped' | 'refused' | 'not-built';
/** `ignored`: not applied with the reason `NO_REASON` (the model neither carried it out nor listed it). */
export type NoteResult = 'applied' | 'not-applied' | 'partly' | 'ignored';

export interface UpdateRow extends RunRow {
  kind: UpdateKind;
  fixedFaultsPerAnswer: number[];
  frameNote: NoteResult | null;
  keyVisualNote: NoteResult | null;
  keyVisualCase: UpdateTargets['keyVisualCase'];
  /** The approval was carried to the new version (`saved.doc.approvals` has the new version id and the approved frame); null with no approval or nothing kept. */
  approvalCarried: boolean | null;
}

type NotApplied = NonNullable<AgentAnswer['notApplied']>;

/** The kind of an update's outcome, from the notes sent (their doc ids). */
function updateKind(answer: AgentAnswer, sent: readonly string[]): UpdateKind {
  if (answer.saved !== null) return 'kept';
  const listed = answer.notApplied ?? [];
  const last = answer.attempts.at(-1);
  if (last !== undefined && last.faults.length === 0 && sent.every((id) => listed.some((entry) => entry.noteId === id))) return 'stopped';
  if (answer.attempts.length > 0 && answer.attempts.every((attempt) => attempt.faults.some(isFixedFault))) return 'refused';
  return 'not-built';
}

/** What came of one note: listed ? (partly ? 'partly' : reason === NO_REASON ? 'ignored' : 'not-applied') : 'applied'. */
function noteResult(id: string, listed: NotApplied): NoteResult {
  const entry = listed.find((one) => one.noteId === id);
  if (entry === undefined) return 'applied';
  if (entry.partly) return 'partly';
  return entry.reason === NO_REASON ? 'ignored' : 'not-applied';
}

function approvalCarried(answer: AgentAnswer, targets: UpdateTargets): boolean | null {
  const { saved } = answer;
  if (saved === null || targets.approvedFrameId === null) return null;
  return saved.doc.approvals.some((approval) => approval.versionId === saved.version.id && approval.frameId === targets.approvedFrameId);
}

/**
 * kind: `kept` (saved); `stopped` (not saved, `notApplied` lists every note sent, the last answer has no faults);
 * `refused` (not saved, every answer has a fixed fault); else `not-built`. Note results from `notApplied` by doc
 * note id (`roundNoteIds`): kept → listed ? (partly ? 'partly' : reason === NO_REASON ? 'ignored' : 'not-applied') : 'applied';
 * stopped → as listed; refused and not-built → null.
 */
export function updateRow(answer: AgentAnswer, targets: UpdateTargets): UpdateRow {
  const ids = roundNoteIds(targets);
  const kind = updateKind(answer, ids.keyVisual === null ? [ids.frame] : [ids.frame, ids.keyVisual]);
  const hasResults = kind === 'kept' || kind === 'stopped';
  const listed = answer.notApplied ?? [];
  return {
    ...runRow(answer),
    kind,
    fixedFaultsPerAnswer: answer.attempts.map((attempt) => attempt.faults.filter(isFixedFault).length),
    frameNote: hasResults ? noteResult(ids.frame, listed) : null,
    keyVisualNote: hasResults && ids.keyVisual !== null ? noteResult(ids.keyVisual, listed) : null,
    keyVisualCase: targets.keyVisualCase,
    approvalCarried: approvalCarried(answer, targets),
  };
}

export interface Recurrence {
  keyStills: number;
  recurring: number;
  carried: number;
}

/** The key stills in beat order, each snapshot once. */
function keyStills(project: Project): Snapshot[] {
  const { sceneIds, scenes, snapshots } = project.story;
  const ids = [...new Set(sceneIds.flatMap((sceneId) => (scenes[sceneId]?.beats ?? []).map((beat) => beat.snapshotId)))];
  return ids.flatMap((id) => snapshots.filter((one) => one.id === id && one.kind !== 'interim'));
}

/** The elements the model wrote (ids without `--`) seen in a still. */
function writtenSeen(still: Snapshot): Set<string> {
  return new Set(Object.entries(still.states).flatMap(([id, state]) => (!id.includes('--') && state.opacity > SEEN_OPACITY ? [id] : [])));
}

/**
 * The key stills in beat order (each snapshot once, kind key); the elements the model wrote (ids without `--`; the
 * engine's own are `<area>--area`, `<id>--text-<n>`, …) seen (opacity > `SEEN_OPACITY`) in a still. `recurring`: such
 * elements seen in two or more key stills; `carried`: key stills after the first that show one of the still before.
 */
export function recurrence(project: Project): Recurrence {
  const seen = keyStills(project).map(writtenSeen);
  const counts = new Map<string, number>();
  seen.forEach((ids) => ids.forEach((id) => counts.set(id, (counts.get(id) ?? 0) + 1)));
  const recurring = [...counts.values()].filter((count) => count >= 2).length;
  const carried = seen.filter((ids, index) => index > 0 && [...ids].some((id) => seen[index - 1]?.has(id) === true)).length;
  return { keyStills: seen.length, recurring, carried };
}

export interface KeyVisualRow {
  keyFrames: number;
  keyVisuals: number;
  medianFrames: number | null;
  sizeSpread: number | null;
}

/** The biggest over the smallest box area of an element in the given frames; null with fewer than one area above 0. */
function spreadOf(project: Project, elementId: string, frames: readonly string[]): number | null {
  const areas = frames.flatMap((frame) => {
    const state = project.story.snapshots.find((one) => one.id === frame)?.states[elementId];
    return state === undefined || state.width * state.height <= 0 ? [] : [state.width * state.height];
  });
  return areas.length === 0 ? null : Math.max(...areas) / Math.min(...areas);
}

/** `sizeSpread`: over the key visuals, the largest ratio of the biggest to the smallest box area (width × height of its element in the frames it is seen in), 2 decimals; null with no key visual. */
export function keyVisualRow(project: Project, sheet: KeyFramesSheet): KeyVisualRow {
  const spreads = sheet.keyVisuals.flatMap((visual) => {
    const spread = spreadOf(project, visual.elementId, visual.frames);
    return spread === null ? [] : [spread];
  });
  return {
    keyFrames: sheet.rows.length,
    keyVisuals: sheet.keyVisuals.length,
    medianFrames: median(sheet.keyVisuals.map((visual) => visual.frames.length)),
    sizeSpread: spreads.length === 0 ? null : Math.round(Math.max(...spreads) * SPREAD_PRECISION) / SPREAD_PRECISION,
  };
}

/** The middle value; with an even count the mean of the middle two; null when empty. */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const high = sorted[middle] ?? 0;
  return sorted.length % 2 === 1 ? high : ((sorted[middle - 1] ?? 0) + high) / 2;
}

export interface BasisRun {
  usage: { calls: number; outputTokens: number } | null;
  seconds: number;
  segments: number;
}

/** Medians over the runs with usage (calls ≥ 1, segments ≥ 1) of outputTokens / calls / segments (whole number) and seconds / calls / segments (2 decimals); null when none. */
export function keyFramesBasis(runs: readonly BasisRun[]): { outputTokensPerSegment: number; secondsPerSegment: number; runs: number } | null {
  const counted = runs.flatMap((run) => (run.usage !== null && run.usage.calls >= 1 && run.segments >= 1 ? [{ ...run, calls: run.usage.calls, outputTokens: run.usage.outputTokens }] : []));
  const tokens = median(counted.map((run) => run.outputTokens / run.calls / run.segments));
  const seconds = median(counted.map((run) => run.seconds / run.calls / run.segments));
  if (tokens === null || seconds === null) return null;
  return { outputTokensPerSegment: Math.round(tokens), secondsPerSegment: Math.round(seconds * SECONDS_PRECISION) / SECONDS_PRECISION, runs: counted.length };
}

export interface JudgeRow {
  verdict: string;
  scores: Record<JudgeCriterion, number> | null;
  issues: number;
  stills: number;
  costUsd: number | null;
  seconds: number;
}

const judgeRecordSchema = z.looseObject({ answer: judgeAnswerSchema, costUsd: z.number().nullable(), seconds: z.number(), stills: z.array(z.string()) });

/** From the `judge.json` the runner writes (`{ answer, costUsd, seconds, stills: string[] }`); null when it does not read. */
export function judgeRow(record: unknown): JudgeRow | null {
  const read = judgeRecordSchema.safeParse(record);
  if (!read.success) return null;
  const { answer, costUsd, seconds, stills } = read.data;
  const given = answer.scores;
  const scores = given === undefined ? null : (Object.fromEntries(JUDGE_CRITERIA.map((criterion) => [criterion, given[criterion].score])) as Record<JudgeCriterion, number>);
  return { verdict: answer.verdict, scores, issues: answer.issues.length, stills: stills.length, costUsd, seconds };
}

/** One row per key frame: label (`keyFrameLabels`), moves joined by ', ' ('—' for none), sentence, keeps joined by ', '. */
export function hintRows(sheet: KeyFramesSheet): Array<{ label: string; moves: string; text: string; keeps: string }> {
  const labels = keyFrameLabels(sheet);
  return sheet.rows.map((row) => ({
    label: labels.get(row.snapshotId) ?? row.snapshotId,
    moves: row.hint === null || row.hint.moves.length === 0 ? MISSING : row.hint.moves.join(', '),
    text: row.hint?.text ?? '',
    keeps: row.hint?.keeps.join(', ') ?? '',
  }));
}

/** Code-unit order, the same on every machine. */
function byText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** Faults of many answers grouped: quoted text → "…", digits → "#"; the ten most frequent, most first, ties by text. */
export function faultCounts(faults: readonly string[]): Array<{ text: string; count: number }> {
  const counts = new Map<string, number>();
  faults.forEach((fault) => {
    const text = fault.replace(/"[^"]*"/g, '"…"').replace(/\d+/g, '#');
    counts.set(text, (counts.get(text) ?? 0) + 1);
  });
  return [...counts.entries()]
    .map(([text, count]) => ({ text, count }))
    .sort((a, b) => b.count - a.count || byText(a.text, b.text))
    .slice(0, TOP_FAULTS);
}

export interface StoryRows {
  id: string;
  segments: number;
  scenes: number;
  keyFrames: (RunRow & KeyVisualRow & { recurrence: Recurrence | null }) | null;
  animated: (RunRow & { recurrence: Recurrence | null }) | null;
  update: UpdateRow | null;
  judgeKeyFrames: JudgeRow | null;
  judgeAnimated: JudgeRow | null;
  hints: ReturnType<typeof hintRows>;
}

// ——— Markdown ———

const cell = (value: string | number | null | undefined): string => (value === null || value === undefined || value === '' ? MISSING : String(value).replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' '));
const line = (cells: ReadonlyArray<string | number | null | undefined>): string => `| ${cells.map(cell).join(' | ')} |`;
const header = (names: readonly string[]): string[] => [line(names), `|${names.map(() => '---').join('|')}|`];
const usd = (value: number | null, digits = CELL_USD_DIGITS): string => (value === null ? MISSING : `$${value.toFixed(digits)}`);
/** A median of seconds to one decimal, as the runs' own seconds (a mean of two may carry float noise). */
const secondsMedian = (values: readonly number[]): number | null => {
  const value = median(values);
  return value === null ? null : Math.round(value * SECONDS_DECIMAL) / SECONDS_DECIMAL;
};
const yesNo = (value: boolean | null): string => (value === null ? MISSING : value ? 'yes' : 'no');

/** `answers · faults per answer · left`. */
function answersCell(row: RunRow | null): string {
  if (row === null) return MISSING;
  return `${row.answers} · ${row.faultsPerAnswer.join(', ') || MISSING} · ${row.faultsLeft ?? MISSING}`;
}

const costCell = (row: RunRow | null): string => (row === null ? MISSING : `${usd(row.costUsd)} · ${row.seconds} s`);

/** The two costs of a story when both are known. */
function costPair(story: StoryRows): { keyFrames: number; animated: number } | null {
  const keyFrames = story.keyFrames?.costUsd ?? null;
  const animated = story.animated?.costUsd ?? null;
  return keyFrames === null || animated === null ? null : { keyFrames, animated };
}

const ratioCell = (story: StoryRows): string => {
  const pair = costPair(story);
  return pair === null || pair.animated === 0 ? MISSING : (pair.keyFrames / pair.animated).toFixed(2);
};

const atMostAThird = (pair: { keyFrames: number; animated: number }): boolean => Math.round(pair.keyFrames * 3 * RATIO_PRECISION) <= Math.round(pair.animated * RATIO_PRECISION);

function runsTotals(rows: readonly StoryRows[]): string[] {
  const pairs = rows.flatMap((story) => {
    const pair = costPair(story);
    return pair === null ? [] : [pair];
  });
  const keyFrames = pairs.reduce((sum, pair) => sum + pair.keyFrames, 0);
  const animated = pairs.reduce((sum, pair) => sum + pair.animated, 0);
  const ratio = animated === 0 ? MISSING : (keyFrames / animated).toFixed(2);
  const third = pairs.filter(atMostAThird).length;
  const seconds = secondsMedian(rows.flatMap((story) => (story.keyFrames === null ? [] : [story.keyFrames.seconds])));
  return [
    `Total: storyboard ${usd(keyFrames, 2)}, animated ${usd(animated, 2)}, ratio ${ratio}; stories at or under a third: ${third} of ${pairs.length}.`,
    `Median time of a storyboard run: ${seconds ?? MISSING} s.`,
  ];
}

function runsTable(rows: readonly StoryRows[]): string[] {
  const head = header([
    'Story',
    'Segments',
    'Scenes',
    'Storyboard: answers · faults per answer · left',
    'Storyboard: USD · s',
    'Animated: answers · faults per answer · left',
    'Animated: USD · s',
    'Storyboard / animated cost',
  ]);
  const body = rows.map((story) =>
    line([story.id, story.segments, story.scenes, answersCell(story.keyFrames), costCell(story.keyFrames), answersCell(story.animated), costCell(story.animated), ratioCell(story)]),
  );
  return ['### Runs', '', ...head, ...body, '', ...runsTotals(rows)];
}

function updateCells(story: StoryRows): Array<string | number> {
  const update = story.update;
  if (update === null) return [story.id, MISSING, MISSING, MISSING, MISSING, MISSING, MISSING];
  const answers = update.faultsPerAnswer.map((faults, index) => `${faults} (${update.fixedFaultsPerAnswer[index] ?? 0})`).join(', ');
  return [
    story.id,
    `${update.answers} · ${answers || MISSING}`,
    update.kind,
    update.frameNote ?? MISSING,
    `${update.keyVisualNote ?? MISSING} (${update.keyVisualCase})`,
    yesNo(update.approvalCarried),
    costCell(update),
  ];
}

function updatesTable(rows: readonly StoryRows[]): string[] {
  const head = header(['Story', 'Answers · faults per answer (fixed)', 'Outcome', 'Frame note', 'Key-visual note (case)', 'Approval carried', 'USD · s']);
  const updates = rows.flatMap((story) => (story.update === null ? [] : [story.update]));
  const applied = updates.filter((update) => update.kind === 'kept' && update.frameNote === 'applied').length;
  return ['### Updates', '', ...head, ...rows.map((story) => line(updateCells(story))), '', `Kept with the frame note applied: ${applied} of ${updates.length}.`];
}

function judgeLine(id: string, version: string, row: JudgeRow | null): string {
  if (row === null) return line([id, version, ...JUDGE_CRITERIA.map(() => MISSING), MISSING, MISSING, MISSING]);
  return line([id, version, row.verdict, ...JUDGE_CRITERIA.map((criterion) => row.scores?.[criterion] ?? MISSING), row.stills, usd(row.costUsd)]);
}

function meanLine(version: string, judged: ReadonlyArray<JudgeRow | null>): string {
  const scored = judged.flatMap((row) => (row === null || row.scores === null ? [] : [row.scores]));
  const means = JUDGE_CRITERIA.map((criterion) => (scored.length === 0 ? MISSING : (scored.reduce((sum, scores) => sum + scores[criterion], 0) / scored.length).toFixed(MEAN_DIGITS)));
  return line(['Mean', version, MISSING, ...means, MISSING, MISSING]);
}

function judgeTable(rows: readonly StoryRows[]): string[] {
  const head = header(['Story', 'Version', 'Verdict', ...JUDGE_CRITERIA, 'Stills', 'USD']);
  const body = rows.flatMap((story) => [judgeLine(story.id, 'storyboard', story.judgeKeyFrames), judgeLine(story.id, 'animated', story.judgeAnimated)]);
  const means = [meanLine('storyboard', rows.map((story) => story.judgeKeyFrames)), meanLine('animated', rows.map((story) => story.judgeAnimated))];
  return ['### Judge', '', ...head, ...body, ...means];
}

const pairCell = (a: string | number, b: string | number): string => `${a} / ${b}`;
const carriedOf = (value: Recurrence | null): string => (value === null ? MISSING : `${value.carried} of ${Math.max(value.keyStills - 1, 0)}`);

function keyVisualsTable(rows: readonly StoryRows[]): string[] {
  const head = header(['Story', 'Key frames', 'Key visuals', 'Median frames per key visual', 'Largest size spread', 'Recurring elements (storyboard / animated)', 'Stills carrying an element (storyboard / animated)']);
  const body = rows.map((story) => {
    const keyFrames = story.keyFrames;
    const shown = keyFrames?.recurrence ?? null;
    const drafted = story.animated?.recurrence ?? null;
    return line([
      story.id,
      keyFrames?.keyFrames,
      keyFrames?.keyVisuals,
      keyFrames?.medianFrames,
      keyFrames?.sizeSpread,
      pairCell(shown?.recurring ?? MISSING, drafted?.recurring ?? MISSING),
      pairCell(carriedOf(shown), carriedOf(drafted)),
    ]);
  });
  return ['### Key visuals and recurrence', '', ...head, ...body];
}

function hintsTable(rows: readonly StoryRows[]): string[] {
  const body = rows.flatMap((story) => story.hints.map((hint) => line([story.id, hint.label, hint.moves, hint.text, hint.keeps])));
  return ['### Hints', '', ...header(['Story', 'Frame', 'Moves', 'Sentence', 'Keeps']), ...body];
}

function faultsTable(faults: readonly { text: string; count: number }[]): string[] {
  const body = faults.length === 0 ? [line([MISSING, MISSING])] : faults.map((fault) => line([fault.text, fault.count]));
  return ['### Faults', '', ...header(['Fault', 'Count']), ...body];
}

const RAN: ReadonlySet<LedgerEntry['outcome']> = new Set(['kept', 'not-kept', 'error', 'reserved']);

function basisLine(rows: readonly StoryRows[]): string {
  const basis = keyFramesBasis(
    rows.flatMap((story) => {
      const run = story.keyFrames;
      return run === null ? [] : [{ usage: run.outputTokens === null ? null : { calls: run.answers, outputTokens: run.outputTokens }, seconds: run.seconds, segments: story.segments }];
    }),
  );
  if (basis === null) return `Key-frames basis: ${MISSING} output tokens and ${MISSING} s per answer and segment (median of 0 runs).`;
  return `Key-frames basis: ${basis.outputTokensPerSegment} output tokens and ${basis.secondsPerSegment} s per answer and segment (median of ${basis.runs} runs).`;
}

function spendTable(state: RoundState, rows: readonly StoryRows[]): string[] {
  const body = ROUND_STEPS.map((step) => {
    const calls = state.ledger.filter((entry) => entry.step === step && RAN.has(entry.outcome));
    return line([step, calls.length, usd(spentOf(calls)), secondsMedian(calls.filter((entry) => entry.outcome !== 'reserved').map((entry) => entry.seconds))]);
  });
  const earlier = spentOf(state.ledger.filter((entry) => entry.outcome === 'earlier'));
  const before = earlier === 0 ? '' : ` ${usd(earlier, 2)} of it in earlier rounds.`;
  return ['### Spend', '', ...header(['Step', 'Calls', 'USD', 'Median s']), ...body, '', `Total: ${usd(spentOf(state.ledger), 2)} of ${usd(state.cap, 2)}.${before}`, basisLine(rows)];
}

/** The markdown of `summary.md`: the tables below, '—' for anything missing. */
export function roundTables(state: RoundState, rows: readonly StoryRows[], faults: readonly { text: string; count: number }[]): string {
  const sections = [runsTable(rows), updatesTable(rows), judgeTable(rows), keyVisualsTable(rows), hintsTable(rows), faultsTable(faults), spendTable(state, rows)];
  return `${sections.map((section) => section.join('\n')).join('\n\n')}\n`;
}
