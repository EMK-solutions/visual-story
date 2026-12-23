import { z } from 'zod';

/**
 * A run of the Storyboard studio as lines (SU P3): one JSON object per line, each ended by `\n`. First `start`, then
 * an `answer` after each checked answer, last the `result` or an `error`. Shared by the route and the page.
 */

export const RUN_LINES_TYPE = 'application/x-ndjson';

/** One checked answer of a run: `faults` is the number of faults, `most` how many answers a run may take. */
export interface RunAnswer {
  number: number;
  most: number;
  faults: number;
}

export const runLineSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('answer'), number: z.number().int().min(1), most: z.number().int().min(1), faults: z.number().int().min(0) }),
  /** The body a response without lines has. */
  z.object({ type: z.literal('result'), result: z.unknown() }),
  /** `status`: the one a response without lines has. `costUsd`: what the answers before the error cost, null when not known; absent when none was paid for. */
  z.object({ type: z.literal('error'), status: z.number().int(), error: z.string(), costUsd: z.number().nullable().optional() }),
]);
export type RunLine = z.infer<typeof runLineSchema>;
