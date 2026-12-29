import type { RunAsk } from './run-target';

/**
 * The rounds of the harness's own model between its calls: which request it read, and its answers so far (ADR-027).
 * The route keeps no state and takes all answers of a run each time.
 */

const HOUR_MS = 3_600_000;
export const OWN_ROUND_LIMITS = {
  /** How long an entry is kept after its last use. */
  keptMs: 6 * HOUR_MS,
  /** The most entries; the oldest go first. */
  entries: 100,
} as const;

export interface OwnRounds {
  /** SHA-256 of the whole request text the model read. */
  requestHash: string;
  /** The base the request was made for: also when another version is current by now. Undefined: a run without a base. */
  basedOn: string | null | undefined;
  /** The answers so far, at most 2. */
  answers: string[];
  /** Milliseconds. */
  usedAt: number;
}

export interface OwnRoundStore {
  read(key: string): Promise<OwnRounds | null>;
  /** Also lets go of entries that are too old or too many. */
  write(key: string, rounds: OwnRounds): Promise<void>;
  remove(key: string): Promise<void>;
}

const ROUNDS = Symbol.for('visualstory.own-model-rounds');

/** On `globalThis`, because every route can have its own copy of this module. */
function entries(): Map<string, OwnRounds> {
  const holder = globalThis as { [ROUNDS]?: Map<string, OwnRounds> };
  return (holder[ROUNDS] ??= new Map());
}

/** Removes what is too old, then the oldest of what is too much. */
function tidy(all: Map<string, OwnRounds>): void {
  const oldestFirst = [...all].sort(([, one], [, other]) => one.usedAt - other.usedAt);
  const tooMany = all.size - OWN_ROUND_LIMITS.entries;
  oldestFirst.forEach(([key, { usedAt }], index) => {
    if (index < tooMany || Date.now() - usedAt > OWN_ROUND_LIMITS.keptMs) all.delete(key);
  });
}

const MEMORY_STORE: OwnRoundStore = {
  read: async (key) => entries().get(key) ?? null,
  write: async (key, rounds) => {
    const all = entries();
    all.set(key, rounds);
    tidy(all);
  },
  remove: async (key) => {
    entries().delete(key);
  },
};

/** The store of this server: its memory. */
export const ownRoundStore = (): OwnRoundStore => MEMORY_STORE;

/** The fields a request and its answer share, the scene ids sorted. A base left out is not the same as null, which says "no base". */
export const roundsKey = ({ storyboardId, mode, sceneIds, baseVersionId }: RunAsk, editionId: string): string =>
  JSON.stringify([storyboardId, editionId, mode, sceneIds === undefined ? null : [...sceneIds].sort(), baseVersionId === undefined ? 'current' : baseVersionId]);
