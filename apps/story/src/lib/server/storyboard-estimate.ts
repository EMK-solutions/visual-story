import type { ModeEstimate, EstimateAnswer, Span } from '@/lib/storyboard-estimate';
import { STORYBOARD_MODES, type StoryboardDoc, type StoryboardMode, type StoryboardVersion } from '@/lib/storyboard-doc';
import { MAX_ROUNDS } from './agent-rounds';
import { resolveChoice, type ModelChoice } from './models';
import { CATALOG, defaultModel, priceOf } from './models/catalog';
import { runFromDoc, storyboardPrompt } from './storyboard-run';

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
  segments: number;
  /** `system.length + user.length` of this mode's prompt. */
  promptChars: number;
  choice: ModelChoice;
}

const VERSION_MODE: Readonly<Record<StoryboardMode, StoryboardVersion['mode']>> = { 'key-frames': 'storyboard', animated: 'animated' };

const roundCost = (usd: number): number => Math.round(usd * CENTS_FACTOR) / CENTS_FACTOR;
const plural = (count: number): string => `${count} segment${count === 1 ? '' : 's'}`;
const labelOf = (choice: ModelChoice): string => CATALOG[choice.provider].models.find((model) => model.id === choice.model)?.label ?? choice.model;
const sameModel = (left: ModelChoice, right: ModelChoice): boolean => left.provider === right.provider && left.model === right.model;

function span(one: number | null, most: number | null, round: (value: number) => number): Span | null {
  return one === null || most === null ? null : { one: round(one), most: round(most) };
}

/** The latest version of the mode that a model made with this model, with segments in its script. */
function lastVersion(input: EstimateInput): StoryboardVersion | null {
  const wanted = VERSION_MODE[input.mode];
  const matches = input.doc.versions.filter(
    (version) =>
      version.mode === wanted &&
      version.input.made === 'model' &&
      version.input.model?.provider === input.choice.provider &&
      version.input.model.id === input.choice.model &&
      version.input.script.segments.length > 0,
  );
  return matches.at(-1) ?? null;
}

function fromVersion(input: EstimateInput, version: StoryboardVersion, base: Pick<ModeEstimate, 'mode' | 'model'>): ModeEstimate {
  const then = version.input.script.segments.length;
  const answers = Math.max(1, version.input.run?.attempts ?? 1);
  const scale = input.segments / then / answers;
  const isLocal = input.choice.provider === 'ollama';
  const cost = isLocal ? 0 : version.costUsd === null ? null : version.costUsd * scale;
  const seconds = version.seconds * scale;
  const label = version.input.model?.label ?? input.choice.model;
  return {
    ...base,
    basis: 'last-version',
    costUsd: span(cost, cost === null ? null : cost * MAX_ROUNDS, roundCost),
    seconds: span(seconds, seconds * MAX_ROUNDS, Math.round),
    basisNote: `From your version ${version.id} (${label}), for ${plural(input.segments)}.`,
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

/** Both modes for a stored document: `runFromDoc`, the model, the prompts. Throws when a guide cannot be loaded. */
export async function estimateStoryboard(doc: StoryboardDoc, env: Env = process.env): Promise<EstimateAnswer> {
  const made = runFromDoc(doc, 'key-frames');
  if (!made.ok) return { problem: made.error, segments: 0, estimates: null };
  const { run } = made;
  const resolved = resolveChoice(run.model, env);
  const choice: ModelChoice = resolved ?? { provider: run.model?.provider ?? 'openai', model: run.model?.model ?? defaultModel(run.model?.provider ?? 'openai', env) };
  const problem = resolved === null ? `${CATALOG[choice.provider].label} has no key. Add it to apps/story/.env.local and restart the app.` : null;
  const segments = run.segments.length;
  const entries = await Promise.all(
    STORYBOARD_MODES.map(async (mode) => {
      const prompt = await storyboardPrompt({ ...run, mode });
      return [mode, estimateMode({ mode, doc, segments, promptChars: prompt.system.length + prompt.user.length, choice })] as const;
    }),
  );
  return { problem, segments, estimates: Object.fromEntries(entries) as Record<StoryboardMode, ModeEstimate> };
}
