import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { DEFAULT_FONT_ID, FONT_IDS, type ChatMessage } from '@visual-flow/story-core';
import { guideSettingsField, scenesField, scenesInOrder } from '@/lib/server/agent-fields';
import { chooseModel, modelErrorResponse, modelField, modelReport } from '@/lib/server/agent-model';
import { MAX_ROUNDS, answerRounds, chatRoundsFrom, type Built, type Checked, type OnRound, type RetryNote, type RoundReport, type Rounds } from '@/lib/server/agent-rounds';
import { devOnly } from '@/lib/server/dev-only';
import { DEFAULT_GUIDE_SETTINGS } from '@/lib/server/mixed-guide';
import { ModelError, createChat, type ModelChoice } from '@/lib/server/models';
import { streamRun } from '@/lib/server/run-stream';
import { addVersion, readStoryboard, readVersion } from '@/lib/server/storyboards';
import {
  AGENT_RUNS,
  ANSWER_SCHEMAS,
  RUN_LIMITS,
  checkStoryboardAnswer,
  newVersionOf,
  runFromDoc,
  runSettings,
  storyboardPrompt,
  type StoryboardMode,
  type StoryboardPrompt,
  type StoryboardResult,
  type StoryboardRun,
} from '@/lib/server/storyboard-run';
import { checkUpdateAnswer, newUpdateVersionOf, notAppliedOf, planUpdate, stoppedNotApplied, updateMessages, updateRetryNote, updateText, type UpdatePlan, type UpdateResult } from '@/lib/server/storyboard-update';
import { AGENT_MODES, MAX_VERSIONS, STORYBOARD_ID, VERSION_ID, type AgentMode, type NewVersion, type StoryboardDoc } from '@/lib/storyboard-doc';

/**
 * The actions of the Storyboard studio (SB P3.5, P5.4; ADR-010): `key-frames` (*Create storyboard*), `animated`
 * (*Animated draft*) and `update` (*Update storyboard*: the notes of version `basedOn`, its approved and unnoted
 * frames fixed). The settings and scenes come from a storyboard (`storyboardId`; a finished run is kept as a version)
 * or, for a create, are given inline (the runner, tests; nothing is kept). Runs as `/api/v3-agent`: `model`, `prompt`, `answers`.
 * With `stream`, a run `model` answers in lines (`lib/run-lines.ts`): each checked answer as it comes, then the result.
 */

const body = z.strictObject({
  mode: z.enum(AGENT_MODES),
  run: z.enum(AGENT_RUNS).default('model'),
  storyboardId: z.string().regex(STORYBOARD_ID).optional(),
  /** Only and always with mode `update`: the version whose notes are carried out. */
  basedOn: z.string().regex(VERSION_ID).optional(),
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
  /** Only with run `model`: the response comes as lines. An error before the first question is still plain JSON. */
  stream: z.boolean().default(false),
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

type Finished<T> = Rounds<T> & { done: boolean; next?: string };

/** How a run is kept: the storyboard and the version made from its built round. */
interface Keeper<T> {
  storyboardId: string;
  version: (built: Built<T>, attempts: readonly RoundReport[], call: CallReport, at: string) => NewVersion;
}

/** Everything a run of `model` or `answers` needs, for a create or an update. */
interface RunSpec<T extends StoryboardResult> {
  mode: AgentMode;
  prompt: StoryboardPrompt;
  model: StoryboardRun['model'];
  /** The chat's first turns. */
  messages: ChatMessage[];
  /** Whose answer schema the provider gets. */
  schema: AgentMode;
  check: (answer: string) => Checked<T>;
  /** The note after a faulty answer; omitted: `retryNote`. */
  retry?: RetryNote;
  /** Null: nothing is kept (no storyboard). */
  keep: Keeper<T> | null;
  /** The last answer ends the run with nothing kept, even when an earlier round built (an update that changed nothing and said why for every note). */
  isStop?: (answer: string) => boolean;
  /** More fields of the response, or others in place of the usual ones; `answer`: the last answer. */
  extra: (built: Built<T> | null, answer: string) => Record<string, unknown>;
}

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const GUIDE_ERROR = 'The guide could not be loaded.';
const READ_ERROR = 'The storyboard could not be read.';
const RUN_ERROR = 'The storyboard could not be made.';
const UPDATE_SHAPE = 'Send the storyboardId and the version to update ("basedOn").';
const FULL_ERROR = `This storyboard has ${MAX_VERSIONS} versions, the most it can keep, so no new one can be made. Start a new storyboard.`;

/** GET: no model call; says only that the route is there. */
export async function GET() {
  const blocked = devOnly();
  return blocked ?? NextResponse.json({ ok: true, modes: AGENT_MODES, runs: AGENT_RUNS });
}

/** The fault of a body's shape that the schema cannot say, or null. */
function shapeError(data: Body): string | null {
  const hasId = data.storyboardId !== undefined;
  if (data.mode === 'update' && (!hasId || data.basedOn === undefined)) return UPDATE_SHAPE;
  if (data.mode !== 'update' && data.basedOn !== undefined) return 'Only an update takes "basedOn".';
  if (hasId === (data.segments !== undefined)) return 'Send a storyboardId or segments, one of the two.';
  const hasSettings = data.scenes !== undefined || data.style !== undefined || data.guide !== undefined || data.font !== undefined;
  if (hasId && hasSettings) return 'With a storyboardId, the settings and scenes come from the storyboard: send no scenes, style, guide or font.';
  const isAnswers = data.run === 'answers';
  if (isAnswers !== (data.answers !== undefined) || isAnswers !== (data.source !== undefined)) return 'Run "answers" takes "answers" and "source"; the other runs take neither.';
  if (data.stream && data.run !== 'model') return 'Only run "model" takes "stream".';
  if (data.segments !== undefined && !scenesInOrder(data.scenes ?? [], data.segments.length)) return 'The scenes must take the segments in order, from the first to the last.';
  return null;
}

/** The storyboard, or the error response. */
async function docOf(storyboardId: string): Promise<StoryboardDoc | NextResponse> {
  try {
    return (await readStoryboard(storyboardId)) ?? fail('No such storyboard.', 404);
  } catch {
    return fail(READ_ERROR, 500);
  }
}

/** The error response when no version fits any more. Refused here: the store refuses the version only after the model was paid. */
const fullError = (doc: StoryboardDoc, data: Body): NextResponse | null => (data.run === 'model' && doc.versions.length >= MAX_VERSIONS ? fail(FULL_ERROR, 409) : null);

/** The run of a document in a mode, the request's model winning; or the error response. */
function docRun(doc: StoryboardDoc, mode: StoryboardMode, data: Body): StoryboardRun | NextResponse {
  const full = fullError(doc, data);
  if (full !== null) return full;
  const made = runFromDoc(doc, mode);
  if (!made.ok) return fail(made.error, 400);
  return data.model ? { ...made.run, model: data.model } : made.run;
}

/** The run of a create: from its storyboard, or from the settings it gives. */
async function runOf(data: Body, mode: StoryboardMode): Promise<StoryboardRun | NextResponse> {
  if (data.storyboardId === undefined) {
    const guide = { ...DEFAULT_GUIDE_SETTINGS, ...data.guide };
    const { segments = [], scenes = [], style, model } = data;
    return { mode, segments, scenes, ...(style !== undefined ? { style } : {}), guide, font: data.font ?? DEFAULT_FONT_ID, theme: guide.theme ?? null, ...(model ? { model } : {}) };
  }
  const doc = await docOf(data.storyboardId);
  return doc instanceof NextResponse ? doc : docRun(doc, mode, data);
}

/** Keeps the built round as a version of the storyboard; the saved version, or the error response. */
async function save<T>(keep: Keeper<T>, built: Built<T>, attempts: readonly RoundReport[], call: CallReport) {
  try {
    const result = await addVersion(keep.storyboardId, keep.version(built, attempts, call, new Date().toISOString()));
    if (result.kind === 'ok') return result.value;
    if (result.kind === 'missing') return fail('No such storyboard.', 404);
    if (result.kind === 'full') return fail('This storyboard has the most versions it can keep.', 409);
  } catch {
    // The reason stays in the server.
  }
  return fail('The storyboard version could not be saved.', 500);
}

/** The response of a finished or paused run, the version saved when the run may be kept. */
async function respond<T extends StoryboardResult>(spec: RunSpec<T>, rounds: Finished<T>, call: CallReport) {
  const built = spec.isStop?.(rounds.answer) === true ? null : rounds.built;
  const saved = spec.keep !== null && rounds.done && built !== null ? await save(spec.keep, built, rounds.attempts, call) : null;
  if (saved instanceof NextResponse) return saved;
  return NextResponse.json({
    ok: rounds.ok,
    done: rounds.done,
    mode: spec.mode,
    guideVersion: spec.prompt.version,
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
    ...spec.extra(built, rounds.answer),
    saved,
  });
}

/** Run `answers`: no model call; each answer in order, and the note for the next round when not done. */
function checkAnswers<T extends StoryboardResult>(spec: RunSpec<T>, answers: readonly string[], source: string) {
  let rounds: Finished<T>;
  try {
    rounds = answerRounds(answers, spec.check, { retry: spec.retry });
  } catch {
    return fail(RUN_ERROR, 500);
  }
  return respond(spec, rounds, { provider: 'agent', model: source, usage: null, costUsd: null, seconds: 0, isAgent: true });
}

/** The error response of a run whose model call or check failed. */
function runError(error: unknown, choice: ModelChoice) {
  return error instanceof ModelError ? modelErrorResponse(error, choice) : fail(RUN_ERROR, 500);
}

/** Run `model`: up to three answers in one chat, a retry note after each faulty one; streamed, the response comes as lines. */
async function askModel<T extends StoryboardResult>(spec: RunSpec<T>, isStreamed: boolean): Promise<Response> {
  const choice = chooseModel(spec.model);
  if (choice instanceof NextResponse) return choice;
  const started = Date.now();
  let model: ReturnType<typeof createChat>;
  try {
    model = createChat(choice, ANSWER_SCHEMAS[spec.schema]);
  } catch (error) {
    return runError(error, choice);
  }
  const { chat, usage } = model;
  const ask = async (onRound?: OnRound): Promise<Response> => {
    let rounds: Rounds<T>;
    let report: ReturnType<typeof modelReport>;
    try {
      rounds = await chatRoundsFrom(chat, spec.messages, spec.check, { retry: spec.retry, onRound });
      report = modelReport(choice, usage, started);
    } catch (error) {
      return runError(error, choice);
    }
    return respond(spec, { ...rounds, done: true }, { ...report, isAgent: false });
  };
  return isStreamed ? streamRun(ask) : ask();
}

/** Run `answers` or `model` of a spec. */
function runRounds<T extends StoryboardResult>(data: Body, spec: RunSpec<T>) {
  if (data.run === 'answers' && data.answers !== undefined && data.source !== undefined) return checkAnswers(spec, data.answers, data.source);
  return askModel(spec, data.stream);
}

/** A create (`key-frames`, `animated`). */
async function runCreate(data: Body, mode: StoryboardMode) {
  const run = await runOf(data, mode);
  if (run instanceof NextResponse) return run;
  const prompt = await storyboardPrompt(run).catch(() => null);
  if (prompt === null) return fail(GUIDE_ERROR, 500);
  if (data.run === 'prompt') return NextResponse.json({ ok: true, mode, system: prompt.system, user: prompt.user, guideVersion: prompt.version });
  const { storyboardId } = data;
  const spec: RunSpec<StoryboardResult> = {
    mode,
    prompt,
    model: run.model,
    messages: [
      { role: 'system', content: prompt.system },
      { role: 'user', content: prompt.user },
    ],
    schema: mode,
    check: (answer) => checkStoryboardAnswer(run, answer),
    keep: storyboardId === undefined ? null : { storyboardId, version: (built, attempts, call, at) => newVersionOf({ run, prompt, built, attempts, ...call, at }) },
    extra: () => ({}),
  };
  return runRounds(data, spec);
}

/** The plan of an update of `basedOn` on its storyboard, or the error response. */
async function updatePlanOf(data: Body, storyboardId: string, basedOn: string): Promise<UpdatePlan | NextResponse> {
  const doc = await docOf(storyboardId);
  if (doc instanceof NextResponse) return doc;
  const full = fullError(doc, data);
  if (full !== null) return full;
  const made = runSettings(doc);
  if (!made.ok) return fail(made.error, 400);
  const settings = data.model ? { ...made.settings, model: data.model } : made.settings;
  let base: Awaited<ReturnType<typeof readVersion>>;
  try {
    base = await readVersion(storyboardId, basedOn);
  } catch {
    return fail(READ_ERROR, 500);
  }
  const planned = planUpdate(doc, settings, basedOn, base);
  return planned.ok ? planned.plan : fail(planned.error, planned.status);
}

/** An update (*Update storyboard*): the notes of `basedOn`, the base answer as the model's own turn. */
async function runUpdate(data: Body, storyboardId: string, basedOn: string) {
  const plan = await updatePlanOf(data, storyboardId, basedOn);
  if (plan instanceof NextResponse) return plan;
  const prompt = await storyboardPrompt(plan.run).catch(() => null);
  if (prompt === null) return fail(GUIDE_ERROR, 500);
  if (data.run === 'prompt') return NextResponse.json({ ok: true, mode: 'update', system: prompt.system, user: prompt.user, update: updateText(plan), guideVersion: prompt.version });
  const spec: RunSpec<UpdateResult> = {
    mode: 'update',
    prompt,
    model: plan.run.model,
    messages: updateMessages(plan, prompt),
    schema: 'update',
    check: (answer) => checkUpdateAnswer(plan, answer),
    retry: updateRetryNote,
    keep: { storyboardId, version: (built, attempts, call, at) => newUpdateVersionOf({ plan, prompt, built, attempts, ...call, at }) },
    isStop: (answer) => stoppedNotApplied(plan, answer) !== null,
    // `projectAnswer`: the merged storyboard, as it is kept; `answer` stays the model's text.
    // Nothing built: the notes with their reasons when the last answer changed nothing and said why for every note.
    extra: (built, answer) => ({
      projectAnswer: built?.value.answerText ?? '',
      basedOn,
      fixed: plan.fixed,
      notApplied: built === null ? (stoppedNotApplied(plan, answer) ?? []) : notAppliedOf(plan, built.value.notApplied),
    }),
  };
  return runRounds(data, spec);
}

/** POST `{ mode, run?, storyboardId | segments, basedOn?, … }`: see the runs above. */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail('Send a mode, and a storyboardId or 1 to 80 segments.', 400);
  const data = parsed.data;
  const error = shapeError(data);
  if (error !== null) return fail(error, 400);
  if (data.mode !== 'update') return runCreate(data, data.mode);
  if (data.storyboardId === undefined || data.basedOn === undefined) return fail(UPDATE_SHAPE, 400);
  return runUpdate(data, data.storyboardId, data.basedOn);
}
