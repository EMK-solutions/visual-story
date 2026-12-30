import { failOn } from '../story-store';
import { textHash } from './own-request';
import { OWN_ROUND_LIMITS, ownRoundsSchema, type OwnRoundKey, type OwnRoundStore } from './own-rounds';
import { storyRowFinder, type StoryRow } from './story-row';

/**
 * The rounds of the harness's own model on a hosted site, in the table `story_own_rounds` (ADR-027). Each person has
 * their own. `revision` tells a server that another one changed the entry since it was read.
 */

const UNIQUE_VIOLATION = '23505';

interface RoundsRow {
  state: unknown;
  revision: number;
}

const table = ({ owner }: StoryRow) => owner.client.from('story_own_rounds');
const oldestKept = (): string => new Date(Date.now() - OWN_ROUND_LIMITS.keptMs).toISOString();

/** The store of one call of a tool. */
export function hostedRoundStore(): OwnRoundStore {
  const findRow = storyRowFinder();
  const placeOf = ({ owner, rowId }: StoryRow, { text }: OwnRoundKey) => ({ story_id: rowId, user_id: owner.userId, key_hash: textHash(text) });
  return {
    async read(key) {
      const row = await findRow(key.storyboardId);
      if (row === null) return null;
      const place = placeOf(row, key);
      const { data, error } = await table(row).select('state, revision').match(place).gte('updated_at', oldestKept()).maybeSingle<RoundsRow>();
      failOn(error, 'the rounds were not read');
      if (data === null) return null;
      const read = ownRoundsSchema.safeParse(data.state);
      if (read.success) return { rounds: read.data, revision: data.revision };
      // Written by another version of the app. Left there it would hold the place, and no new request could begin.
      console.error('mcp: the rounds of a model could not be read and are removed');
      const removed = await table(row).delete().match(place).eq('revision', data.revision);
      failOn(removed.error, 'the rounds were not removed');
      return null;
    },

    async write(key, rounds, held) {
      const row = await findRow(key.storyboardId);
      if (row === null) throw new Error('The story is gone');
      const old = await table(row).delete().eq('story_id', row.rowId).eq('user_id', row.owner.userId).lt('updated_at', oldestKept());
      failOn(old.error, 'the old rounds were not removed');
      const place = placeOf(row, key);
      if (held === null) {
        const { error } = await table(row).insert({ ...place, state: rounds });
        if (error?.code === UNIQUE_VIOLATION) return false;
        failOn(error, 'the rounds were not written');
        return true;
      }
      const { data, error } = await table(row)
        .update({ state: rounds, revision: held.revision + 1 })
        .match(place)
        .eq('revision', held.revision)
        .select('revision');
      failOn(error, 'the rounds were not written');
      return data?.length === 1;
    },
  };
}
