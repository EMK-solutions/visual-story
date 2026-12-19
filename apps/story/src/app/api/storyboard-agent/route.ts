import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { DEFAULT_FONT_ID, FONT_IDS } from '@visual-flow/story-core';
import { guideSettingsField, scenesField, scenesInOrder } from '@/lib/server/agent-fields';
import { chooseModel, modelErrorResponse, modelField, modelReport } from '@/lib/server/agent-model';
import { MAX_ROUNDS, answerRounds, chatRounds, type Rounds } from '@/lib/server/agent-rounds';
import { devOnly } from '@/lib/server/dev-only';
import { DEFAULT_GUIDE_SETTINGS } from '@/lib/server/mixed-guide';
import { ModelError, createChat } from '@/lib/server/models';
import { addVersion, readStoryboard } from '@/lib/server/storyboards';
import {
  AGENT_RUNS,
  ANSWER_SCHEMAS,
  RUN_LIMITS,
  STORYBOARD_MODES,
  checkStoryboardAnswer,
  newVersionOf,
  runFromDoc,
  storyboardPrompt,
  type StoryboardPrompt,
  type StoryboardResult,
  type StoryboardRun,
} from '@/lib/server/storyboard-run';
import { STORYBOARD_ID } from '@/lib/storyboard-doc';

/**
 * The create actions of the Storyboard studio (SB P3.5, ADR-010): `key-frames` (*Create storyboard*) and `animated`
 * (*Animated draft*). The settings and scenes come from a storyboard (`storyboardId`; a finished run is kept as a
 * version) or are given inline (the runner, tests; nothing is kept). Runs as `/api/v3-agent`: `model`, `prompt`, `answers`.
 */

const body = z.strictObject({
  mode: z.enum(STORYBOARD_MODES),
  run: z.enum(AGENT_RUNS).default('model'),
  storyboardId: z.string().regex(STORYBOARD_ID).optional(),
  segments: z.array(z.string().trim().min(1).max(RUN_LIMITS.segmentChars)).min(1).max(RUN_LIMITS.segments).optional(),
  scenes: scenesField,
  style: z.string().trim().min(1).max(400).optional(),
  guide: guideSettingsField,
  font: z.enum(FONT_IDS).optional(),
  /** Wins over the storyboard's model. */
  model: modelField,
  /** Only and always with run `answers`: the answers of the rounds so far, in order. */
  answers: z.array(z.string().min(2).max(400000)).min(1).max(MAX_ROUNDS).optional(),
  /** Only and always with run `answers`: the model that wrote them. */
  source: z.string().trim().min(1).max(80).optional(),
});
type Body = z.infer<typeof body>;

/** What a run reports about the model call. */
interface CallReport {
  provider: string;
  model: string;
  usage: unknown;
  costUsd: number | null;
  seconds: number;
  isAgent: boolean;
}

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const GUIDE_ERROR = 'The guide could not be loaded.';

/** GET: no model call; says only that the route is there. */
export async function GET() {
  const blocked = devOnly();
  return blocked ?? NextResponse.json({ ok: true, modes: STORYBOARD_MODES, runs: AGENT_RUNS });
}

/** The fault of a body's shape that the schema cannot say, or null. */
function shapeError(data: Body): string | null {
  const hasId = data.storyboardId !== undefined;
  if (hasId === (data.segments !== undefined)) return 'Send a storyboardId or segments, one of the two.';
  const hasSettings = data.scenes !== undefined || data.style !== undefined || data.guide !== undefined || data.font !== undefined;
  if (hasId && hasSettings) return 'With a storyboardId, the settings and scenes come from the storyboard: send no scenes, style, guide or font.';
  const isAnswers = data.run === 'answers';
  if (isAnswers !== (data.answers !== undefined) || isAnswers !== (data.source !== undefined)) return 'Run "answers" takes "answers" and "source"; the other runs take neither.';
  if (data.segments !== undefined && !scenesInOrder(data.scenes ?? [], data.segments.length)) return 'The scenes must take the segments in order, from the first to the last.';
  return null;
}

/** The run of a request: from its storyboard, or from the settings it gives. */
async function runOf(data: Body): Promise<StoryboardRun | NextResponse> {
  if (data.storyboardId === undefined) {
    const guide = { ...DEFAULT_GUIDE_SETTINGS, ...data.guide };
    const { mode, segments = [], scenes = [], style, model } = data;
    return { mode, segments, scenes, ...(style !== undefined ? { style } : {}), guide, font: data.font ?? DEFAULT_FONT_ID, theme: guide.theme ?? null, ...(model ? { model } : {}) };
  }
  let doc: Awaited<ReturnType<typeof readStoryboard>>;
  try {
    doc = await readStoryboard(data.storyboardId);
  } catch {
    return fail('The storyboard could not be read.', 500);
  }
  if (doc === null) return fail('No such storyboard.', 404);
  const made = runFromDoc(doc, data.mode);
  if (!made.ok) return fail(made.error, 400);
  return data.model ? { ...made.run, model: data.model } : made.run;
}

/** Keeps the built round as a version of the storyboard; the saved version, or the error response. */
async function save(storyboardId: string, run: StoryboardRun, prompt: StoryboardPrompt, rounds: Rounds<StoryboardResult>, call: CallReport) {
  if (rounds.built === null) return null;
  try {
    const version = newVersionOf({ run, prompt, built: rounds.built, attempts: rounds.attempts, ...call, at: new Date().toISOString() });
    const result = await addVersion(storyboardId, version);
    if (result.kind === 'ok') return result.value;
    if (result.kind === 'missing') return fail('No such storyboard.', 404);
    if (result.kind === 'full') return fail('This storyboard has the most versions it can keep.', 409);
  } catch {
    // The reason stays in the server.
  }
  return fail('The storyboard version could not be saved.', 500);
}

/** The response of a finished or paused run, the version saved when the request named a storyboard and the run may be kept. */
async function respond(data: Body, run: StoryboardRun, prompt: StoryboardPrompt, rounds: Rounds<StoryboardResult> & { done: boolean; next?: string }, call: CallReport) {
  const canSave = data.storyboardId !== undefined && rounds.done && rounds.built !== null;
  const saved = canSave && data.storyboardId !== undefined ? await save(data.storyboardId, run, prompt, rounds, call) : null;
  if (saved instanceof NextResponse) return saved;
  const { built } = rounds;
  return NextResponse.json({
    ok: rounds.ok,
    done: rounds.done,
    mode: run.mode,
    guideVersion: prompt.version,
    attempts: rounds.attempts,
    project: built?.value.project ?? null,
    projectAttempt: built?.round ?? null,
    projectAnswer: built?.answer ?? '',
    answer: rounds.answer,
    sheet: built?.value.sheet ?? null,
    provider: call.provider,
    model: call.model,
    usage: call.usage,
    costUsd: call.costUsd,
    seconds: call.seconds,
    ...(rounds.next !== undefined ? { next: rounds.next } : {}),
    saved,
  });
}

/** Run `answers`: no model call; each answer in order, and the note for the next round when not done. */
function checkAnswers(data: Body, run: StoryboardRun, prompt: StoryboardPrompt, answers: readonly string[], source: string) {
  let rounds: Rounds<StoryboardResult> & { done: boolean; next?: string };
  try {
    rounds = answerRounds(answers, (answer) => checkStoryboardAnswer(run, answer));
  } catch {
    return fail('The storyboard could not be made.', 500);
  }
  return respond(data, run, prompt, rounds, { provider: 'agent', model: source, usage: null, costUsd: null, seconds: 0, isAgent: true });
}

/** Run `model`: up to three answers in one chat, a retry note after each faulty one. */
async function askModel(data: Body, run: StoryboardRun, prompt: StoryboardPrompt) {
  const choice = chooseModel(run.model);
  if (choice instanceof NextResponse) return choice;
  const started = Date.now();
  let rounds: Rounds<StoryboardResult>;
  let report: ReturnType<typeof modelReport>;
  try {
    const { chat, usage } = createChat(choice, ANSWER_SCHEMAS[run.mode]);
    rounds = await chatRounds(chat, prompt.system, prompt.user, (answer) => checkStoryboardAnswer(run, answer));
    report = modelReport(choice, usage, started);
  } catch (error) {
    if (error instanceof ModelError) return modelErrorResponse(error, choice);
    return fail('The storyboard could not be made.', 500);
  }
  return respond(data, run, prompt, { ...rounds, done: true }, { ...report, isAgent: false });
}

/** POST `{ mode, run?, storyboardId | segments, … }`: see the runs above. */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail('Send a mode, and a storyboardId or 1 to 80 segments.', 400);
  const data = parsed.data;
  const error = shapeError(data);
  if (error !== null) return fail(error, 400);
  const run = await runOf(data);
  if (run instanceof NextResponse) return run;
  const prompt = await storyboardPrompt(run).catch(() => null);
  if (prompt === null) return fail(GUIDE_ERROR, 500);
  if (data.run === 'prompt') return NextResponse.json({ ok: true, mode: run.mode, system: prompt.system, user: prompt.user, guideVersion: prompt.version });
  if (data.run === 'answers' && data.answers !== undefined && data.source !== undefined) return checkAnswers(data, run, prompt, data.answers, data.source);
  return askModel(data, run, prompt);
}
