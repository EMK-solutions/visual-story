import { createHash, randomUUID } from 'node:crypto';

import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { addPersonWithWorkspace, addToWorkspace, type PersonWithWorkspace } from './content';
import { actingAs, createTestDatabase, errorCode, type TestDatabase } from './database';

const NOT_ALLOWED = '42501';
const CHECK_FAILED = '23514';
const RUN_ID = 'run-0123456789ab';
const KEY = createHash('sha256').update('a request').digest('hex');
const ADD_RUN = "insert into public.story_generation_runs (story_id, run_id, state, is_running) values ($1, $2, '{}', true)";
const ADD_ROUNDS = "insert into public.story_own_rounds (story_id, key_hash, state) values ($1, $2, '{}')";

let database: TestDatabase;
let client: pg.Client;
let ann: PersonWithWorkspace;
/** Somebody with a workspace of the own. */
let ben: PersonWithWorkspace;
/** Member and guest of Ann's workspace. */
let max: string;
let gus: string;
/** With a run, and rounds of Ann. */
let storyId: string;
let emptyStoryId: string;

const as = <T>(personId: string, work: () => Promise<T>): Promise<T> => actingAs(client, 'authenticated', personId, work);
const count = async (sql: string, values: unknown[] = [storyId]): Promise<number | null> => (await client.query(sql, values)).rowCount;
const code = (sql: string, values: unknown[]): Promise<string | null> => errorCode(() => client.query(sql, values));

async function addStory(): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    "insert into public.stories (workspace_id, slug, name, document) values ($1, $2, 'Story', '{}') returning id",
    [ann.workspaceId, `plan-${randomUUID()}`],
  );
  const id = rows[0]?.id;
  if (id === undefined) throw new Error('No story');
  return id;
}

beforeAll(async () => {
  database = await createTestDatabase();
  client = await database.connect();
  ann = await addPersonWithWorkspace(client);
  ben = await addPersonWithWorkspace(client);
  max = await addToWorkspace(client, ann.workspaceId, 'member');
  gus = await addToWorkspace(client, ann.workspaceId, 'guest');
});

beforeEach(async () => {
  storyId = await addStory();
  emptyStoryId = await addStory();
  await client.query(ADD_RUN, [storyId, RUN_ID]);
  await client.query("insert into public.story_own_rounds (story_id, user_id, key_hash, state) values ($1, $2, $3, '{}')", [storyId, ann.id, KEY]);
});

afterAll(async () => {
  await database?.drop();
});

describe('a generation run', () => {
  const change = () => count('update public.story_generation_runs set is_running = false where story_id = $1');
  const remove = () => count('delete from public.story_generation_runs where story_id = $1');

  it('is read by everybody in the workspace, and by nobody else', async () => {
    for (const [person, rows] of [[ann.id, 1], [max, 1], [gus, 1], [ben.id, 0]] as const) {
      await as(person, async () => expect(await count('select from public.story_generation_runs where story_id = $1')).toBe(rows));
    }
  });

  it('is added, changed and deleted by members, and neither by a guest nor by a stranger', async () => {
    await as(max, async () => {
      expect(await code(ADD_RUN, [emptyStoryId, RUN_ID])).toBeNull();
      expect([await change(), await remove()]).toEqual([1, 1]);
    });
    for (const person of [gus, ben.id]) {
      await as(person, async () => {
        expect(await code(ADD_RUN, [emptyStoryId, RUN_ID])).toBe(NOT_ALLOWED);
        expect([await change(), await remove()]).toEqual([0, 0]);
      });
    }
  });

  it('works for an app that a member has connected', async () => {
    await actingAs(client, 'authenticated', max, async () => {
      expect(await code(ADD_RUN, [emptyStoryId, RUN_ID])).toBeNull();
      expect([await change(), await remove()]).toEqual([1, 1]);
    }, randomUUID());
  });

  // `write` of `hosted-runs.ts` in the story app: a late write must not replace a newer one.
  it('takes a state only when it is not older than the one that is there', async () => {
    const write = (seenAt: number) =>
      count(`update public.story_generation_runs set state = $2 where story_id = $1 and run_id = $3 and state->>'seenAt' <= $4`,
        [storyId, JSON.stringify({ seenAt }), RUN_ID, String(seenAt)]);
    const now = 1_798_550_000_000;
    await client.query('update public.story_generation_runs set state = $2 where story_id = $1', [storyId, JSON.stringify({ seenAt: now })]);
    await as(max, async () => {
      expect([await write(now - 1), await write(now), await write(now + 1), await write(now)]).toEqual([0, 1, 1, 0]);
    });
  });

  it('cannot be moved to another story, and there is one at a time', async () => {
    await as(max, async () => {
      expect(await code('update public.story_generation_runs set story_id = $2 where story_id = $1', [storyId, emptyStoryId])).toBe(NOT_ALLOWED);
      expect(await code(ADD_RUN, [storyId, 'run-ba9876543210'])).toBe('23505');
    });
  });

  it('refuses an id of another form', async () => {
    for (const id of ['', 'run-1', 'run-0123456789AB', `${RUN_ID}c`]) {
      expect(await code(ADD_RUN, [emptyStoryId, id])).toBe(CHECK_FAILED);
    }
  });
});

describe('the rounds of a person', () => {
  const read = () => count('select from public.story_own_rounds where story_id = $1');
  const change = () => count('update public.story_own_rounds set revision = revision + 1 where story_id = $1');
  const remove = () => count('delete from public.story_own_rounds where story_id = $1');

  it('are seen, changed and deleted by nobody else, also not in the same workspace', async () => {
    await as(ann.id, async () => expect([await read(), await change(), await remove()]).toEqual([1, 1, 1]));
    for (const person of [max, gus, ben.id]) {
      await as(person, async () => expect([await read(), await change(), await remove()]).toEqual([0, 0, 0]));
    }
  });

  it('stand beside those of another person with the same key, also of a guest', async () => {
    for (const person of [max, gus]) {
      await as(person, async () => {
        expect(await code(ADD_ROUNDS, [storyId, KEY])).toBeNull();
        expect([await read(), await change(), await remove()]).toEqual([1, 1, 1]);
      });
    }
  });

  it('are not added by a stranger, nor in the name of somebody else', async () => {
    await as(ben.id, async () => expect(await code(ADD_ROUNDS, [storyId, KEY])).toBe(NOT_ALLOWED));
    await as(max, async () => {
      const sql = "insert into public.story_own_rounds (story_id, user_id, key_hash, state) values ($1, $2, $3, '{}')";
      expect(await code(sql, [emptyStoryId, ann.id, KEY])).toBe(NOT_ALLOWED);
    });
  });

  it('work for an app of the person', async () => {
    await actingAs(client, 'authenticated', gus, async () => {
      expect(await code(ADD_ROUNDS, [storyId, KEY])).toBeNull();
      expect([await read(), await change(), await remove()]).toEqual([1, 1, 1]);
    }, randomUUID());
  });

  it('cannot be moved to another story, person or key', async () => {
    await as(ann.id, async () => {
      for (const [column, value] of [['story_id', emptyStoryId], ['user_id', max], ['key_hash', '0'.repeat(64)]] as const) {
        expect(await code(`update public.story_own_rounds set ${column} = $2 where story_id = $1`, [storyId, value])).toBe(NOT_ALLOWED);
      }
    });
  });

  it('refuse a key of another form', async () => {
    await as(ann.id, async () => {
      for (const key of ['', KEY.slice(1), KEY.toUpperCase(), `${KEY}0`]) {
        expect(await code(ADD_ROUNDS, [emptyStoryId, key])).toBe(CHECK_FAILED);
      }
    });
  });
});

describe.each(['story_generation_runs', 'story_own_rounds'])('%s', (table) => {
  it('goes with its story', async () => {
    await client.query('delete from public.stories where id = $1', [storyId]);
    expect(await count(`select from public.${table} where story_id = $1`)).toBe(0);
  });

  it('says when it was changed last', async () => {
    await client.query(`alter table public.${table} disable trigger user`);
    await client.query(`update public.${table} set updated_at = '2026-01-01' where story_id = $1`, [storyId]);
    await client.query(`alter table public.${table} enable trigger user`);
    await as(ann.id, async () => {
      expect(await count(`update public.${table} set state = '{"n":1}' where story_id = $1`)).toBe(1);
      expect(await count(`select from public.${table} where story_id = $1 and updated_at = now()`)).toBe(1);
    });
  });
});
