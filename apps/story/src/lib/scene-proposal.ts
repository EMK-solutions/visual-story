import { z } from 'zod';
import { RUN_LIMITS } from '@/lib/run-limits';
import { goalSchema } from '@/lib/storyboard-doc';
import { SCENE_LIMITS } from '@/lib/version-record';

/**
 * A proposal of scenes by a model (SN5): it gets numbered sentences and answers with titles and numbers, so it cannot
 * change a word. Client-safe: the page and the route share these forms.
 */

/** The most one proposal is asked about: sentences, and characters of all of them. */
export const PROPOSAL_LIMITS = { sentences: 1000, chars: 100_000 } as const;
const MAX_PAUSE_SECONDS = 3600;
const charsOf = (texts: readonly string[]): number => texts.reduce((sum, text) => sum + text.length, 0);
const LINE_BREAK = /[\r\n\u2028\u2029]/;

const sentenceSchema = z.strictObject({
  text: z
    .string()
    .refine((text) => text.trim() !== '', 'The text is blank')
    .refine((text) => !LINE_BREAK.test(text), 'A sentence is one line'),
  /** The silence before it; 0 for a written script. */
  pauseSeconds: z.number().min(0).max(MAX_PAUSE_SECONDS),
  /** The first of a recording; false for a written script. */
  startsRecording: z.boolean(),
});

export const proposalRequestSchema = z.strictObject({
  sentences: z
    .array(sentenceSchema)
    .min(2)
    .max(PROPOSAL_LIMITS.sentences)
    .refine((sentences) => charsOf(sentences.map(({ text }) => text)) <= PROPOSAL_LIMITS.chars, 'The sentences are too long'),
  goal: goalSchema,
  /** What the storyboard has room for. */
  maxScenes: z.number().int().min(1).max(SCENE_LIMITS.scenes),
  /** The route reads it with `modelField`, which knows the providers. */
  model: z.strictObject({ provider: z.string(), model: z.string().optional() }).optional(),
});
export type ProposalRequest = z.infer<typeof proposalRequestSchema>;

/** A scene of a proposal: `first` is the number of its first sentence, from 1. */
export const proposedSceneSchema = z.strictObject({ title: z.string(), first: z.number() });
export type ProposedScene = z.infer<typeof proposedSceneSchema>;

export const proposalAnswerSchema = z.strictObject({
  /** Null: neither answer could be used. */
  scenes: z.array(proposedSceneSchema).nullable(),
  answers: z.number(),
  provider: z.string(),
  model: z.string(),
  costUsd: z.number().nullable(),
  seconds: z.number(),
});
export type ProposalAnswer = z.infer<typeof proposalAnswerSchema>;

export const proposalEstimateSchema = z.strictObject({
  /** 'OpenAI · GPT-6.2 Sol'. */
  model: z.string(),
  /** Runs on this computer: nothing leaves it, nothing is paid. */
  isLocal: z.boolean(),
  usd: z.strictObject({ from: z.number(), to: z.number() }).nullable(),
  /** Why it cannot run now: no key. */
  problem: z.string().nullable(),
});
export type ProposalEstimate = z.infer<typeof proposalEstimateSchema>;

const written = (count: number): string => count.toLocaleString('en-US');

/** Why these sentences cannot be asked about, or null. `maxScenes`: what the storyboard has room for. */
export function proposalProblem(texts: readonly string[], maxScenes: number): string | null {
  if (maxScenes < 1) return `A storyboard holds at most ${SCENE_LIMITS.scenes} scenes, and there are ${SCENE_LIMITS.scenes - maxScenes}.`;
  if (texts.length > PROPOSAL_LIMITS.sentences || charsOf(texts) > PROPOSAL_LIMITS.chars) {
    return `This is too long for one proposal: at most ${written(PROPOSAL_LIMITS.sentences)} sentences and ${written(PROPOSAL_LIMITS.chars)} characters.`;
  }
  return texts.length > maxScenes * RUN_LIMITS.segments ? 'This needs more scenes than the storyboard has room for.' : null;
}
