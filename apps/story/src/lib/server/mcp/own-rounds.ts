import { z } from 'zod';
import { storiesInDatabase } from '../story-store';
import { hostedRoundStore } from './hosted-rounds';
import type { RunAsk } from './run-target';

/**
 * The rounds of the harness's own model between its calls: which request it read and its answers so far, or the end (ADR-027).
 * The route keeps no state and takes all answers of a run each time. In the memory of the server, or in the database of
 * a hosted site, where the next call may reach another server.
 */

const HOUR_MS = 3_600_000;
export const OWN_ROUND_LIMITS = {
  /** How long an entry is kept after its last use. */
  keptMs: 6 * HOUR_MS,
  /** The most entries; the oldest go first. */
  entries: 100,
} as const;

/** A run that waits for an answer. */
export interface OpenRounds {
  state: 'open';
  /** SHA-256 of the whole request text the model read. */
  requestHash: string;
  /** The base the request was made for: also when another version is current by now. Undefined: a run without a base. */
  basedOn?: string | null;
  /** The answers so far, at most 2. */
  answers: string[];
  /** Milliseconds. */
  usedAt: number;
}

/** A run that has ended, kept for a harness that repeats the last call because its reply got lost. */
export interface EndedRounds {
  state: 'ended';
  /** SHA-256 of the last answer. */
  answerHash: string;
  /** What the tool replied to it. */
  reply: object;
  /** Milliseconds. */
  usedAt: number;
}

export type OwnRounds = OpenRounds | EndedRounds;

/** Rounds as they are stored. */
export const ownRoundsSchema: z.ZodType<OwnRounds> = z.discriminatedUnion('state', [
  z.object({ state: z.literal('open'), requestHash: z.string(), basedOn: z.string().nullable().optional(), answers: z.array(z.string()), usedAt: z.number() }),
  z.object({ state: z.literal('ended'), answerHash: z.string(), reply: z.record(z.string(), z.unknown()), usedAt: z.number() }),
]);

/** What `roundsKey` returns. */
export interface OwnRoundKey {
  storyboardId: string;
  /** The storyboard and all other fields that tell one run from another. */
  text: string;
}

/** An entry as it was read. `revision`: one higher with each write. */
export interface HeldRounds {
  rounds: OwnRounds;
  revision: number;
}

export interface OwnRoundStore {
  /** Null when there is no entry, or one that is too old. */
  read(key: OwnRoundKey): Promise<HeldRounds | null>;
  /**
   * `held`: what was read, null for nothing. False: another server was faster, and nothing was written. Also lets go of
   * entries that are too old.
   */
  write(key: OwnRoundKey, rounds: OwnRounds, held: HeldRounds | null): Promise<boolean>;
}

const ROUNDS = Symbol.for('visualstory.own-model-rounds');

/** On `globalThis`, because every route can have its own copy of this module. */
function entries(): Map<string, HeldRounds> {
  const holder = globalThis as { [ROUNDS]?: Map<string, HeldRounds> };
  return (holder[ROUNDS] ??= new Map());
}

const isTooOld = ({ usedAt }: OwnRounds): boolean => Date.now() - usedAt > OWN_ROUND_LIMITS.keptMs;

/** Removes what is too old, then the oldest of what is too much. */
function tidy(all: Map<string, HeldRounds>): void {
  const oldestFirst = [...all].sort(([, { rounds: one }], [, { rounds: other }]) => one.usedAt - other.usedAt);
  const tooMany = all.size - OWN_ROUND_LIMITS.entries;
  oldestFirst.forEach(([key, { rounds }], index) => {
    if (index < tooMany || isTooOld(rounds)) all.delete(key);
  });
}

function heldIn(text: string): HeldRounds | null {
  const held = entries().get(text);
  return held === undefined || isTooOld(held.rounds) ? null : held;
}

const MEMORY_STORE: OwnRoundStore = {
  read: async ({ text }) => heldIn(text),
  write: async ({ text }, rounds, held) => {
    if (heldIn(text)?.revision !== held?.revision) return false;
    const all = entries();
    all.set(text, { rounds, revision: (held?.revision ?? 0) + 1 });
    tidy(all);
    return true;
  },
};

/** The store of one call of a tool: the memory of this server, or the database where the stories are there. */
export const ownRoundStore = (): OwnRoundStore => (storiesInDatabase() ? hostedRoundStore() : MEMORY_STORE);

/** The fields a request and its answer share, the scene ids sorted. A base left out is not the same as null, which says "no base". */
export const roundsKey = ({ storyboardId, mode, sceneIds, baseVersionId }: RunAsk, editionId: string): OwnRoundKey => ({
  storyboardId,
  text: JSON.stringify([storyboardId, editionId, mode, sceneIds === undefined ? null : [...sceneIds].sort(), baseVersionId === undefined ? 'current' : baseVersionId]),
});
