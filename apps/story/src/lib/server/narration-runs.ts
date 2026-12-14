import { compileScript, narrationReport, parseStoryboardSpec, splitSegments, spokenSeconds, type NarrationReport, type StepTime } from '@visual-flow/story-core';
import { runCost, runModel, type ScriptAttempt, type TestRun } from '../../components/lab/test-runs';

/**
 * The test runs that were drafted from a script, as a table: what can be counted in each draft.
 * Runs of the lab and of `scripts/run-briefs.ts` alike. Nothing here asks a model or reads a voice.
 * It names segments by their number and never quotes the script.
 */

export interface NarrationRow {
  runId: string;
  script: string;
  model: string;
  /** Where the seconds come from that the model was told. */
  times: 'voice' | 'estimated';
  /** Of the draft; null when the model was not reached. */
  attempts: number | null;
  /** The latest version of the story; null when there is none. */
  report: NarrationReport | null;
  /** What is wrong with the story, or why there is none. */
  faults: string[];
  /** Of the draft and all its revisions. */
  costUsd: number | null;
}

/** One row per run that has `narration`, in the order given. The version kept before a revision is no draft. */
export function narrationRows(runs: readonly TestRun[]): NarrationRow[] {
  return runs.flatMap((run) => (run.narration && !run.archived ? [rowOf(run, run.narration)] : []));
}

function rowOf(run: TestRun, narration: NonNullable<TestRun['narration']>): NarrationRow {
  return {
    runId: run.id,
    script: narration.name ?? '(no name)',
    model: runModel(run) || '-',
    times: narration.seconds ? 'voice' : 'estimated',
    attempts: run.outline.attempts ?? null,
    ...judged(run, narration.seconds),
    costUsd: runCost(run),
  };
}

const NO_LONGER_COMPILES = 'The saved version no longer compiles.';

/** The report of the latest version that compiled: the draft, an edit by hand, or a revision. */
function judged(run: TestRun, seconds: readonly number[] | null): Pick<NarrationRow, 'report' | 'faults'> {
  const latest = [...run.scripts].reverse().find((attempt) => attempt.ok && attempt.script != null);
  if (!latest) return { report: null, faults: noStory(run) };
  const report = reportOf(run.brief, latest, seconds);
  return report ? { report, faults: faultsOf(report) } : { report: null, faults: [NO_LONGER_COMPILES] };
}

function reportOf(text: string, { outline, script }: ScriptAttempt, seconds: readonly number[] | null): NarrationReport | null {
  const parsed = parseStoryboardSpec(outline);
  if (!parsed.ok) return null;
  try {
    return narrationReport(text, parsed.spec, compileScript(script), spokenSeconds(splitSegments(text), seconds));
  } catch {
    // The message could quote the script.
    return null;
  }
}

function noStory({ outline }: TestRun): string[] {
  const reasons = [...(outline.error ? [outline.error] : []), ...outline.issues];
  return reasons.length > 0 ? reasons : ['The run stored no story.'];
}

function faultsOf(report: NarrationReport): string[] {
  return [...(report.hasAllWords ? [] : ['The words are not those of the script.']), ...report.overlaps, ...report.cutOffs, ...report.crossings, ...report.silences];
}

const HEADERS = ['Script', 'Model', 'Times', 'Attempts', 'Scenes', 'Key frames', 'Interim frames', 'Longest still picture', 'Shortest step', 'Faults', 'Cost'];
const NOTHING = '-';

/** The rows as a Markdown table, then the faults and time hints of each draft. */
export function reportTable(rows: readonly NarrationRow[]): string {
  if (rows.length === 0) return 'No run of this set was drafted from a script.';
  const table = [HEADERS, HEADERS.map(() => '---'), ...rows.map(cellsOf)].map((cells) => `| ${cells.join(' | ')} |`);
  const stories = rows.flatMap(({ report }) => (report ? [report] : []));
  const words = `${stories.filter(({ hasAllWords }) => hasAllWords).length} of ${rows.length} drafts speak the words of their script, every segment once and in order.`;
  return [...table, '', words, ...rows.flatMap(notesOf)].join('\n');
}

function cellsOf({ script, model, times, attempts, report, faults, costUsd }: NarrationRow): string[] {
  return [
    script,
    model,
    times,
    `${attempts ?? NOTHING}`,
    ...(report ? [`${report.scenes}`, `${report.keyFrames}`, `${report.interimFrames}`, stepText(report.longestStill), stepText(report.shortestStep), `${faults.length}`] : [NOTHING, NOTHING, NOTHING, NOTHING, NOTHING, 'no story']),
    costUsd === null ? NOTHING : `$${costUsd.toFixed(4)}`,
  ];
}

/** `9.4 s (3.1, segments 8 to 9)` */
function stepText(step: StepTime | null): string {
  if (!step) return NOTHING;
  const [first, last] = [step.segments[0], step.segments.at(-1)];
  return `${step.seconds.toFixed(1)} s (${step.where}, ${first === last ? `segment ${first}` : `segments ${first} to ${last}`})`;
}

function notesOf({ script, runId, report, faults }: NarrationRow): string[] {
  const notes = [...faults, ...(report?.hints ?? []).map((hint) => `Time: ${hint}`)];
  return notes.length === 0 ? [] : ['', `**${script}** (${runId})`, '', ...notes.map((note) => `- ${note}`)];
}
