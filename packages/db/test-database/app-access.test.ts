import { randomUUID } from 'node:crypto';

import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { addContent, addPersonWithWorkspace, type Content, type PersonWithWorkspace } from './content';
import { actingAs, createTestDatabase, errorCode, type TestDatabase } from './database';

const NOT_ALLOWED = '42501';

/** An app that a person has connected may do something with these. */
const STORY_TABLES = [
  'stories', 'story_versions', 'story_voices', 'story_recording_words', 'story_generation_runs', 'story_own_rounds',
];
/** These give an app nothing. */
const CLOSED_TABLES = [
  'profiles', 'presentations', 'slides', 'smart_list_sources', 'voice_configs', 'exports', 'published_presentations',
  'presentation_views', 'story_voice_runs',
];
/** An app reads here what the person reads: `@emk/accounts` allows no further policy on its tables. */
const ACCOUNT_TABLES = ['tenants', 'tenant_members', 'workspaces', 'workspace_members'];

const HOW_TO_SORT = `A signed-in person has a right on a table that is in no list of this test. Decide what an app that the
person has connected (Claude Code, Codex) may do with it. Nothing: give it the policy "Apps have no access", as in
20261229130000_app_access.sql, and add it to CLOSED_TABLES. Something: add it to STORY_TABLES and test what it may do.`;

let database: TestDatabase;
let client: pg.Client;
let ann: PersonWithWorkspace;
let ben: PersonWithWorkspace;
let content: Content;
let storyId: string;

const inBrowser = <T>(person: PersonWithWorkspace, work: () => Promise<T>): Promise<T> =>
  actingAs(client, 'authenticated', person.id, work);
const byApp = <T>(person: PersonWithWorkspace, work: () => Promise<T>): Promise<T> =>
  actingAs(client, 'authenticated', person.id, work, randomUUID());
const count = async (sql: string, values: unknown[] = []): Promise<number | null> => (await client.query(sql, values)).rowCount;

async function tablesWithRows(tables: string[]): Promise<string[]> {
  const found: string[] = [];
  for (const table of tables) if (await count(`select from public.${table}`)) found.push(table);
  return found;
}

async function addStory(slug: string): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    `insert into public.stories (workspace_id, slug, name, document, created_by_user_id)
     values ($1, $2, 'Story', '{}', $3) returning id`,
    [ann.workspaceId, slug, ann.id],
  );
  const id = rows[0]?.id;
  if (id === undefined) throw new Error('No story');
  return id;
}

async function saveWithVersion(): Promise<unknown> {
  const { rows } = await client.query<{ saved: boolean }>(
    `select public.save_story($1, 1, 'New', '{}', '[{"version_id":"v2","answer":"x"}]') as saved`,
    [storyId],
  );
  return rows[0]?.saved;
}

beforeAll(async () => {
  database = await createTestDatabase();
  client = await database.connect();
  ann = await addPersonWithWorkspace(client);
  ben = await addPersonWithWorkspace(client);
  content = await addContent(client, ann.workspaceId, ann.id);
  await client.query('insert into public.exports (user_id, presentation_id) values ($1, $2)', [ann.id, content.ids.presentations]);
  storyId = await addStory('plan-aaaaaa');
  await client.query("insert into public.story_versions (story_id, version_id, answer) values ($1, 'v1', 'x')", [storyId]);
  await client.query("insert into public.story_voices (story_id, document) values ($1, '{}')", [storyId]);
  await client.query("insert into public.story_recording_words (story_id, recording_id, words) values ($1, 'r1', '[]')", [storyId]);
  await client.query("insert into public.story_voice_runs (story_id, state, is_running) values ($1, '{}', false)", [storyId]);
});

afterAll(async () => {
  await database?.drop();
});

describe('the tables', () => {
  it('are all sorted: open to an app, closed to it, or of the accounts', async () => {
    const { rows } = await client.query<{ name: string }>(
      `select relname as name from pg_class
       where relnamespace = 'public'::regnamespace and relkind in ('r', 'p', 'v', 'm', 'f')
         and (has_table_privilege('authenticated', oid, 'select, insert, update, delete')
           or has_any_column_privilege('authenticated', oid, 'select, insert, update'))`,
    );
    const sorted = [...STORY_TABLES, ...CLOSED_TABLES, ...ACCOUNT_TABLES].sort();
    expect(rows.map((row) => row.name).sort(), HOW_TO_SORT).toEqual(sorted);
  });
});

describe('an app of a person', () => {
  it('sees no row of a closed table, although the person does', async () => {
    expect(await inBrowser(ann, () => tablesWithRows(CLOSED_TABLES))).toEqual(CLOSED_TABLES);
    expect(await byApp(ann, () => tablesWithRows(CLOSED_TABLES))).toEqual([]);
  });

  it('adds no row to a closed table, although the person does', async () => {
    // Without the tables to which the person adds nothing either.
    const inserts = (presentationId: string, freeStoryId: string): [string, unknown[]][] => [
      ['insert into public.presentations (workspace_id, created_by_user_id) values ($1, $2)', [ann.workspaceId, ann.id]],
      ["insert into public.smart_list_sources (workspace_id, name) values ($1, 'List')", [ann.workspaceId]],
      ['insert into public.slides (presentation_id) values ($1)', [presentationId]],
      ["insert into public.voice_configs (presentation_id, voice_id) values ($1, 'voice')", [presentationId]],
      ['insert into public.exports (user_id) values ($1)', [ann.id]],
      ["insert into public.published_presentations (presentation_id, share_id) values ($1, 'free')", [presentationId]],
      ["insert into public.story_voice_runs (story_id, state, is_running) values ($1, '{}', true)", [freeStoryId]],
    ];
    const { rows } = await client.query<{ id: string }>(
      'insert into public.presentations (workspace_id, created_by_user_id) values ($1, $2) returning id',
      [ann.workspaceId, ann.id],
    );
    const rowsToAdd = inserts(rows[0]?.id ?? '', await addStory('free-bbbbbb'));
    const codes = async (): Promise<(string | null)[]> => {
      const found: (string | null)[] = [];
      for (const [sql, values] of rowsToAdd) found.push(await errorCode(() => client.query(sql, values)));
      return found;
    };
    expect(await inBrowser(ann, codes)).toEqual(rowsToAdd.map(() => null));
    expect(await byApp(ann, codes)).toEqual(rowsToAdd.map(() => NOT_ALLOWED));
  });

  it('changes and deletes nothing in a closed table', async () => {
    const changes = async (): Promise<(number | null)[]> => [
      await count("update public.profiles set name = 'New'"),
      await count("update public.presentations set name = 'New' where id = $1", [content.ids.presentations]),
      await count('update public.story_voice_runs set stop_requested = true where story_id = $1', [storyId]),
      await count('delete from public.presentations where id = $1', [content.ids.presentations]),
    ];
    expect(await inBrowser(ann, changes)).toEqual([1, 1, 1, 1]);
    expect(await byApp(ann, changes)).toEqual([0, 0, 0, 0]);
  });

  it('reads the account tables, and changes nothing there', async () => {
    await byApp(ann, async () => {
      expect(await tablesWithRows(ACCOUNT_TABLES)).toEqual(ACCOUNT_TABLES);
      for (const table of ACCOUNT_TABLES) {
        expect(await errorCode(() => client.query(`delete from public.${table}`))).toBe(NOT_ALLOWED);
      }
    });
  });

  it('reads, adds and changes stories, and saves a new version', async () => {
    await byApp(ann, async () => {
      expect(await count('select from public.stories where id = $1', [storyId])).toBe(1);
      await addStory('by-an-app');
      expect(await count("update public.stories set name = 'Other' where id = $1", [storyId])).toBe(1);
      expect(await saveWithVersion()).toBe(true);
      expect(await count('select from public.story_versions where story_id = $1', [storyId])).toBe(2);
    });
  });

  it('deletes no story and no version, although the person does', async () => {
    const remove = async (): Promise<(number | null)[]> => [
      await count('delete from public.story_versions where story_id = $1', [storyId]),
      await count('delete from public.stories where id = $1', [storyId]),
    ];
    expect(await inBrowser(ann, remove)).toEqual([1, 1]);
    expect(await byApp(ann, remove)).toEqual([0, 0]);
  });

  it('reads the voices and the words of recordings, and does nothing else with them', async () => {
    const free = await addStory('no-voice-cccccc');
    const tables = ['story_voices', 'story_recording_words'];
    const write = async (): Promise<unknown[]> => [
      await count('update public.story_voices set revision = 2 where story_id = $1', [storyId]),
      await count("update public.story_recording_words set words = '{}' where story_id = $1", [storyId]),
      await count('delete from public.story_recording_words where story_id = $1', [storyId]),
      await errorCode(() => client.query("insert into public.story_voices (story_id, document) values ($1, '{}')", [free])),
      await errorCode(() =>
        client.query("insert into public.story_recording_words (story_id, recording_id, words) values ($1, 'r2', '[]')", [free])),
    ];
    expect(await inBrowser(ann, write)).toEqual([1, 1, 1, null, null]);
    await byApp(ann, async () => {
      expect(await tablesWithRows(tables)).toEqual(tables);
      expect(await write()).toEqual([0, 0, 0, NOT_ALLOWED, NOT_ALLOWED]);
    });
  });

  it('opens the workspace of the person', async () => {
    const { rows } = await byApp(ann, () => client.query('select workspace_id from public.ensure_personal_access()'));
    expect(rows).toEqual([{ workspace_id: ann.workspaceId }]);
  });

  it('of somebody else sees nothing of the story', async () => {
    await byApp(ben, async () => {
      expect(await tablesWithRows([...STORY_TABLES, ...CLOSED_TABLES])).toEqual([]);
      expect(await saveWithVersion()).toBe(false);
      expect(await errorCode(() => addStory('foreign'))).toBe(NOT_ALLOWED);
    });
  });
});

describe('is_app_request', () => {
  const ask = async (): Promise<unknown> => (await client.query('select public.is_app_request() as is_app')).rows[0]?.is_app;

  it('is true with a client in the token, and else false', async () => {
    expect(await byApp(ann, ask)).toBe(true);
    expect(await inBrowser(ann, ask)).toBe(false);
    expect(await actingAs(client, 'service_role', null, ask)).toBe(false);
  });

  it('runs once for a statement, not for each row', async () => {
    const plan = await inBrowser(ann, async () => (await client.query('explain select * from public.presentations')).rows);
    expect(JSON.stringify(plan)).toMatch(/InitPlan/);
  });
});

describe('a token without `client_id`, by its session', () => {
  const closed = CLOSED_TABLES;
  let authServer: pg.Client;
  const withSession = <T>(sessionId: string, work: () => Promise<T>): Promise<T> =>
    actingAs(client, 'authenticated', ann.id, work, undefined, sessionId);
  const ask = async (): Promise<unknown> => (await client.query('select public.is_app_request() as is_app')).rows[0]?.is_app;
  async function addSession(columns: Record<string, string>): Promise<string> {
    const row = { id: randomUUID(), user_id: ann.id, ...columns };
    const names = Object.keys(row);
    await authServer.query(`insert into auth.sessions (${names.join(', ')}) values (${names.map((_, at) => `$${at + 1}`).join(', ')})`, Object.values(row));
    return row.id;
  }

  // The auth server makes this table at its start, and it does not run here: only what the function reads, with its rights.
  beforeAll(async () => {
    authServer = await database.connect('supabase_auth_admin');
  });
  beforeEach(async () => {
    await authServer.query(`
      drop table if exists auth.sessions;
      create table auth.sessions (id uuid primary key, user_id uuid not null, oauth_client_id uuid);
      alter table auth.sessions enable row level security;
      grant select on auth.sessions to postgres;`);
  });

  it('is one of the browser when the session names no app', async () => {
    const session = await addSession({});
    expect(await withSession(session, ask)).toBe(false);
    expect(await withSession(session, () => tablesWithRows(closed))).toEqual(closed);
  });

  it('is one of an app when the session names it, and then reaches what an app reaches', async () => {
    const session = await addSession({ oauth_client_id: randomUUID() });
    expect(await withSession(session, ask)).toBe(true);
    await withSession(session, async () => {
      expect(await tablesWithRows(closed)).toEqual([]);
      expect(await count('delete from public.story_versions where story_id = $1', [storyId])).toBe(0);
      expect(await count('delete from public.stories where id = $1', [storyId])).toBe(0);
      expect(await saveWithVersion()).toBe(true);
    });
  });

  it('counts as one of an app when the session has ended', async () => {
    expect(await withSession(randomUUID(), ask)).toBe(true);
  });

  it('goes by its own session only, and gives nobody a look at the sessions', async () => {
    await addSession({ oauth_client_id: randomUUID() });
    const own = await addSession({});
    expect(await withSession(own, ask)).toBe(false);
    expect(await withSession(own, () => errorCode(() => client.query('select from auth.sessions')))).toBe(NOT_ALLOWED);
  });

  it('goes by the claim alone when the auth server has no such column, or no such table', async () => {
    const session = await addSession({});
    await authServer.query('alter table auth.sessions drop column oauth_client_id');
    expect(await withSession(session, ask)).toBe(false);
    expect(await byApp(ann, ask)).toBe(true);
    await authServer.query('drop table auth.sessions');
    expect(await withSession(session, ask)).toBe(false);
    expect(await byApp(ann, ask)).toBe(true);
  });
});
