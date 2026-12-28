import { noRoomForMarks } from '@/lib/carried-marks';
import type { ModeEstimate, EstimateAnswer, ScenesEstimate, Span } from '@/lib/storyboard-estimate';
import { STORYBOARD_MODES, type StoryboardDoc, type StoryboardMode, type StoryboardVersion } from '@/lib/storyboard-doc';
import { versionKind } from '@/lib/version-kind';
import { versionNameIn } from '@/lib/version-names';
import type { VersionKept, VersionScene } from '@/lib/version-record';
import { madeIn, withAdaptedStory, type AdaptSource } from './adapted-story';
import { MAX_ROUNDS } from './agent-rounds';
import { resolveChoice, type ModelChoice } from './models';
import { CATALOG, defaultModel, priceOf } from './models/catalog';
import { runFromDoc, runSettings, storyboardPrompt, versionsFullError, type StoryboardRun } from './storyboard-run';
import { keptOf, madeScenesOf, planScenes, scenesMessages } from './storyboard-scenes-run';

/**
 * The numbers under the studio's create buttons (SB P4.1), by three sources in this order: this storyboard's own
 * last run of the mode with the same model, measured runs (`ESTIMATE_BASIS` and the catalog's prices), else "not
 * measured". Nothing here calls a model.
 */

/** About four characters make a token. */
export const CHARS_PER_TOKEN = 4;
const TOKENS_PER_MILLION = 1e6;
const CENTS_FACTOR = 10000;

export interface MeasuredBasis {
  /** Output tokens of one answer, per speech segment. */
  outputTokensPerSegment: number;
  /** Seconds of one answer, per speech segment, on `model`. */
  secondsPerSegment: number;
  model: ModelChoice;
  /** Where the numbers were measured. */
  source: string;
}

/**
 * Measured runs per mode. `animated`: the five GPT-6.2 Sol runs of the spec v3 drafts round, 2026-12-17
 * (`test-runs/v3/fa-{four-corners,keep-goal,org-chart,planning-board,quarterly-results}-by-content-gpt-6.2-sol-*`;
 * costs also in `test-plans/frame-areas-v3-drafts.md`). Per answer and segment the medians are 534 output tokens
 * (534, 550, 520, 822, 466) and 7.15 seconds (7.15, 7.34, 6.56, 9.78, 6.49). `key-frames`: the five GPT-6.2 Sol
 * storyboard runs of the SB P6 test round, 2026-12-19 (`test-runs/storyboard-round/2026-12-19T14-35-33.825Z/`,
 * `<story>/key-frames.json`, medians in `summary.json`; the sixth story was skipped by the round's budget). Per answer
 * and segment the medians are 809 output tokens (1043, 809, 669, 887, 754) and 9.23 seconds (11.74, 9.23, 7.64, 10.1,
 * 8.66), for monthly-planning-board, weekly-warehouse-status, project-status-erp, roadmap-update, hiring-steps.
 */
export const ESTIMATE_BASIS: Readonly<Record<StoryboardMode, MeasuredBasis | null>> = {
  animated: {
    outputTokensPerSegment: 534,
    secondsPerSegment: 7.15,
    model: { provider: 'openai', model: 'gpt-6.2-sol' },
    source: 'Median per answer of five GPT-6.2 Sol spec v3 runs, 2026-12-17 (test-runs/v3/fa-*-gpt-6.2-sol-*)',
  },
  'key-frames': {
    outputTokensPerSegment: 809,
    secondsPerSegment: 9.23,
    model: { provider: 'openai', model: 'gpt-6.2-sol' },
    source: 'Median per answer of 5 GPT-6.2 Sol storyboard runs, SB P6 round, 2026-12-19 (test-runs/storyboard-round/2026-12-19T14-35-33.825Z/)',
  },
};

export interface EstimateInput {
  mode: StoryboardMode;
  doc: Pick<StoryboardDoc, 'versions'>;
  /** The versions of all variants of the storyboard; asked when the document's own say nothing. */
  history?: readonly StoryboardVersion[];
  segments: number;
  /** The characters of all messages of the first request. */
  promptChars: number;
  choice: ModelChoice;
}

/** The versions a mode's numbers can come from, of the kind the mode makes. An update and a new look say nothing about new key frames. */
const VERSION_MODES_OF: Readonly<Record<StoryboardMode, readonly StoryboardVersion['mode'][]>> = { 'key-frames': ['storyboard', 'scenes'], animated: ['animated', 'scenes'] };
const KIND_OF = { 'key-frames': 'storyboard', animated: 'animated' } as const;

/** The segments of the scenes that were not kept. */
const segmentsToMake = (scenes: readonly VersionScene[], kept: VersionKept): number =>
  scenes.reduce((sum, { first, last, answerSceneId }) => (kept.scenes.includes(answerSceneId) ? sum : sum + last - first + 1), 0);

/** The segments a version's run made: all of its script, or those of the scenes it did not keep. */
const segmentsMade = ({ input, kept, scenes }: StoryboardVersion): number =>
  kept === undefined || scenes === undefined ? input.script.segments.length : segmentsToMake(scenes, kept);

const roundCost = (usd: number): number => Math.round(usd * CENTS_FACTOR) / CENTS_FACTOR;
const plural = (count: number): string => `${count} segment${count === 1 ? '' : 's'}`;
export const labelOf = (choice: ModelChoice): string => CATALOG[choice.provider].models.find((model) => model.id === choice.model)?.label ?? choice.model;
const sameModel = (left: ModelChoice, right: ModelChoice): boolean => left.provider === right.provider && left.model === right.model;

function span(one: number | null, most: number | null, round: (value: number) => number): Span | null {
  return one === null || most === null ? null : { one: round(one), most: round(most) };
}

/** The latest version of the mode that a model made with this model, with segments it made: of this variant, else of any. */
function lastVersion(input: EstimateInput): StoryboardVersion | null {
  const isMatch = (version: StoryboardVersion): boolean =>
    VERSION_MODES_OF[input.mode].includes(version.mode) &&
    versionKind(version) === KIND_OF[input.mode] &&
    version.input.made === 'model' &&
    version.input.model?.provider === input.choice.provider &&
    version.input.model.id === input.choice.model &&
    segmentsMade(version) > 0;
  return input.doc.versions.findLast(isMatch) ?? input.history?.findLast(isMatch) ?? null;
}

function fromVersion(input: EstimateInput, version: StoryboardVersion, base: Pick<ModeEstimate, 'mode' | 'model'>): ModeEstimate {
  const then = segmentsMade(version);
  const answers = Math.max(1, version.input.run?.attempts ?? 1);
  const scale = input.segments / then / answers;
  const isLocal = input.choice.provider === 'ollama';
  const cost = isLocal ? 0 : version.costUsd === null ? null : version.costUsd * scale;
  const seconds = version.seconds * scale;
  const label = version.input.model?.label ?? input.choice.model;
  const isOwn = input.doc.versions.some(({ id }) => id === version.id);
  const whose = isOwn ? `your version ${versionNameIn(input.doc.versions)(version.id)}` : 'the last version of another variant';
  return {
    ...base,
    basis: 'last-version',
    costUsd: span(cost, cost === null ? null : cost * MAX_ROUNDS, roundCost),
    seconds: span(seconds, seconds * MAX_ROUNDS, Math.round),
    basisNote: `From ${whose} (${label}), for ${plural(input.segments)}.`,
  };
}

/** Dollars of one answer and of the most (every retry resends the chat); 0 on a local model; null without a price. */
function measuredCost(input: EstimateInput, basis: MeasuredBasis): { one: number; most: number } | null {
  if (input.choice.provider === 'ollama') return { one: 0, most: 0 };
  const price = priceOf(input.choice);
  if (price === null) return null;
  const inTokens = Math.ceil(input.promptChars / CHARS_PER_TOKEN);
  const outTokens = basis.outputTokensPerSegment * input.segments;
  return {
    one: (inTokens * price.input + outTokens * price.output) / TOKENS_PER_MILLION,
    most: ((MAX_ROUNDS * inTokens + MAX_ROUNDS * outTokens) * price.input + MAX_ROUNDS * outTokens * price.output) / TOKENS_PER_MILLION,
  };
}

function fromMeasured(input: EstimateInput, basis: MeasuredBasis, base: Pick<ModeEstimate, 'mode' | 'model'>): ModeEstimate {
  const cost = measuredCost(input, basis);
  const seconds = sameModel(basis.model, input.choice) ? basis.secondsPerSegment * input.segments : null;
  const priced = cost === null || input.choice.provider === 'ollama' ? '' : `; prices of ${labelOf(input.choice)}`;
  return {
    ...base,
    basis: 'measured',
    costUsd: span(cost?.one ?? null, cost?.most ?? null, roundCost),
    seconds: span(seconds, seconds === null ? null : seconds * MAX_ROUNDS, Math.round),
    basisNote: `From measured runs of ${labelOf(basis.model)}, for ${plural(input.segments)}${priced}.`,
  };
}

/** One mode's estimate by the three sources in order. Pure. `bases`: the measured runs (a test may leave one out). */
export function estimateMode(input: EstimateInput, bases: Readonly<Record<StoryboardMode, MeasuredBasis | null>> = ESTIMATE_BASIS): ModeEstimate {
  const base = { mode: input.mode, model: { provider: input.choice.provider, id: input.choice.model, label: labelOf(input.choice) } };
  const version = lastVersion(input);
  if (version !== null) return fromVersion(input, version, base);
  const basis = bases[input.mode];
  if (basis !== null) return fromMeasured(input, basis, base);
  return { ...base, basis: 'not-measured', costUsd: null, seconds: null, basisNote: null };
}

type Env = Record<string, string | undefined>;

/** The model that would answer, and why it cannot; without a key the numbers are still told. */
export function modelOf({ model }: Pick<StoryboardRun, 'model'>, env: Env): { choice: ModelChoice; problem: string | null } {
  const resolved = resolveChoice(model, env);
  if (resolved !== null) return { choice: resolved, problem: null };
  const provider = model?.provider ?? 'openai';
  return { choice: { provider, model: model?.model ?? defaultModel(provider, env) }, problem: `${CATALOG[provider].label} has no key. Add it to apps/story/.env.local and restart the app.` };
}

/** Both modes for a stored document: `runFromDoc`, the model, the prompts. Throws when a guide cannot be loaded. */
export async function estimateStoryboard(doc: StoryboardDoc, env: Env = process.env, history: readonly StoryboardVersion[] = doc.versions, source: AdaptSource | null = null): Promise<EstimateAnswer> {
  const refused = (problem: string): EstimateAnswer => ({ problem, segments: 0, estimates: null });
  const made = runFromDoc(doc, 'key-frames');
  if (!made.ok) return refused(made.error);
  const adapted = withAdaptedStory(doc, made.run, madeIn(made.run), source);
  if (!adapted.ok) return refused(adapted.error);
  const { run } = adapted;
  const { choice, problem } = modelOf(run, env);
  const segments = run.segments.length;
  const entries = await Promise.all(
    STORYBOARD_MODES.map(async (mode) => {
      const prompt = await storyboardPrompt({ ...run, mode });
      return [mode, estimateMode({ mode, doc, history, segments, promptChars: prompt.system.length + prompt.user.length, choice })] as const;
    }),
  );
  return { problem, segments, estimates: Object.fromEntries(entries) as Record<StoryboardMode, ModeEstimate> };
}

type StoredBase = Parameters<typeof planScenes>[4];

/**
 * Key frames for the ticked scenes on `base`, or animated scenes on a draft (null: a first run), as the run itself plans them: what it refuses is the
 * problem. Counts the kept storyboard, which is sent along. Throws when the guide cannot be loaded.
 */
export async function estimateScenes(doc: StoryboardDoc, sceneIds: readonly string[], base: StoredBase, env: Env = process.env, history: readonly StoryboardVersion[] = doc.versions, source: AdaptSource | null = null): Promise<ScenesEstimate> {
  const refused = (problem: string): ScenesEstimate => ({ problem, segments: 0, estimate: null });
  const full = versionsFullError(doc);
  if (full !== null) return refused(full);
  const made = runSettings(doc);
  if (!made.ok) return refused(made.error);
  const planned = planScenes(doc, made.settings, sceneIds, base?.version.id ?? null, base);
  if (!planned.ok) return refused(planned.error);
  const { choice, problem } = modelOf(made.settings, env);
  const { mode } = planned.kind === 'create' ? planned.run : planned.plan.run;
  const answer = (segments: number, texts: readonly string[]): ScenesEstimate => {
    const promptChars = texts.reduce((sum, text) => sum + text.length, 0);
    return { problem, segments, estimate: estimateMode({ mode, doc, history, segments, promptChars, choice }) };
  };
  if (planned.kind === 'create') {
    const adapted = withAdaptedStory(doc, planned.run, madeIn(planned.run), source);
    if (!adapted.ok) return refused(adapted.error);
    const { system, user } = await storyboardPrompt(adapted.run);
    return answer(planned.run.segments.length, [system, user]);
  }
  const { plan } = planned;
  const kept = keptOf(plan.sceneRun);
  const noRoom = noRoomForMarks(doc, plan.basedOn, kept);
  if (noRoom !== null) return refused(noRoom);
  const adapted = withAdaptedStory(doc, plan.run, madeScenesOf(plan), source);
  if (!adapted.ok) return refused(adapted.error);
  const messages = scenesMessages(plan, await storyboardPrompt(adapted.run));
  return answer(segmentsToMake(plan.scenes, kept), messages.map(({ content }) => content));
}
