/**
 * Drive the running story dev server (http://localhost:3001) over a batch of
 * briefs or scripts: draft a storyboard spec, revise it from notes, show it. Every case is
 * one lab test run in the set `set-ks6-openai-r1` (open it in the lab's Test
 * runs panel) and one compact result file in `test-runs/<set>/results/`.
 *
 * Usage (from the repo root):
 *   pnpm --filter @visual-flow/story run-briefs draft <caseId|all> [options]
 *   pnpm --filter @visual-flow/story run-briefs revise <caseId> <notes.json> [options]
 *   pnpm --filter @visual-flow/story run-briefs show <caseId> [options]
 *   pnpm --filter @visual-flow/story run-briefs measure <caseId|all> --set <set> [--recompile]
 *   pnpm --filter @visual-flow/story run-briefs report --set <set>
 *   pnpm --filter @visual-flow/story run-briefs variety --set <set> [--detail]
 *   pnpm --filter @visual-flow/story run-briefs variety --demos <all|id,id,...> [--detail]
 * A case has a `brief`, or a `narration`: the name of a script `<name>.narration.md` in `scripts/`,
 * whose words are kept as they are. The four test scripts are in `scripts/briefs/narrations.json`:
 *   pnpm --filter @visual-flow/story run-briefs draft all --cases scripts/briefs/narrations.json --set <set>
 * They always run on estimated times: the same on every machine, and no voice file is read.
 * `report` prints a Markdown table of every run of the set that was drafted from a script, also of
 * those made in the lab, with the faults below it (no server, no model).
 * `variety` counts how varied the motion and pictures of stories are (no server, no model): one table row
 * per latest story of each run of the set (runs kept before a revision are skipped), or per demo by id
 * (`DEMO_STORIES`; an id may also name `scripts/<id>.script.json`). Under the table, per story: layouts,
 * vias, verbs, entrances and transform counts; with `--detail` also one line per change and per still.
 * `measure` reads the saved runs of a set (no server needed) and reports per case the key
 * snapshots, the layouts and `via` names used, the overlapping or cut-off elements, the lines off
 * the frame, the motion faults (crossings, empty views) and the silences over 2.5 s before a spoken word.
 * `--recompile` compiles the stored spec text again with today's code (no model call), prints only the
 * key snapshots whose boxes changed since the run was made, and says which specs no longer compile.
 * Options: --model <name> (default gpt-6-luna; for a case with `narration` gpt-6.2-sol)  --provider <id> (default openai)
 *          --set <name>  --cases <file>  --host <url>
 * `draft` and `revise` first compare the server's guide, schema and engine with the code on disk,
 * and stop before any model call when they differ (restart the server then).
 * notes.json: { "notes": [{ "scene": 1, "snapshot": 2, "line"?: "…", "note": "…" }],
 *               "approved": [{ "scene": 1, "snapshot": 1 }], "feedback"?: "…" }
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  compileScript,
  compileStoryboardSpec,
  parseScript,
  varietyReport,
  describeMotionIssue,
  isSpeakerOnly,
  layoutOf,
  motionIssues,
  offFrameConnectors,
  parseStoryboardSpec,
  pictureIssues,
  silences,
  viaName,
  viewFrame,
  type Project,
  type KeySnapshotRef,
  type NotApplied,
  type MovedSnapshot,
  type RemovedSnapshot,
  movedText,
  removedText,
  type RevisionNote,
} from '@visual-flow/story-core';
import { changedKeys, keyBoxes, type KeyBoxes } from '../src/components/lab/key-boxes';
import type { ModelChoice, ProviderId, RevisedSpecResponse } from '../src/components/lab/lab-api';
import { DEMO_STORIES, type FixtureId } from '../src/components/demo-stories';
import { narrationRows, reportTable } from '../src/lib/server/narration-runs';
import { varietyTable, type VarietyRow } from '../src/lib/server/variety-table';
import { RUN_NAME, listRuns } from '../src/lib/server/runs-store';
import { specFingerprint } from '../src/lib/server/spec-fingerprint';
import { newRunId, outlineAttempt, revisionAttempt, specAttempt, type TestRun } from '../src/components/lab/test-runs';

const HERE = dirname(fileURLToPath(import.meta.url));
const STORY_DIR = join(HERE, '..');
const DEFAULT_SET = 'set-ks6-openai-r1';
const EMPTY_REVIEW = { frames: {}, sections: {} };

/** Chosen for each kind of case by its own test rounds (`ts3-model-choice.md` for scripts). */
const DEFAULT_MODEL = { brief: 'gpt-6-luna', narration: 'gpt-6.2-sol' } as const;

/** `narration`: the name of a `<name>.narration.md` beside this file. */
type BriefCase = { id: string; title: string } & ({ brief: string } | { narration: string });

interface Step {
  kind: 'draft' | 'revision';
  at: string;
  ok: boolean;
  attempts: number | null;
  issues: string[];
  /** The issues of each failed attempt, in order. */
  attemptIssues?: string[][];
  seconds: number | null;
  costUsd: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  notes?: RevisionNote[];
  approved?: KeySnapshotRef[];
  specBefore?: string;
  spec: string | null;
  noChange: boolean;
  /** For a revision: notes the model said it could not carry out, with why. */
  notApplied?: NotApplied[];
  /** For a revision: key snapshots that are gone with content found nowhere else. */
  removed?: RemovedSnapshot[];
  /** For a revision: key snapshots that changed places although nothing clearly asks for that. */
  moved?: MovedSnapshot[];
  /** Where everything stood in each key snapshot when the run was made. */
  keyBoxes?: KeyBoxes[];
}

interface CaseResult {
  id: string;
  title: string;
  /** The brief, or the script of a case with `narration`. */
  brief: string;
  runId: string;
  steps: Step[];
}

interface NotesFile {
  notes: RevisionNote[];
  approved?: KeySnapshotRef[];
  feedback?: string;
}

interface Options {
  provider: ProviderId;
  /** Null: the default for the kind of case. */
  model: string | null;
  set: string;
  casesFile: string;
  host: URL;
  /** `measure`: compile the stored spec text again with today's code. */
  recompile: boolean;
  /** `variety`: the demos to count, `all` or ids separated by commas. */
  demos: string | null;
  /** `variety`: a line per change and per still. */
  detail: boolean;
}

/** Flags that take no value. */
const SWITCHES: ReadonlySet<string> = new Set(['recompile', 'detail']);

/** POST or GET JSON with node:http, so a slow model is not cut off by fetch's header timeout. */
function callJson(host: URL, method: 'GET' | 'POST', path: string, body?: unknown): Promise<{ status: number; data: unknown }> {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : JSON.stringify(body);
    const req = request(
      {
        hostname: host.hostname,
        port: host.port,
        path,
        method,
        headers: payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {},
        timeout: 0,
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let data: unknown = null;
          try {
            data = JSON.parse(text);
          } catch {
            data = { error: text.slice(0, 300) };
          }
          resolve({ status: response.statusCode ?? 0, data });
        });
      },
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function errorText(data: unknown, status: number): string {
  if (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string') return data.error;
  return `Request failed (${status})`;
}

/** The agent's answer, in the revision shape (a draft has no notApplied). */
async function agent(options: Options, model: ModelChoice, path: string, body: Record<string, unknown>): Promise<RevisedSpecResponse | Error> {
  try {
    const { status, data } = await callJson(options.host, 'POST', path, { ...body, model });
    if (status < 200 || status >= 300) {
      const issues = data && typeof data === 'object' && 'issues' in data && Array.isArray(data.issues) ? (data.issues as string[]) : [];
      return new Error([errorText(data, status), ...issues].join('\n'));
    }
    const { spec, ...rest } = data as Omit<RevisedSpecResponse, 'outline'> & { spec: string | null };
    return { ...rest, notApplied: rest.notApplied ?? [], removed: rest.removed ?? [], moved: rest.moved ?? [], unchanged: rest.unchanged ?? false, outline: spec };
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
}

async function saveRun(options: Options, run: TestRun): Promise<void> {
  const { status, data } = await callJson(options.host, 'POST', '/api/test-runs', { set: run.set, run });
  if (status !== 200) throw new Error(`Could not save the run: ${errorText(data, status)}`);
}

async function loadRun(options: Options, id: string): Promise<TestRun> {
  const { status, data } = await callJson(options.host, 'GET', `/api/test-runs?set=${encodeURIComponent(options.set)}`);
  if (status !== 200) throw new Error(`Could not read the runs: ${errorText(data, status)}`);
  const runs = (data as { runs: TestRun[] }).runs;
  const run = runs.find((candidate) => candidate.id === id);
  if (!run) throw new Error(`Run ${id} is not in ${options.set}`);
  return run;
}

/** The compiled script of a spec text and its key boxes, or null when it does not parse and compile. */
function compileSpec(text: string): { script: unknown; keyBoxes: KeyBoxes[] } | null {
  const parsed = parseStoryboardSpec(text);
  if (!parsed.ok) return null;
  const compiled = compileStoryboardSpec(parsed.spec, { id: 'spec' });
  return compiled.ok ? { script: compiled.script, keyBoxes: keyBoxes(compiled.project) } : null;
}

/** The run id ends in the whole case id; `RUN_NAME` allows 64 characters, 20 of them the time. */
function runSuffix(caseId: string): string {
  return caseId.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 44).replace(/^-+/, '') || 'run';
}

const normalise = (text: string) => text.replace(/\r\n/g, '\n').trim();
const resultsDir = (options: Options) => join(STORY_DIR, 'test-runs', options.set, 'results');
const resultFile = (options: Options, id: string) => join(resultsDir(options), `${id}.json`);

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T;
  } catch {
    return null;
  }
}

async function writeJson(file: string, value: unknown): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

async function setIndex(options: Options, id: string, runId: string): Promise<void> {
  const file = join(resultsDir(options), 'index.json');
  const index = (await readJson<Record<string, string>>(file)) ?? {};
  await writeJson(file, { ...index, [id]: runId });
}

function stepFrom(kind: Step['kind'], at: Date, result: RevisedSpecResponse | Error, extra: Partial<Step>): Step {
  if (result instanceof Error) {
    return { kind, at: at.toISOString(), ok: false, attempts: null, issues: [result.message], seconds: null, costUsd: null, inputTokens: null, outputTokens: null, spec: null, noChange: false, ...extra };
  }
  return {
    kind,
    at: at.toISOString(),
    ok: result.ok && result.outline !== null,
    attempts: result.attempts,
    issues: result.issues,
    ...(result.attemptIssues && result.attemptIssues.length > 0 ? { attemptIssues: result.attemptIssues } : {}),
    seconds: result.seconds,
    costUsd: result.costUsd,
    inputTokens: result.usage.inputTokens,
    outputTokens: result.usage.outputTokens,
    spec: result.outline,
    noChange: false,
    ...(result.notApplied.length > 0 ? { notApplied: result.notApplied } : {}),
    ...(result.ok && result.removed.length > 0 ? { removed: result.removed } : {}),
    ...(result.ok && result.moved.length > 0 ? { moved: result.moved } : {}),
    ...extra,
  };
}

function printStep(id: string, step: Step): void {
  console.log(`\n=== ${id} · ${step.kind} · ok=${step.ok} · attempts=${step.attempts ?? '-'} · ${step.seconds ?? '-'} s · $${step.costUsd ?? '-'} · tokens in/out ${step.inputTokens ?? '-'}/${step.outputTokens ?? '-'} · noChange=${step.noChange}`);
  if (step.issues.length > 0) console.log(`issues:\n  - ${step.issues.join('\n  - ')}`);
  (step.attemptIssues ?? []).forEach((issues, index) => console.log(`attempt ${index + 1} failed:\n  - ${issues.join('\n  - ')}`));
  for (const item of step.removed ?? []) console.log(removedText(item));
  for (const item of step.moved ?? []) console.log(movedText(item));
  for (const item of step.notApplied ?? []) console.log(`${item.partly === true ? 'partly applied' : 'not applied'}, ${item.where}: ${item.reason}`);
  console.log(step.spec ?? '(no spec)');
}

/** The latest successful spec of a case's result, or null. */
function currentSpec(result: CaseResult): string | null {
  for (const step of [...result.steps].reverse()) if (step.ok && step.spec) return step.spec;
  return null;
}

const modelFor = (options: Options, item: BriefCase): ModelChoice => ({
  provider: options.provider,
  model: options.model ?? DEFAULT_MODEL['narration' in item ? 'narration' : 'brief'],
});

/** What a case drafts from: the text, and for a script its name. */
async function sourceOf(item: BriefCase): Promise<{ text: string; narration?: NonNullable<TestRun['narration']> }> {
  if ('brief' in item) return { text: item.brief };
  const text = await readFile(join(HERE, `${item.narration}.narration.md`), 'utf8');
  return { text: text.replace(/\r\n/g, '\n'), narration: { name: item.narration, seconds: null } };
}

async function draft(options: Options, item: BriefCase): Promise<void> {
  const { text, narration } = await sourceOf(item);
  const model = modelFor(options, item);
  const now = new Date();
  const result = await agent(options, model, '/api/spec-agent', narration ? { narration: { text, seconds: narration.seconds } } : { brief: text });
  const run: TestRun = {
    id: newRunId(now, runSuffix(item.id)),
    set: options.set,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    brief: text,
    model,
    kind: 'spec',
    ...(narration ? { narration } : {}),
    outline: outlineAttempt(now, result),
    scripts: [],
    review: EMPTY_REVIEW,
    feedback: '',
  };
  const compiled = result instanceof Error || !result.outline ? null : compileSpec(result.outline);
  if (!(result instanceof Error) && result.outline && compiled) run.scripts.push(specAttempt(new Date(), result.outline, run.outline.text, compiled.script));
  await saveRun(options, run);
  const step = stepFrom('draft', now, result, compiled ? { keyBoxes: compiled.keyBoxes } : {});
  const saved: CaseResult = { id: item.id, title: item.title, brief: text, runId: run.id, steps: [step] };
  await writeJson(resultFile(options, item.id), saved);
  await setIndex(options, item.id, run.id);
  printStep(item.id, step);
}

async function revise(options: Options, item: BriefCase, notesPath: string): Promise<void> {
  const saved = await readJson<CaseResult>(resultFile(options, item.id));
  if (!saved) throw new Error(`No draft for ${item.id} yet; run draft first`);
  const before = currentSpec(saved);
  if (!before) throw new Error(`${item.id} has no successful spec to revise`);
  const file = await readJson<NotesFile>(notesPath);
  if (!file || !Array.isArray(file.notes)) throw new Error(`Cannot read notes from ${notesPath}`);
  const approved = file.approved ?? [];
  const body = { spec: before, notes: file.notes, approved, ...(file.feedback?.trim() ? { feedback: file.feedback } : {}), ...('narration' in item ? { keepWords: true } : {}) };
  const now = new Date();
  const result = await agent(options, modelFor(options, item), '/api/revise-agent', body);
  const revised = result instanceof Error || !result.ok ? null : result.outline;
  const compiled = revised ? compileSpec(revised) : null;
  const run = await loadRun(options, saved.runId);
  const attempt = revisionAttempt(now, { spec: before, notes: file.notes, approved }, result, compiled?.script ?? null);
  await saveRun(options, { ...run, scripts: [...run.scripts, attempt], updatedAt: new Date().toISOString() });
  const step = stepFrom('revision', now, result, {
    notes: file.notes,
    approved,
    specBefore: before,
    noChange: revised !== null && normalise(revised) === normalise(before),
    ...(compiled ? { keyBoxes: compiled.keyBoxes } : {}),
  });
  await writeJson(resultFile(options, item.id), { ...saved, steps: [...saved.steps, step] });
  printStep(item.id, step);
}

async function show(options: Options, id: string): Promise<void> {
  const saved = await readJson<CaseResult>(resultFile(options, id));
  if (!saved) throw new Error(`No result for ${id}`);
  console.log(`${saved.id} · ${saved.title} · run ${saved.runId}`);
  saved.steps.forEach((step, index) => {
    const line = `  #${index + 1} ${step.kind} ok=${step.ok} attempts=${step.attempts ?? '-'} ${step.seconds ?? '-'} s $${step.costUsd ?? '-'} noChange=${step.noChange}`;
    console.log(step.issues.length > 0 ? `${line} issues: ${step.issues.join(' | ')}` : line);
  });
  console.log(`\nCurrent spec:\n${currentSpec(saved) ?? '(none)'}`);
}

interface CaseMeasure {
  keySnapshots: number;
  layouts: string[];
  crowded: string[];
  cutOff: string[];
  offFrame: string[];
  /** Crossings and empty views while the picture moves, in words. */
  motion: string[];
  /** Stretches over 2.5 s without a spoken word. */
  silent: string[];
}

/** Key snapshots, layouts, `via` names and picture and motion problems of a project; `spec` is the text it came from. */
function measureProject(project: Project, spec: string | null): CaseMeasure {
  const { story } = project;
  const keys = story.snapshots.filter((snapshot) => (snapshot.kind ?? 'key') === 'key');
  const crowded: string[] = [];
  const cutOff: string[] = [];
  for (const snapshot of keys.filter((each) => !isSpeakerOnly(each))) {
    for (const issue of pictureIssues(story.elements, snapshot, viewFrame(project, snapshot))) {
      const names = issue.ids.join(' x ');
      const text = `${snapshot.title || snapshot.id}: ${names} ${Math.round(issue.share * 100)}%`;
      (issue.kind === 'overlap' ? crowded : cutOff).push(text);
    }
  }
  const parsed = spec ? parseStoryboardSpec(spec) : null;
  const snapshots = (parsed?.ok ? parsed.spec.scenes : []).flatMap((scene) => scene.snapshots);
  const layouts = [...new Set(snapshots.flatMap((snapshot) => [snapshot.pattern ?? layoutOf(snapshot) ?? '-', ...(snapshot.via ? [viaName(snapshot.via)] : [])]))];
  const titleOf = (id: string) => story.snapshots.find((snapshot) => snapshot.id === id)?.title || id;
  return {
    keySnapshots: keys.length,
    layouts,
    crowded,
    cutOff,
    offFrame: offFrameConnectors(project),
    motion: motionIssues(project).map((issue) => `${describeMotionIssue(project, issue)} (${titleOf(issue.fromSnapshotId)} -> ${titleOf(issue.toSnapshotId)})`),
    silent: silences(project).map((item) => `${item.length.toFixed(1)} s before "${titleOf(item.snapshotId)}" at ${item.seconds.toFixed(1)} s`),
  };
}

/** The latest stored script of a run with the spec text it came from. */
function latestScript(run: TestRun): { script: unknown; spec: string } | null {
  for (const attempt of [...run.scripts].reverse()) if (attempt.script != null) return { script: attempt.script, spec: attempt.outline };
  return null;
}

type Recompiled = { ok: true; project: Project } | { ok: false; reason: string };

/** A spec text compiled with today's code: a plain reason when it no longer parses or compiles. */
function recompiled(spec: string): Recompiled {
  try {
    const parsed = parseStoryboardSpec(spec);
    if (!parsed.ok) return { ok: false, reason: parsed.issues[0] ?? 'does not parse' };
    const compiled = compileStoryboardSpec(parsed.spec, { id: 'spec' });
    return compiled.ok ? { ok: true, project: compiled.project } : { ok: false, reason: compiled.issues[0] ?? 'does not compile' };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
}

/** The key boxes as they were when the run was made. Runs before KL3.fix1 have none. */
async function storedBoxes(options: Options, id: string, spec: string): Promise<KeyBoxes[] | undefined> {
  const steps = (await readJson<CaseResult>(resultFile(options, id)))?.steps ?? [];
  return [...steps].reverse().find((step) => step.keyBoxes !== undefined && step.spec !== null && normalise(step.spec) === normalise(spec))?.keyBoxes;
}

async function measure(options: Options, id: string): Promise<CaseMeasure | null> {
  const index = (await readJson<Record<string, string>>(join(resultsDir(options), 'index.json'))) ?? {};
  const runId = index[id];
  const run = runId ? await readJson<TestRun>(join(STORY_DIR, 'test-runs', options.set, `${runId}.json`)) : null;
  const latest = run ? latestScript(run) : null;
  if (!latest) {
    console.log(`${id}: no stored script`);
    return null;
  }
  let project: Project;
  let changed: string[] = [];
  try {
    project = compileScript(latest.script);
  } catch (error) {
    console.log(`${id}: the stored script does not compile (${error instanceof Error ? error.message : String(error)})`);
    return null;
  }
  if (options.recompile) {
    const again = recompiled(latest.spec);
    if (!again.ok) {
      console.log(`${id}: no longer compiles (${again.reason})`);
      return null;
    }
    const before = await storedBoxes(options, id, latest.spec);
    if (!before) console.log(`${id}: saved without its key boxes, so only changes of the compiler show, not those of the engine`);
    changed = changedKeys(before ?? keyBoxes(project), keyBoxes(again.project));
    project = again.project;
  }
  const result = measureProject(project, latest.spec);
  const flags = [`crowded ${result.crowded.length}`, `cut off ${result.cutOff.length}`, `off-frame lines ${result.offFrame.length}`, `motion ${result.motion.length}`, `silent ${result.silent.length}`];
  console.log(`${id}: ${result.keySnapshots} key snapshots · layouts ${result.layouts.join(', ') || '-'} · ${flags.join(' · ')}${options.recompile ? ` · changed ${changed.length}` : ''}`);
  for (const title of changed) console.log(`    changed  ${title}`);
  for (const text of result.crowded) console.log(`    overlap  ${text}`);
  for (const text of result.cutOff) console.log(`    cut-off  ${text}`);
  for (const text of result.offFrame) console.log(`    off-frame line  ${text}`);
  for (const text of result.motion) console.log(`    motion: ${text}`);
  for (const text of result.silent) console.log(`    silence: ${text}`);
  return result;
}

async function measureCases(options: Options, target: string): Promise<void> {
  const index = (await readJson<Record<string, string>>(join(resultsDir(options), 'index.json'))) ?? {};
  const ids = target === 'all' ? Object.keys(index).sort() : [target];
  if (ids.length === 0) throw new Error(`No cases indexed in ${options.set}`);
  const measured: CaseMeasure[] = [];
  for (const id of ids) {
    const result = await measure(options, id);
    if (result) measured.push(result);
  }
  const count = (pick: (item: CaseMeasure) => unknown[]) => measured.filter((item) => pick(item).length > 0).length;
  console.log(
    `\n${options.set}: ${measured.length} of ${ids.length} cases measured · ${count((i) => i.crowded)} with overlaps · ${count((i) => i.cutOff)} with cut-offs · ${count((i) => i.offFrame)} with off-frame lines · ${measured.reduce((sum, i) => sum + i.motion.length, 0)} motion faults in ${count((i) => i.motion)} cases · ${measured.reduce((sum, i) => sum + i.silent.length, 0)} silences over 2.5 s in ${count((i) => i.silent)} cases`,
  );
}

/** Every run of the set that was drafted from a script, as a table. Reads the saved runs only. */
async function report(set: string): Promise<void> {
  if (!RUN_NAME.test(set)) throw new Error(`"${set}" is not the name of a set`);
  const runs = (await listRuns(set)) as TestRun[];
  if (runs.length === 0) throw new Error(`No runs in ${set}`);
  console.log(`${set}\n\n${reportTable(narrationRows(runs))}`);
}

/** The latest version of a run that compiled, as a row: its spec is the one of the same attempt. */
function runRow(run: TestRun, detail: boolean): VarietyRow {
  const name = `${run.narration?.name ?? run.id} (${run.id.slice(-3)})`;
  const latest = [...run.scripts].reverse().find((attempt) => attempt.ok && attempt.script != null);
  if (!latest) return { name, report: null, note: run.outline.error ?? run.outline.issues[0] ?? 'the run stored no story' };
  const parsed = parseStoryboardSpec(latest.outline);
  try {
    const script = parseScript(latest.script);
    const report = varietyReport(compileScript(script), { script, ...(parsed.ok ? { spec: parsed.spec } : {}) });
    return { name, report, detail };
  } catch (error) {
    return { name, report: null, note: `does not play: ${error instanceof Error ? error.message : String(error)}` };
  }
}

/** A demo by id, or a script file `scripts/<id>.script.json`. */
async function demoRow(id: string, detail: boolean): Promise<VarietyRow> {
  try {
    if (id in DEMO_STORIES) return { name: id, report: varietyReport(DEMO_STORIES[id as FixtureId].build()), detail };
    const file = await readJson<unknown>(join(HERE, `${id}.script.json`));
    if (!file) return { name: id, report: null, note: 'no demo and no script with this name' };
    const script = parseScript(file);
    return { name: id, report: varietyReport(compileScript(script), { script }), detail };
  } catch (error) {
    return { name: id, report: null, note: `does not play: ${error instanceof Error ? error.message : String(error)}` };
  }
}

/** How varied the stories of a set of runs, or of demos, are. */
async function variety(options: Options): Promise<void> {
  if (options.demos !== null) {
    const ids = options.demos === 'all' ? Object.keys(DEMO_STORIES) : options.demos.split(',').map((id) => id.trim()).filter((id) => id !== '');
    console.log(varietyTable(await Promise.all(ids.map((id) => demoRow(id, options.detail)))));
    return;
  }
  if (!RUN_NAME.test(options.set)) throw new Error(`"${options.set}" is not the name of a set`);
  const runs = ((await listRuns(options.set)) as TestRun[]).filter((run) => !run.archived);
  if (runs.length === 0) throw new Error(`No runs in ${options.set}`);
  console.log(`${options.set}\n\n${varietyTable(runs.map((run) => runRow(run, options.detail)))}`);
}

function parseArgs(argv: string[]): { positional: string[]; options: Options } {
  const positional: string[] = [];
  const flags = new Map<string, string>();
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? '';
    if (arg.startsWith('--')) {
      const name = arg.slice(2);
      if (SWITCHES.has(name)) flags.set(name, 'true');
      else {
        flags.set(name, argv[index + 1] ?? '');
        index += 1;
      }
    } else positional.push(arg);
  }
  const options: Options = {
    provider: (flags.get('provider') ?? 'openai') as ProviderId,
    model: flags.get('model') ?? null,
    set: flags.get('set') ?? DEFAULT_SET,
    casesFile: flags.get('cases') ?? join(HERE, 'briefs', 'cases.json'),
    host: new URL(flags.get('host') ?? 'http://localhost:3001'),
    recompile: flags.has('recompile'),
    demos: flags.get('demos') ?? null,
    detail: flags.has('detail'),
  };
  return { positional, options };
}

/** Stops before any model call when the server runs other code than the files on disk. */
async function assertServerIsCurrent(options: Options): Promise<void> {
  const { status, data } = await callJson(options.host, 'GET', '/api/spec-agent');
  const theirs = status === 200 ? (data as { fingerprint?: string }).fingerprint : undefined;
  const ours = await specFingerprint();
  if (theirs !== ours) throw new Error(`The server at ${options.host.origin} runs other code than this checkout (${theirs ?? `status ${status}`}, here ${ours}). Restart it; no model was called.`);
}

async function main(): Promise<void> {
  const { positional, options } = parseArgs(process.argv.slice(2));
  const [command, target, notesPath] = positional;
  if (command === 'report') return report(options.set);
  if (command === 'variety') return variety(options);
  if (!command || !target || !['draft', 'revise', 'show', 'measure'].includes(command)) {
    throw new Error('Usage: run-briefs draft <caseId|all> | revise <caseId> <notes.json> | show <caseId> | measure <caseId|all> --set <set> [--recompile] | report --set <set> | variety --set <set> [--detail] | variety --demos <all|id,id,...> [--detail]');
  }
  if (command === 'measure') return measureCases(options, target);
  const cases = await readJson<BriefCase[]>(options.casesFile);
  if (!cases) throw new Error(`Cannot read the cases from ${options.casesFile}`);
  const chosen = target === 'all' ? cases : cases.filter((item) => item.id === target);
  if (chosen.length === 0) throw new Error(`No case "${target}" in ${options.casesFile}`);
  if (command !== 'show') await assertServerIsCurrent(options);
  for (const item of chosen) {
    if (command === 'draft') await draft(options, item);
    else if (command === 'revise') {
      if (!notesPath) throw new Error('revise needs a notes.json path');
      await revise(options, item, notesPath);
    } else await show(options, item.id);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
