/**
 * The Storyboard studio test round (SB P6): six business stories, each made as a storyboard (`key-frames`), as an
 * animated draft (`animated`), updated once with notes (`update`), and both versions judged, on the running story dev
 * server, under a spending guard. Plan: docs/product-modules/story/plans/storyboard-studio/P6-test-round.md.
 *
 *   pnpm --filter @visual-flow/story storyboard-round --dry-run [--brief scripts/briefs/storyboard-round1.json] [--spent <usd>] [--host http://localhost:3001]
 *   pnpm --filter @visual-flow/story storyboard-round --run <stamp> [--host …]
 *   pnpm --filter @visual-flow/story storyboard-round --summary <stamp>
 *
 * `--dry-run` makes no paid call: it creates one storyboard per story (kept: the paid run goes on with them), writes
 * its scenes and model, reads its estimate and asks both prompts with `run: 'prompt'`; then `round.json` with an empty
 * ledger. `--run <stamp>` runs the steps of each story in order, story by story, and skips what the ledger has as done. `--summary`
 * rebuilds `summary.json` and `summary.md` from the folder, with no request.
 *
 * The brief may also say (RS P4.7): a `name` for the storyboards, and per story a `format` (shape and usual layout), a
 * `staging` per scene, the `steps` to run (default all) and a `key`, so one script can run several times. The key, by
 * default the `id`, names the story's folder, state and ledger entries (`<story>` below).
 *
 * Folder: `apps/story/test-runs/storyboard-round/<stamp>/` (git-ignored): `round.json` (state and ledger),
 * `<story>/prompts.json`, `<story>/<step>.json` (the route's whole answer), `<story>/judge-*`/ (stills, `judge.json`),
 * `summary.json`, `summary.md`.
 *
 * The guard: every paid call is one ledger entry. It is written as `reserved` before the call starts and replaced by its
 * outcome after, so a call that was killed still counts its reserve. The cap is that of one folder: when it must hold for
 * several rounds together, give `--dry-run` what the earlier ones spent: `--spent 1.25`, the total of the last
 * round's summary, which already includes the rounds before it. Make a dry run only when that round is finished; after a
 * killed run, make its summary first (`--summary <stamp>`). Before each call, the runner checks
 * spent + reserve(step) ≤ cap (the brief's cap, USD 3); when not, the step is `skipped-budget`. Reserves (USD):
 * key-frames 0.60, animated 0.60, update 0.35, judge-key-frames 0.12, judge-animated 0.12 (`STEP_RESERVE_USD`). Any
 * non-200 answer of a paid call is an `error` entry and stops the run (exit 1). One run at a time: `round.lock`.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Browser } from 'puppeteer-core';
import { z } from 'zod';
import { splitSegments, type Project } from '@visual-flow/story-core';
import { judgeAnswerSchema } from '../src/lib/judge-types';
import {
  agentAnswerSchema,
  faultCounts,
  hintRows,
  judgeRow,
  keyFramesBasis,
  keyVisualRow,
  recurrence,
  roundTables,
  runRow,
  sheetOf,
  updateRow,
  type AgentAnswer,
  type StoryRows,
} from '../src/lib/server/storyboard-round-report';
import {
  chooseUpdateTargets,
  earlierEntry,
  isDone,
  mayRun,
  roundBriefSchema,
  roundNotes,
  roundScript,
  roundStateSchema,
  segmentIndex,
  settled,
  spentOf,
  withReserved,
  type LedgerEntry,
  type LedgerOutcome,
  type RoundBrief,
  type RoundState,
  type RoundStep,
  type RoundStory,
  type UpdateNotes,
  type RoundStoryState,
  type UpdateTargets,
} from '../src/lib/server/storyboard-round';
import { estimateAnswerSchema, type EstimateAnswer } from '../src/lib/storyboard-estimate';
import { storyboardDocSchema, type StoryboardDoc, type StoryboardScene } from '../src/lib/storyboard-doc';
import { scenesFromScript, storyboardPlan } from '../src/lib/storyboard-scenes';
import { judgeVersion, openBrowser } from './round-judge';
import { parseFlags, postJson, writeNew } from './run-http';

const STORY_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROUNDS_DIR = join(STORY_DIR, 'test-runs', 'storyboard-round');
const DEFAULT_BRIEF = 'scripts/briefs/storyboard-round1.json';
const DEFAULT_HOST = 'http://localhost:3001';
const STAMP = /^[0-9TZ.-]+$/;
const USAGE = 'Usage: storyboard-round --dry-run [--brief <file>] [--spent <usd>] [--host <url>]  |  --run <stamp> [--host <url>]  |  --summary <stamp>. <usd> is the total of the last round\'s summary.';
const NO_DETAIL = 'no message';

type Options = { kind: 'dry-run'; brief: string; host: string; spent: number } | { kind: 'run'; stamp: string; host: string | null } | { kind: 'summary'; stamp: string };

function parseOptions(argv: readonly string[]): Options {
  const { values, on } = parseFlags(argv, ['dry-run'], ['run', 'summary', 'brief', 'spent', 'host']);
  const run = values.get('run');
  const summary = values.get('summary');
  const chosen = [on.has('dry-run'), run !== undefined, summary !== undefined].filter(Boolean).length;
  if (chosen !== 1) throw new Error(USAGE);
  const host = values.get('host')?.replace(/\/$/, '') ?? null;
  const spent = Number(values.get('spent') ?? '0');
  if (!Number.isFinite(spent) || spent < 0 || values.get('spent')?.trim() === '') throw new Error(`Not an amount in USD: "${values.get('spent')}". ${USAGE}`);
  if (values.has('spent') && !on.has('dry-run')) throw new Error(`--spent goes with --dry-run: the round keeps it. ${USAGE}`);
  if (on.has('dry-run')) return { kind: 'dry-run', spent, brief: values.get('brief') ?? DEFAULT_BRIEF, host: host ?? DEFAULT_HOST };
  const stamp = run ?? summary ?? '';
  if (!STAMP.test(stamp)) throw new Error(`Not a stamp: "${stamp}". ${USAGE}`);
  return run !== undefined ? { kind: 'run', stamp, host } : { kind: 'summary', stamp };
}

// ——— Requests ———

/** What an error response says the run cost; null when it does not. */
const errorCostOf = (data: unknown): number | null => (typeof data === 'object' && data !== null && 'costUsd' in data && typeof data.costUsd === 'number' ? data.costUsd : null);
const errorOf = (data: unknown): string => (typeof data === 'object' && data !== null && 'error' in data ? String(data.error) : NO_DETAIL);

/** GET and PUT (short calls) with fetch. */
async function sendJson(host: URL, method: 'GET' | 'PUT', path: string, body?: unknown): Promise<{ status: number; data: unknown }> {
  const init: RequestInit = body === undefined ? { method, cache: 'no-store' } : { method, cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  const response = await fetch(new URL(path, host), init);
  const data: unknown = await response.json().catch(() => ({ error: `${path} answered ${response.status} without JSON` }));
  return { status: response.status, data };
}

/** The data of a free call that must succeed, read by `schema`; throws with the server's error otherwise. */
function needOk<T>(what: string, result: { status: number; data: unknown }, schema: z.ZodType<T>): T {
  if (result.status < 200 || result.status >= 300) throw new Error(`${what}: the server answered ${result.status}: ${errorOf(result.data)}`);
  const read = schema.safeParse(result.data);
  if (!read.success) throw new Error(`${what}: the answer does not read.`);
  return read.data;
}

const exampleAnswer = z.looseObject({ example: z.looseObject({ text: z.string() }) });
const docAnswer = z.looseObject({ doc: storyboardDocSchema });
const promptAnswer = z.looseObject({ system: z.string(), user: z.string(), guideVersion: z.string(), update: z.string().optional() });
type PromptAnswer = z.output<typeof promptAnswer>;

async function readDoc(host: URL, storyboardId: string): Promise<StoryboardDoc> {
  return needOk(`GET storyboard ${storyboardId}`, await sendJson(host, 'GET', `/api/storyboards/${storyboardId}`), docAnswer).doc;
}

/** A free prompt request (`run: 'prompt'`): never reaches a model. */
async function askPrompt(host: URL, body: { mode: 'key-frames' | 'animated' | 'update'; storyboardId: string; basedOn?: string }): Promise<PromptAnswer> {
  return needOk(`The ${body.mode} prompt of ${body.storyboardId}`, await postJson(host, '/api/storyboard-agent', { ...body, run: 'prompt' }), promptAnswer);
}

// ——— Files ———

const roundDir = (stamp: string): string => join(ROUNDS_DIR, stamp);
const writeJson = (file: string, value: unknown): Promise<void> => writeFile(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');

/** The parsed JSON of a file, or null when there is none. */
async function readJsonFile(file: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as unknown;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

async function readState(dir: string): Promise<RoundState> {
  const value = await readJsonFile(join(dir, 'round.json'));
  if (value === null) throw new Error(`No round.json in ${dir}: run --dry-run first.`);
  return roundStateSchema.parse(value);
}

async function readBrief(briefFile: string): Promise<RoundBrief> {
  return roundBriefSchema.parse(JSON.parse(await readFile(resolve(STORY_DIR, briefFile), 'utf8')));
}

const sameList = (left: readonly string[], right: readonly string[]): boolean => left.length === right.length && left.every((item, index) => item === right[index]);

// ——— Dry run ———

interface PromptRecord {
  guideVersion: string;
  systemChars: number;
  userChars: number;
  user: string;
}

const promptRecord = (answer: PromptAnswer): PromptRecord => ({ guideVersion: answer.guideVersion, systemChars: answer.system.length, userChars: answer.user.length, user: answer.user });

/** The scenes of a story with their layouts, and the segment of its frame note (0 without one); throws on a plan problem or a change of the words. */
async function storyScenes(host: URL, story: RoundStory): Promise<{ scenes: StoryboardScene[]; segments: string[]; frameNoteSegment: number }> {
  const { text } = needOk(`The example ${story.id}`, await sendJson(host, 'GET', `/api/storyboard-examples/${story.id}`), exampleAnswer).example;
  const scenes = scenesFromScript(roundScript(text, story.scenes)).map((scene, index) => {
    const staging = story.scenes?.[index]?.staging;
    return staging === undefined ? scene : { ...scene, staging };
  });
  const plan = storyboardPlan(scenes);
  if (plan.problems.length > 0) throw new Error(`${story.key}: ${plan.problems.join(' ')}`);
  // `splitSegments` reads scene lines as white space: the words without them.
  if (!sameList(plan.segments, splitSegments(text).map(({ text: spoken }) => spoken))) throw new Error(`The scenes of ${story.key} change its words.`);
  if (story.frameNote === undefined) return { scenes, segments: plan.segments, frameNoteSegment: 0 };
  const frameNoteSegment = segmentIndex(plan.segments, story.frameNote.segmentStartsWith);
  if (frameNoteSegment === 0) throw new Error(`The frame note of ${story.key} names no single segment.`);
  return { scenes, segments: plan.segments, frameNoteSegment };
}

/** A new storyboard with the story's scenes and format, and the brief's model. */
async function createStoryboard(host: URL, story: RoundStory, brief: RoundBrief, scenes: StoryboardScene[]): Promise<StoryboardDoc> {
  const name = `${brief.name} · ${story.key}`;
  const { doc } = needOk(`POST storyboard ${story.key}`, await postJson(host, '/api/storyboards', { name }), docAnswer);
  const edit = { name, settings: { ...doc.settings, model: brief.model, format: story.format }, scenes, notes: [], approvals: [] };
  return needOk(`PUT storyboard ${doc.id}`, await sendJson(host, 'PUT', `/api/storyboards/${doc.id}`, edit), docAnswer).doc;
}

interface Prepared {
  state: RoundStoryState;
  estimate: EstimateAnswer;
  prompts: { 'key-frames': PromptRecord; animated: PromptRecord };
}

/** Steps 1 to 4 of the dry run for one story. */
async function prepareStory(host: URL, story: RoundStory, brief: RoundBrief, dir: string): Promise<Prepared> {
  const { scenes, segments, frameNoteSegment } = await storyScenes(host, story);
  const doc = await createStoryboard(host, story, brief, scenes);
  const estimate = needOk(`The estimate of ${doc.id}`, await sendJson(host, 'GET', `/api/storyboards/${doc.id}/estimate`), estimateAnswerSchema);
  if (estimate.problem !== null) throw new Error(`${story.key}: ${estimate.problem}`);
  const prompts = {
    'key-frames': promptRecord(await askPrompt(host, { mode: 'key-frames', storyboardId: doc.id })),
    animated: promptRecord(await askPrompt(host, { mode: 'animated', storyboardId: doc.id })),
  };
  await mkdir(join(dir, story.key));
  await writeJson(join(dir, story.key, 'prompts.json'), prompts);
  const state: RoundStoryState = { storyboardId: doc.id, segments, scenes: scenes.length, frameNoteSegment, estimate, versions: {} };
  return { state, estimate, prompts };
}

const spanText = (span: { one: number; most: number } | null | undefined, unit: 'usd' | 's'): string => {
  if (span === null || span === undefined) return '—';
  return unit === 'usd' ? `$${span.one.toFixed(3)} / $${span.most.toFixed(3)}` : `${span.one} s / ${span.most} s`;
};

function dryRunRow(key: string, prepared: Prepared): string {
  const { state, estimate, prompts } = prepared;
  const animated = estimate.estimates?.animated;
  const keyFrames = estimate.estimates?.['key-frames'];
  const chars = (record: PromptRecord): string => `${record.systemChars} + ${record.userChars}`;
  const noted = state.frameNoteSegment === 0 ? '—' : `s${state.frameNoteSegment}`;
  return `| ${key} | ${state.scenes} | ${state.segments.length} | ${noted} | ${chars(prompts['key-frames'])} | ${chars(prompts.animated)} | ${keyFrames?.basis ?? '—'} | ${animated?.basis ?? '—'} · ${spanText(animated?.costUsd, 'usd')} · ${spanText(animated?.seconds, 's')} |`;
}

async function dryRun(options: Extract<Options, { kind: 'dry-run' }>): Promise<number> {
  const brief = await readBrief(options.brief);
  const host = new URL(options.host);
  const stamp = new Date().toISOString().replace(/:/g, '-');
  const dir = roundDir(stamp);
  await mkdir(ROUNDS_DIR, { recursive: true });
  await mkdir(dir);
  const stories: Record<string, RoundStoryState> = {};
  const rows: string[] = [];
  for (const story of brief.stories) {
    const prepared = await prepareStory(host, story, brief, dir);
    stories[story.key] = prepared.state;
    rows.push(dryRunRow(story.key, prepared));
    console.log(`${story.key}: storyboard ${prepared.state.storyboardId}`);
  }
  const createdAt = new Date().toISOString();
  const ledger = options.spent === 0 ? [] : [earlierEntry(options.spent, createdAt)];
  const state: RoundState = { schema: 1, stamp, briefFile: options.brief, cap: brief.cap, host: options.host, createdAt, stories, ledger };
  await writeJson(join(dir, 'round.json'), state);
  console.log(['', '| Story | Scenes | Segments | Frame note | Key-frames prompt chars | Animated prompt chars | Key-frames estimate | Animated estimate (one / most) |', '|---|---|---|---|---|---|---|---|', ...rows].join('\n'));
  console.log(`\nSpent before this round: $${options.spent.toFixed(2)} of $${brief.cap.toFixed(2)}.`);
  console.log(`Dry run done. Read ${dir}/<story>/prompts.json, then: storyboard-round --run ${stamp}`);
  return 0;
}

// ——— Run ———

/** A run in progress: its folder, host and brief, and its state (replaced, never changed in place). */
interface Round {
  dir: string;
  host: URL;
  brief: RoundBrief;
  state: RoundState;
  browser: Browser | null;
}

interface EntryFields {
  outcome: LedgerOutcome;
  costUsd: number | null;
  seconds: number;
  answers: number;
  file?: string;
  detail?: string;
}

/** Writes the ledger entry of a paid call before it starts, so that a killed run still counts it. */
async function reserve(round: Round, story: string, step: RoundStep): Promise<void> {
  round.state = { ...round.state, ledger: withReserved(round.state.ledger, story, step, new Date().toISOString()) };
  await writeJson(join(round.dir, 'round.json'), round.state);
}

/** Keeps the outcome of a step in the ledger (and the story's new fields), writes `round.json` at once and prints the line. */
async function record(round: Round, story: string, step: RoundStep, fields: EntryFields, patch: Partial<RoundStoryState> = {}): Promise<LedgerOutcome> {
  const { answers, ...rest } = fields;
  const entry: LedgerEntry = { story, step, at: new Date().toISOString(), ...rest };
  const before = round.state.stories[story];
  if (before === undefined) throw new Error(`round.json has no story ${story}.`);
  const stories = { ...round.state.stories, [story]: { ...before, ...patch, versions: { ...before.versions, ...patch.versions } } };
  round.state = { ...round.state, stories, ledger: settled(round.state.ledger, entry) };
  await writeJson(join(round.dir, 'round.json'), round.state);
  const cost = fields.costUsd === null ? '?' : fields.costUsd.toFixed(4);
  const detail = fields.detail === undefined ? '' : ` (${fields.detail})`;
  console.log(`${story} ${step}: ${fields.outcome}${detail} · ${answers} answers · ${fields.seconds} s · $${cost} (total $${spentOf(round.state.ledger).toFixed(4)} of $${round.state.cap})`);
  return fields.outcome;
}

const skipped = (outcome: 'skipped-budget' | 'skipped-missing', detail?: string): EntryFields => ({ outcome, costUsd: 0, seconds: 0, answers: 0, ...(detail === undefined ? {} : { detail }) });

/** A paid POST; a network failure reads as status 0 (an error entry, the run stops). */
async function paidPost(host: URL, path: string, body: unknown): Promise<{ status: number; data: unknown; seconds: number }> {
  const started = Date.now();
  try {
    const { status, data } = await postJson<{ error?: string }>(host, path, body);
    return { status, data, seconds: Math.round((Date.now() - started) / 100) / 10 };
  } catch (error) {
    return { status: 0, data: { error: error instanceof Error ? error.message : String(error) }, seconds: Math.round((Date.now() - started) / 100) / 10 };
  }
}

/** Keeps a route answer and records it: `kept` with its version, `not-kept`, or `error` (the run stops). */
async function finishAgentCall(round: Round, story: string, step: 'key-frames' | 'animated' | 'update', call: { status: number; data: unknown; seconds: number }, patch: Partial<RoundStoryState> = {}): Promise<LedgerOutcome> {
  if (call.status !== 200) {
    const file = `${story}/${step}.error.json`;
    await writeJson(join(round.dir, file), call.data);
    return record(round, story, step, { outcome: 'error', costUsd: errorCostOf(call.data), seconds: call.seconds, answers: 0, file, detail: `${call.status}: ${errorOf(call.data)}` }, patch);
  }
  const file = `${story}/${step}.json`;
  await writeJson(join(round.dir, file), call.data);
  const read = agentAnswerSchema.safeParse(call.data);
  if (!read.success) return record(round, story, step, { outcome: 'error', costUsd: null, seconds: call.seconds, answers: 0, file, detail: 'The answer does not read.' }, patch);
  const answer = read.data;
  const versionId = answer.saved?.version.id;
  const fields: EntryFields = { outcome: versionId === undefined ? 'not-kept' : 'kept', costUsd: answer.costUsd, seconds: answer.seconds, answers: answer.attempts.length, file };
  return record(round, story, step, fields, { ...patch, versions: versionId === undefined ? {} : { [step]: versionId } });
}

async function createStep(round: Round, story: string, step: 'key-frames' | 'animated', storyboardId: string): Promise<LedgerOutcome> {
  await reserve(round, story, step);
  const call = await paidPost(round.host, '/api/storyboard-agent', { mode: step, storyboardId });
  return finishAgentCall(round, story, step, call);
}

async function readAnswer(dir: string, story: string, step: 'key-frames' | 'animated' | 'update'): Promise<AgentAnswer | null> {
  const read = agentAnswerSchema.safeParse(await readJsonFile(join(dir, story, `${step}.json`)));
  return read.success ? read.data : null;
}

/** Writes the round's notes and approval on the base version (free: GET and PUT). */
async function writeNotes(round: Round, notes: UpdateNotes, storyboardId: string, targets: UpdateTargets): Promise<void> {
  const doc = await readDoc(round.host, storyboardId);
  const edit = { name: doc.name, settings: doc.settings, scenes: doc.scenes, ...roundNotes(doc, targets, notes, new Date()) };
  needOk(`PUT notes of ${storyboardId}`, await sendJson(round.host, 'PUT', `/api/storyboards/${storyboardId}`, edit), docAnswer);
}

/** Asks the update's prompt (free) and adds it to `prompts.json`. */
async function keepUpdatePrompt(round: Round, story: string, storyboardId: string, basedOn: string): Promise<void> {
  const answer = await askPrompt(round.host, { mode: 'update', storyboardId, basedOn });
  const file = join(round.dir, story, 'prompts.json');
  const prompts = (await readJsonFile(file)) ?? {};
  await writeJson(file, { ...(typeof prompts === 'object' ? prompts : {}), update: { ...promptRecord(answer), update: answer.update ?? '' } });
}

async function updateStep(round: Round, story: RoundStory, storyState: RoundStoryState, basedOn: string): Promise<LedgerOutcome> {
  const { key, frameNote, keyVisualNote } = story;
  if (frameNote === undefined || keyVisualNote === undefined) throw new Error(`The brief has no notes for the update of ${key}.`);
  const sheet = sheetOf((await readAnswer(round.dir, key, 'key-frames'))?.sheet);
  if (sheet === null) return record(round, key, 'update', skipped('skipped-missing', 'The storyboard answer has no sheet.'));
  const targets = chooseUpdateTargets(sheet, basedOn, storyState.frameNoteSegment);
  if ('problem' in targets) return record(round, key, 'update', skipped('skipped-missing', targets.problem));
  await writeNotes(round, { frameNote, keyVisualNote }, storyState.storyboardId, targets);
  await keepUpdatePrompt(round, key, storyState.storyboardId, basedOn);
  await reserve(round, key, 'update');
  const call = await paidPost(round.host, '/api/storyboard-agent', { mode: 'update', storyboardId: storyState.storyboardId, basedOn });
  return finishAgentCall(round, key, 'update', call, { targets });
}

const judgeResponse = z.looseObject({ answer: judgeAnswerSchema, provider: z.string(), model: z.string(), costUsd: z.number().nullable(), seconds: z.number(), calls: z.number() });

async function judgeStep(round: Round, story: string, step: 'judge-key-frames' | 'judge-animated', storyboardId: string, versionId: string): Promise<LedgerOutcome> {
  round.browser ??= await openBrowser();
  const folder = `${story}/${step}`;
  await mkdir(join(round.dir, folder), { recursive: true });
  await reserve(round, story, step);
  const started = Date.now();
  const { provider, model } = round.brief.judge;
  const judged = await judgeVersion({ browser: round.browser, host: round.host, storyboardId, versionId, provider, model, dir: join(round.dir, folder) });
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  const read = judged.status === 200 ? judgeResponse.safeParse(judged.data) : null;
  if (read === null || !read.success) {
    const detail = judged.status === 200 ? 'The judge answer does not read.' : `${judged.status}: ${errorOf(judged.data)}`;
    await writeJson(join(round.dir, folder, 'judge.error.json'), judged.data);
    return record(round, story, step, { outcome: 'error', costUsd: null, seconds, answers: 0, file: `${folder}/judge.error.json`, detail });
  }
  const result = read.data;
  const file = `${folder}/judge.json`;
  await writeJson(join(round.dir, file), { answer: result.answer, provider: result.provider, model: result.model, costUsd: result.costUsd, seconds: result.seconds, calls: result.calls, stills: judged.stills });
  return record(round, story, step, { outcome: 'kept', costUsd: result.costUsd, seconds: result.seconds, answers: result.calls, file });
}

/** The version a step needs, or null when the step needs none; undefined when it is missing. */
function neededVersion(storyState: RoundStoryState, step: RoundStep): string | null | undefined {
  if (step === 'update' || step === 'judge-key-frames') return storyState.versions['key-frames'];
  if (step === 'judge-animated') return storyState.versions.animated;
  return null;
}

async function runStep(round: Round, story: RoundStory, step: RoundStep): Promise<LedgerOutcome> {
  const storyState = round.state.stories[story.key];
  if (storyState === undefined) throw new Error(`round.json has no story ${story.key}.`);
  const version = neededVersion(storyState, step);
  if (version === undefined) return record(round, story.key, step, skipped('skipped-missing', 'The version it needs was not kept.'));
  if (!mayRun(round.state.ledger, step, round.state.cap)) return record(round, story.key, step, skipped('skipped-budget'));
  const { storyboardId } = storyState;
  if (step === 'key-frames' || step === 'animated') return createStep(round, story.key, step, storyboardId);
  if (version === null) throw new Error(`The step ${step} needs a version.`);
  if (step === 'update') return updateStep(round, story, storyState, version);
  return judgeStep(round, story.key, step, storyboardId, version);
}

/** Every step of the brief not done, story by story; 1 at the first error. */
async function runSteps(round: Round): Promise<number> {
  for (const story of round.brief.stories) {
    for (const step of story.steps) {
      if (isDone(round.state.ledger, story.key, step)) continue;
      if ((await runStep(round, story, step)) === 'error') return 1;
    }
  }
  return 0;
}

async function takeLock(dir: string, stamp: string): Promise<string> {
  const lock = join(dir, 'round.lock');
  if (!(await writeNew(lock, new Date().toISOString()))) throw new Error(`Another run of ${stamp} is going (round.lock). Remove the file by hand if none is.`);
  return lock;
}

async function runRound(options: Extract<Options, { kind: 'run' }>): Promise<number> {
  const dir = roundDir(options.stamp);
  const state = await readState(dir);
  const brief = await readBrief(state.briefFile);
  const lock = await takeLock(dir, options.stamp);
  const round: Round = { dir, host: new URL(options.host ?? state.host), brief, state, browser: null };
  let code = 1;
  try {
    code = await runSteps(round);
  } finally {
    await round.browser?.close();
    await rm(lock, { force: true });
    const summary = await writeSummary(dir, round.state);
    console.log(`\n${summary.runs}\n\n${summary.basis}`);
  }
  if (code !== 0) console.log(`Stopped by an error: see the ledger in ${join(dir, 'round.json')}. Do not run again without the lead's word.`);
  return code;
}

// ——— Summary ———

const isProject = (value: unknown): value is Project => typeof value === 'object' && value !== null && 'story' in value;
const EMPTY_KEY_VISUALS = { keyFrames: 0, keyVisuals: 0, medianFrames: null, sizeSpread: null } as const;

async function storyRows(dir: string, id: string, storyState: RoundStoryState): Promise<{ rows: StoryRows; answers: AgentAnswer[] }> {
  const keyFramesAnswer = await readAnswer(dir, id, 'key-frames');
  const animatedAnswer = await readAnswer(dir, id, 'animated');
  const updateAnswer = await readAnswer(dir, id, 'update');
  const sheet = sheetOf(keyFramesAnswer?.sheet);
  const shown = isProject(keyFramesAnswer?.project) ? keyFramesAnswer.project : null;
  const drafted = isProject(animatedAnswer?.project) ? animatedAnswer.project : null;
  const keyFrames =
    keyFramesAnswer === null ? null : { ...runRow(keyFramesAnswer), ...(shown !== null && sheet !== null ? keyVisualRow(shown, sheet) : EMPTY_KEY_VISUALS), recurrence: shown === null ? null : recurrence(shown) };
  const rows: StoryRows = {
    id,
    segments: storyState.segments.length,
    scenes: storyState.scenes,
    keyFrames,
    animated: animatedAnswer === null ? null : { ...runRow(animatedAnswer), recurrence: drafted === null ? null : recurrence(drafted) },
    update: updateAnswer === null || storyState.targets === undefined ? null : updateRow(updateAnswer, storyState.targets),
    judgeKeyFrames: judgeRow(await readJsonFile(join(dir, id, 'judge-key-frames', 'judge.json'))),
    judgeAnimated: judgeRow(await readJsonFile(join(dir, id, 'judge-animated', 'judge.json'))),
    hints: sheet === null ? [] : hintRows(sheet),
  };
  const answers = [keyFramesAnswer, animatedAnswer, updateAnswer].flatMap((answer) => (answer === null ? [] : [answer]));
  return { rows, answers };
}

/** Writes `summary.json` and `summary.md` from the folder; the `### Runs` table and the basis line for the console. */
async function writeSummary(dir: string, state: RoundState): Promise<{ runs: string; basis: string }> {
  const rows: StoryRows[] = [];
  const faults: string[] = [];
  const basisRuns: Array<{ usage: AgentAnswer['usage']; seconds: number; segments: number }> = [];
  for (const [id, storyState] of Object.entries(state.stories)) {
    const read = await storyRows(dir, id, storyState);
    rows.push(read.rows);
    read.answers.forEach((answer) => answer.attempts.forEach((attempt) => faults.push(...attempt.faults)));
    const keyFrames = await readAnswer(dir, id, 'key-frames');
    if (keyFrames !== null) basisRuns.push({ usage: keyFrames.usage, seconds: keyFrames.seconds, segments: storyState.segments.length });
  }
  const counted = faultCounts(faults);
  const markdown = roundTables(state, rows, counted);
  await writeJson(join(dir, 'summary.json'), { stamp: state.stamp, rows, faults: counted, keyFramesBasis: keyFramesBasis(basisRuns) });
  await writeFile(join(dir, 'summary.md'), markdown, 'utf8');
  const sections = markdown.split('\n\n### ');
  const basis = markdown.split('\n').find((text) => text.startsWith('Key-frames basis:')) ?? '';
  return { runs: sections[0] ?? '', basis };
}

async function summarize(stamp: string): Promise<number> {
  const dir = roundDir(stamp);
  const summary = await writeSummary(dir, await readState(dir));
  console.log(`${summary.runs}\n\n${summary.basis}\n\nSummary kept in ${join(dir, 'summary.md')}`);
  return 0;
}

async function main(): Promise<number> {
  const options = parseOptions(process.argv.slice(2));
  if (options.kind === 'dry-run') return dryRun(options);
  if (options.kind === 'run') return runRound(options);
  return summarize(options.stamp);
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.log(error instanceof Error ? error.message : String(error));
    process.exit(1);
  },
);
