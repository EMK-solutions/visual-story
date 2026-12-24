import { z } from 'zod';
import { STORYBOARD_MODES, type StoryboardMode } from '@/lib/storyboard-doc';

/**
 * What the studio tells before a create action: about how long it takes and what it costs, and where the numbers
 * come from (SB P4.1). The numbers are made on the server (`lib/server/storyboard-estimate.ts`); this file holds the
 * shapes and the words under a button. Client-safe.
 */

export type EstimateBasis = 'last-version' | 'measured' | 'not-measured';

export interface Span {
  one: number;
  most: number;
}

export interface ModeEstimate {
  mode: StoryboardMode;
  /** The model that would answer now: the doc's, else the app's default. */
  model: { provider: string; id: string; label: string };
  basis: EstimateBasis;
  /** US dollars; null when not known. */
  costUsd: Span | null;
  /** Seconds; null when not known for this model. */
  seconds: Span | null;
  /** Where the numbers come from, one sentence; null for 'not-measured'. */
  basisNote: string | null;
}

export interface EstimateAnswer {
  /** Why no create can run now (a plan problem, too long, an unknown model, a provider without key); null: it can. */
  problem: string | null;
  /** Speech segments of the storyboard; 0 when `estimates` is null. */
  segments: number;
  /** Null only when the storyboard cannot be run at all (`runFromDoc` refused it). */
  estimates: Record<StoryboardMode, ModeEstimate> | null;
}

/** What key frames for chosen scenes would about cost and take (SS P5). */
export interface ScenesEstimate {
  /** Why it cannot run (a refusal of the run, or a provider without key); null: it can. */
  problem: string | null;
  /** Speech segments to make; 0 when `estimate` is null. */
  segments: number;
  /** Null when the run was refused. */
  estimate: ModeEstimate | null;
}

/** Above this many segments the page advises fewer scenes: one answer holds 16,000 tokens. */
export const ADVISED_SEGMENTS = 20;

const spanSchema = z.strictObject({ one: z.number(), most: z.number() });

const modeEstimateSchema = z.strictObject({
  mode: z.enum(STORYBOARD_MODES),
  model: z.strictObject({ provider: z.string(), id: z.string(), label: z.string() }),
  basis: z.enum(['last-version', 'measured', 'not-measured']),
  costUsd: spanSchema.nullable(),
  seconds: spanSchema.nullable(),
  basisNote: z.string().nullable(),
});

export const estimateAnswerSchema: z.ZodType<EstimateAnswer> = z.strictObject({
  problem: z.string().nullable(),
  segments: z.number().int().min(0),
  estimates: z.strictObject({ 'key-frames': modeEstimateSchema, animated: modeEstimateSchema }).nullable(),
});

export const scenesEstimateSchema: z.ZodType<ScenesEstimate> = z.strictObject({
  problem: z.string().nullable(),
  segments: z.number().int().min(0),
  estimate: modeEstimateSchema.nullable(),
});

const NOT_MEASURED = 'Time and cost not measured yet: the first run shows them.';
const SECONDS_STEP = 5;
const SECONDS_UNDER = 90;
const SECONDS_PER_MINUTE = 60;
export const CENT = 0.01;

/** An estimate rounded the way it is said, in seconds: under 90 s to 5 s (at least 5), else to whole minutes. */
export function roundEstimateSeconds(seconds: number): number {
  if (seconds < SECONDS_UNDER) return Math.max(SECONDS_STEP, Math.round(seconds / SECONDS_STEP) * SECONDS_STEP);
  return Math.round(seconds / SECONDS_PER_MINUTE) * SECONDS_PER_MINUTE;
}

/** `about 30 s` / `about 2 min`: under 90 s, rounded to 5 s (at least 5); else whole minutes. */
export function aboutSeconds(seconds: number): string {
  const rounded = roundEstimateSeconds(seconds);
  return seconds < SECONDS_UNDER ? `about ${rounded} s` : `about ${rounded / SECONDS_PER_MINUTE} min`;
}

/** `no cost (local model)` for 0; `under $0.01`; else `about $0.04` (two decimals). */
export function aboutUsd(usd: number): string {
  if (usd === 0) return 'no cost (local model)';
  if (usd < CENT) return 'under $0.01';
  return `about $${usd.toFixed(2)}`;
}

/** `under $0.01`, else `$0.04`. */
export const dollars = (usd: number): string => (usd < CENT ? 'under $0.01' : `$${usd.toFixed(2)}`);

/** Why a run failed, with what it cost when it paid for an answer before. */
export function failedRunWords(error: string, costUsd: number | null | undefined): string {
  if (costUsd === null || costUsd === undefined || costUsd <= 0) return error;
  return `${/[.!?]$/.test(error) ? error : `${error}.`} This run cost ${dollars(costUsd)}.`;
}

const capitalized = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** `short`: 'About 30 s, about $0.04'. `more`: what up to three answers take, and where the numbers come from; [] when not measured. */
export function estimateWords(estimate: ModeEstimate): { short: string; more: string[] } {
  if (estimate.basis === 'not-measured') return { short: NOT_MEASURED, more: [] };
  const { seconds, costUsd } = estimate;
  const time = seconds === null ? `time not measured for ${estimate.model.label}` : aboutSeconds(seconds.one);
  const cost = costUsd === null ? 'cost not known' : aboutUsd(costUsd.one);
  const most: string[] = [];
  if (seconds !== null) most.push(aboutSeconds(seconds.most).replace(/^about /, ''));
  if (costUsd !== null && costUsd.most > 0) most.push(dollars(costUsd.most));
  return {
    short: capitalized(`${time}, ${cost}`),
    more: [
      ...(most.length > 0 ? [`Up to ${most.join(', ')} if the model must answer again.`] : []),
      ...(estimate.basisNote !== null ? [estimate.basisNote] : []),
    ],
  };
}
