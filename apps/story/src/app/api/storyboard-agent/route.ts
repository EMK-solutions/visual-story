import { NextResponse, type NextRequest } from 'next/server';
import { DEFAULT_FONT_ID, sceneRunRetryNote, type ChatMessage } from '@visual-flow/story-core';
import { carriedMarks, noRoomForMarks } from '@/lib/carried-marks';
import { adaptSourceOf, madeIn, withAdaptedStory, type MadeScene } from '@/lib/server/adapted-story';
import { chooseModel, modelErrorResponse, modelReport } from '@/lib/server/agent-model';
import { answerRounds, chatRoundsFrom, type AnswerCheck, type Built, type OnRound, type RetryNote, type RoundReport, type Rounds } from '@/lib/server/agent-rounds';
import { refusedStudio } from '@/lib/server/story-store';
import { DEFAULT_GUIDE_SETTINGS } from '@/lib/server/mixed-guide';
import { ModelError, createChat, type ModelChoice, type ModelUsage } from '@/lib/server/models';
import { withVoiceSeconds, type SpokenScene } from '@/lib/server/run-seconds';
import { streamRun } from '@/lib/server/run-stream';
import { editionFailure } from '@/lib/server/edition-request';
import { addVersion, readEdition, readVersion, type CarryMarks, type EditionView } from '@/lib/server/storyboards';
import {
  AGENT_RUNS,
  ANSWER_SCHEMAS,
  checkStoryboardAnswer,
  newVersionOf,
  runFromDoc,
  runSettings,
  storyboardPrompt,
  versionsFullError,
  type AnswerSchemaId,
  type RunSettings,
  type StoryboardMode,
  type StoryboardPrompt,
  type StoryboardResult,
  type StoryboardRun,
} from '@/lib/server/storyboard-run';
import { checkScenesAnswer, type ScenesResult } from '@/lib/server/storyboard-scenes-check';
import { keptOf, madeScenesOf, newScenesVersionOf, planScenes, scenesMessages, scenesText, type ScenesPlan, type ScenesPlanResult } from '@/lib/server/storyboard-scenes-run';
import { checkUpdateAnswer, newUpdateVersionOf, notAppliedOf, planUpdate, spokenScenes, stoppedNotApplied, updateMessages, updateRetryNote, updateText, type UpdatePlan, type UpdateResult } from '@/lib/server/storyboard-update';
import { usageMeter } from '@/lib/server/usage/request-meter';
import { usageFailure } from '@/lib/server/usage/usage-meter';
import { layoutFault, retryNote } from '@/lib/server/agent-fields';
import { correctionNote } from '@/lib/server/storyboard-corrections';
import { layoutOfWords } from '@/lib/story-format';
import { AGENT_MODES, type AgentMode, type NewVersion, type StoryboardDoc } from '@/lib/storyboard-doc';
import { UPDATE_SHAPE, body, shapeError, type Body } from './body';

/** Seconds. The most the free plan of the hosting service gives; a plan that is paid allows more. */
export const maxDuration = 300;

/**
 * The actions of the Storyboard studio (SB P3.5, P5.4; ADR-010): `key-frames` (*Create storyboard*), `animated`
 * (*Animated draft*) and `update` (*Update storyboard*: the notes of version `basedOn`, its approved and unnoted
 * frames fixed). The settings and scenes come from a storyboard (`storyboardId`; a finished run is kept as a version)
 * or, for a create, are given inline (the runner, tests; nothing is kept). Runs as `/api/v3-agent`: `model`, `prompt`, `answers`.
 * `key-frames` with `sceneIds` makes only these scenes and keeps the others of version `basedOn` (SS P5, ADR-014);
 * `animated` with `sceneIds` does it for an animated draft (ADR-022).
 * An answer whose check breaks is a faulty answer, and an error after a paid answer comes with `costUsd` and `seconds`.
 * With `stream`, a run `model` answers in lines (`lib/run-lines.ts`): each checked answer as it comes, then the result.
 */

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
  /** The variant the run was planned from, whatever happens to the others meanwhile. */
  editionId: string;
  version: (built: Built<T>, attempts: readonly RoundReport[], call: CallReport, at: string) => NewVersion;
  /** The notes and approvals of the base that the version starts with; omitted: none beside those of an update. */
  carry?: (built: Built<T>, now: Date) => CarryMarks | undefined;
}

/** Everything a run of `model` or `answers` needs, for a create or an update. */
interface RunSpec<T extends StoryboardResult> {
  mode: AgentMode;
  prompt: StoryboardPrompt;
  model: StoryboardRun['model'];
  /** The chat's first turns. */
  messages: ChatMessage[];
  /** Whose answer schema the provider gets. */
  schema: AnswerSchemaId;
  check: AnswerCheck<T>;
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
/** The page asked for scenes of the other kind than the version it shows. */
const OTHER_KIND = 'This version holds another kind of pictures. Reload the page.';
const RUN_ERROR = 'The storyboard could not be made.';

/** GET: no model call; says only that the route is there. */
export async function GET() {
  const blocked = await refusedStudio('read');
  return blocked ?? NextResponse.json({ ok: true, modes: AGENT_MODES, runs: AGENT_RUNS });
}

/** The variant a run works on. */
type Open = EditionView;

/** The variant of the storyboard that the request names, or that of its base version; or the error response. */
async function openOf(storyboardId: string, { editionId, basedOn }: Pick<Body, 'editionId' | 'basedOn'>): Promise<Open | NextResponse> {
  try {
    return (await readEdition(storyboardId, { editionId, versionId: basedOn ?? undefined })) ?? fail('No such storyboard.', 404);
  } catch (error) {
    return editionFailure(error, READ_ERROR);
  }
}

/** The error response when no version fits any more. Refused here: the store refuses the version only after the model was paid. */
function fullError(doc: StoryboardDoc, data: Body): NextResponse | null {
  const error = data.run === 'model' ? versionsFullError(doc) : null;
  return error === null ? null : fail(error, 409);
}

/** The settings of a document, the request's model winning; or the error response. */
function settingsOf(doc: StoryboardDoc, data: Body): RunSettings | NextResponse {
  const made = runSettings(doc);
  if (!made.ok) return fail(made.error, 400);
  return data.model ? { ...made.settings, model: data.model } : made.settings;
}

/** The prompt of a run, with the times of the storyboard's voice; null when the guide cannot be loaded. `scenes`: omitted, those of the run. */
const promptOf = async (run: StoryboardRun, open: Open | null, scenes?: readonly SpokenScene[]): Promise<StoryboardPrompt | null> =>
  storyboardPrompt(open === null ? run : await withVoiceSeconds(run, open.doc.id, scenes)).catch(() => null);

/** The run with the key frames that its variant adapts, if it does (ADR-025); or the error response, before the model is asked. */
async function adaptedRun(run: StoryboardRun, open: Open, made: readonly MadeScene[]): Promise<StoryboardRun | NextResponse> {
  try {
    const adapted = withAdaptedStory(open.doc, run, made, await adaptSourceOf(open));
    return adapted.ok ? adapted.run : fail(adapted.error, 400);
  } catch {
    return fail(READ_ERROR, 500);
  }
}

type StoredVersion = Awaited<ReturnType<typeof readVersion>>;

/** A stored version of this variant, null when there is none; or the error response. */
async function baseOf(doc: StoryboardDoc, versionId: string): Promise<StoredVersion | NextResponse> {
  if (!doc.versions.some(({ id }) => id === versionId)) return null;
  try {
    return await readVersion(doc.id, versionId);
  } catch {
    return fail(READ_ERROR, 500);
  }
}

/** The run of a document in a mode, the request's model winning; or the error response. */
function docRun(doc: StoryboardDoc, mode: StoryboardMode, data: Body): StoryboardRun | NextResponse {
  const full = fullError(doc, data);
  if (full !== null) return full;
  const made = runFromDoc(doc, mode);
  if (!made.ok) return fail(made.error, 400);
  return data.model ? { ...made.run, model: data.model } : made.run;
}

/** The run of a create from the settings it gives. */
function runOf(data: Body, mode: StoryboardMode): StoryboardRun {
  const guide = { ...DEFAULT_GUIDE_SETTINGS, ...data.guide };
  const { segments = [], scenes = [], style, model } = data;
  const layout = data.layout && layoutOfWords(data.layout, segments.length);
  return { mode, segments, scenes, ...(layout ? { layout } : {}), ...(style !== undefined ? { style } : {}), guide, font: data.font ?? DEFAULT_FONT_ID, theme: guide.theme ?? null, ...(model ? { model } : {}) };
}

/** Keeps the built round as a version of the storyboard; the saved version, or the error response. */
async function save<T>(keep: Keeper<T>, built: Built<T>, attempts: readonly RoundReport[], call: CallReport) {
  try {
    const now = new Date();
    const version = keep.version(built, attempts, call, now.toISOString());
    const result = await addVersion(keep.storyboardId, version, now, keep.carry?.(built, now), keep.editionId);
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
  const rounds: Finished<T> = answerRounds(answers, spec.check, { retry: spec.retry });
  return respond(spec, rounds, { provider: 'agent', model: source, usage: null, costUsd: null, seconds: 0, isAgent: true });
}

/** The error response of a run whose model call or check failed, or whose next answer the credits do not allow. */
function runError(error: unknown, choice: ModelChoice) {
  return usageFailure(error) ?? (error instanceof ModelError ? modelErrorResponse(error, choice) : fail(RUN_ERROR, 500));
}

/** An error response with what the run has cost so far, when an answer was paid for. */
async function withCost(response: NextResponse, choice: ModelChoice, usage: ModelUsage, started: number): Promise<NextResponse> {
  if (response.ok || usage.calls === 0) return response;
  const { costUsd, seconds } = modelReport(choice, usage, started);
  const data = (await response.json()) as Record<string, unknown>;
  return NextResponse.json({ ...data, costUsd, seconds }, { status: response.status });
}

/** Run `model`: up to three answers in one chat, a retry note after each faulty one; streamed, the response comes as lines. */
async function askModel<T extends StoryboardResult>(spec: RunSpec<T>, isStreamed: boolean): Promise<Response> {
  const choice = chooseModel(spec.model);
  if (choice instanceof NextResponse) return choice;
  const meter = await usageMeter();
  if (meter instanceof NextResponse) return meter;
  const started = Date.now();
  let model: ReturnType<typeof createChat>;
  try {
    model = createChat(choice, ANSWER_SCHEMAS[spec.schema], meter);
  } catch (error) {
    return runError(error, choice);
  }
  const { chat, usage } = model;
  const finish = async (onRound?: OnRound): Promise<NextResponse> => {
    try {
      const rounds = await chatRoundsFrom(chat, spec.messages, spec.check, { retry: spec.retry, onRound });
      return await respond(spec, { ...rounds, done: true }, { ...modelReport(choice, usage, started), isAgent: false });
    } catch (error) {
      return runError(error, choice);
    }
  };
  const ask = async (onRound?: OnRound): Promise<Response> => withCost(await finish(onRound), choice, usage, started);
  return isStreamed ? streamRun(ask) : ask();
}

/** Where the version of a run is kept. */
const keptIn = ({ doc, editionId }: Pick<Open, 'doc' | 'editionId'>): Pick<Keeper<never>, 'storyboardId' | 'editionId'> => ({ storyboardId: doc.id, editionId });

/** Run `answers` or `model` of a spec. */
function runRounds<T extends StoryboardResult>(data: Body, spec: RunSpec<T>) {
  if (data.run === 'answers' && data.answers !== undefined && data.source !== undefined) return checkAnswers(spec, data.answers, data.source);
  return askModel(spec, data.stream);
}

/** A create (`key-frames`, `animated`); `open`: where it is kept, null: nowhere. */
async function runCreate(data: Body, planned: StoryboardRun, open: Open | null) {
  const run = open === null ? planned : await adaptedRun(planned, open, madeIn(planned));
  if (run instanceof NextResponse) return run;
  const { mode } = run;
  const prompt = await promptOf(run, open);
  if (prompt === null) return fail(GUIDE_ERROR, 500);
  if (data.run === 'prompt') return NextResponse.json({ ok: true, mode, system: prompt.system, user: prompt.user, guideVersion: prompt.version });
  const spec: RunSpec<StoryboardResult> = {
    mode,
    prompt,
    model: run.model,
    messages: [
      { role: 'system', content: prompt.system },
      { role: 'user', content: prompt.user },
    ],
    schema: mode,
    check: (answer, before) => checkStoryboardAnswer(run, answer, before),
    retry: (faults, standing) => (standing === null ? retryNote(faults) : correctionNote(mode, faults)),
    keep: open === null ? null : { ...keptIn(open), version: (built, attempts, call, at) => newVersionOf({ run, prompt, built, attempts, ...call, at }) },
    // `projectAnswer`: the whole story with the corrections in it, as it is kept; `answer` stays the model's text.
    extra: (built) => ({ projectAnswer: built?.value.answerText ?? '' }),
  };
  return runRounds(data, spec);
}

/** The plan of an update of `basedOn` on its storyboard, or the error response. */
async function updatePlanOf(data: Body, doc: StoryboardDoc, basedOn: string): Promise<UpdatePlan | NextResponse> {
  const full = fullError(doc, data);
  if (full !== null) return full;
  const settings = settingsOf(doc, data);
  if (settings instanceof NextResponse) return settings;
  const base = await baseOf(doc, basedOn);
  if (base instanceof NextResponse) return base;
  const planned = planUpdate(doc, settings, basedOn, base);
  return planned.ok ? planned.plan : fail(planned.error, planned.status);
}

/** An update (*Update storyboard*): the notes of `basedOn`, the base answer as the model's own turn. */
async function runUpdate(data: Body, open: Open, basedOn: string) {
  const plan = await updatePlanOf(data, open.doc, basedOn);
  if (plan instanceof NextResponse) return plan;
  const prompt = await promptOf(plan.run, open, spokenScenes(open.doc, plan));
  if (prompt === null) return fail(GUIDE_ERROR, 500);
  if (data.run === 'prompt') return NextResponse.json({ ok: true, mode: 'update', system: prompt.system, user: prompt.user, update: updateText(plan), guideVersion: prompt.version });
  const isDraft = plan.run.mode === 'animated';
  const spec: RunSpec<UpdateResult> = {
    mode: 'update',
    prompt,
    model: plan.run.model,
    messages: updateMessages(plan, prompt),
    schema: isDraft ? 'draft-update' : 'update',
    check: (answer) => checkUpdateAnswer(plan, answer),
    retry: (faults) => updateRetryNote(faults, isDraft),
    keep: { ...keptIn(open), version: (built, attempts, call, at) => newUpdateVersionOf({ plan, prompt, built, attempts, ...call, at }) },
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

/** What a run of chosen scenes makes and keeps, or the error response: every refusal comes before the model is asked. */
async function scenesPlanOf(data: Body, doc: StoryboardDoc, sceneIds: readonly string[], basedOn: string | null): Promise<Extract<ScenesPlanResult, { ok: true }> | NextResponse> {
  const full = fullError(doc, data);
  if (full !== null) return full;
  const settings = settingsOf(doc, data);
  if (settings instanceof NextResponse) return settings;
  const base = basedOn === null ? null : await baseOf(doc, basedOn);
  if (base instanceof NextResponse) return base;
  const planned = planScenes(doc, settings, sceneIds, basedOn, base);
  if (!planned.ok) return fail(planned.error, planned.status);
  const { mode } = planned.kind === 'create' ? planned.run : planned.plan.run;
  if (mode !== data.mode) return fail(OTHER_KIND, 400);
  const noRoom = planned.kind === 'scenes' && data.run === 'model' ? noRoomForMarks(doc, planned.plan.basedOn, keptOf(planned.plan.sceneRun), planned.plan.redrawn) : null;
  return noRoom === null ? planned : fail(noRoom, 409);
}

/** The marks of the base for the storyboard made from it. */
const carryOf = ({ basedOn, sceneRun, redrawn }: ScenesPlan, { value: { project, sheet } }: Built<ScenesResult>, now: Date): CarryMarks | undefined =>
  sheet === null ? undefined : (doc, versionId) => carriedMarks(doc, { basedOn, kept: keptOf(sceneRun), redrawn, before: sceneRun.held, after: { project, sheet } }, versionId, now);

/** Key frames for chosen scenes, or animated scenes of a draft: the kept scenes as the model's own turn. Nothing to keep: a create of these scenes. */
async function runScenes(data: Body, open: Open, sceneIds: readonly string[], basedOn: string | null) {
  const planned = await scenesPlanOf(data, open.doc, sceneIds, basedOn);
  if (planned instanceof NextResponse) return planned;
  if (planned.kind === 'create') return runCreate(data, planned.run, open);
  const { plan } = planned;
  // The key frames to adapt are for the request only: what is kept and checked follows the plan.
  const asked = await adaptedRun(plan.run, open, madeScenesOf(plan));
  if (asked instanceof NextResponse) return asked;
  const prompt = await promptOf(asked, open, plan.scenes);
  if (prompt === null) return fail(GUIDE_ERROR, 500);
  if (data.run === 'prompt') return NextResponse.json({ ok: true, mode: plan.run.mode, system: prompt.system, user: prompt.user, request: scenesText(plan), guideVersion: prompt.version });
  const isDraft = plan.draft !== null;
  const spec: RunSpec<ScenesResult> = {
    mode: plan.run.mode,
    prompt,
    model: plan.run.model,
    messages: scenesMessages(plan, prompt),
    schema: isDraft ? 'draft-scenes' : 'scenes',
    check: (answer) => checkScenesAnswer(plan, answer),
    retry: (faults) => sceneRunRetryNote(faults, isDraft),
    keep: {
      ...keptIn(open),
      version: (built, attempts, call, at) => newScenesVersionOf({ plan, prompt, built, attempts, ...call, at }),
      carry: (built, now) => carryOf(plan, built, now),
    },
    // `projectAnswer`: the merged storyboard, as it is kept; `answer` stays the model's text.
    extra: (built) => ({ projectAnswer: built?.value.answerText ?? '', basedOn: plan.basedOn }),
  };
  return runRounds(data, spec);
}

/** POST `{ mode, run?, storyboardId | segments, basedOn?, sceneIds?, … }`: see the runs above. */
export async function POST(request: NextRequest) {
  const blocked = await refusedStudio('change');
  if (blocked) return blocked;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(layoutFault(parsed.error) ?? 'Send a mode, and a storyboardId or 1 to 80 segments.', 400);
  const data = parsed.data;
  const error = shapeError(data);
  if (error !== null) return fail(error, 400);
  const { mode, storyboardId, sceneIds, basedOn } = data;
  if (mode === 'update' && (storyboardId === undefined || typeof basedOn !== 'string')) return fail(UPDATE_SHAPE, 400);
  if (storyboardId === undefined) return mode === 'update' ? fail(UPDATE_SHAPE, 400) : runCreate(data, runOf(data, mode), null);
  const open = await openOf(storyboardId, data);
  if (open instanceof NextResponse) return open;
  if (mode === 'update') return typeof basedOn === 'string' ? runUpdate(data, open, basedOn) : fail(UPDATE_SHAPE, 400);
  if (sceneIds !== undefined) return runScenes(data, open, sceneIds, basedOn ?? null);
  const run = docRun(open.doc, mode, data);
  return run instanceof NextResponse ? run : runCreate(data, run, open);
}
