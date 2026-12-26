import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addPersonWithWorkspace, addToWorkspace, type PersonWithWorkspace } from './content';
import { actingAs, createTestDatabase, errorCode, type TestDatabase } from './database';

const NOT_ALLOWED = '42501';
const CHILDREN = ['story_versions', 'story_voices', 'story_recording_words', 'story_voice_runs'] as const;

let database: TestDatabase;
let client: pg.Client;
let ann: PersonWithWorkspace;
/** Somebody with a workspace of the own. */
let ben: PersonWithWorkspace;
/** Member and guest of Ann's workspace. */
let max: string;
let gus: string;
let storyId: string;

const as = <T>(personId: string, work: () => Promise<T>): Promise<T> => actingAs(client, 'authenticated', personId, work);
const count = async (sql: string, values: unknown[] = [storyId]): Promise<number | null> => (await client.query(sql, values)).rowCount;

async function addStory(workspaceId: string, authorId: string, slug: string): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    `insert into public.stories (workspace_id, slug, name, document, created_by_user_id) values ($1, $2, 'Story', '{"b":1,"a":2}', $3) returning id`,
    [workspaceId, slug, authorId],
  );
  const id = rows[0]?.id;
  if (id === undefined) throw new Error('No story');
  return id;
}

/** Saves as the app does; one new version when `version` is given. */
async function save(revision: number, version?: string): Promise<boolean | undefined> {
  const versions = version === undefined ? [] : [{ version_id: version, answer: 'x', project: { z: 1, a: 2 }, prompt: null }];
  const { rows } = await client.query<{ saved: boolean }>('select public.save_story($1, $2, $3, $4, $5) as saved', [storyId, revision, 'New', '{"n":1}', JSON.stringify(versions)]);
  return rows[0]?.saved;
}

beforeAll(async () => {
  database = await createTestDatabase();
  client = await database.connect();
  ann = await addPersonWithWorkspace(client);
  ben = await addPersonWithWorkspace(client);
  max = await addToWorkspace(client, ann.workspaceId, 'member');
  gus = await addToWorkspace(client, ann.workspaceId, 'guest');
  storyId = await addStory(ann.workspaceId, ann.id, 'plan-aaaaaa');
  await client.query("insert into public.story_versions (story_id, version_id, answer) values ($1, 'v1', 'x')", [storyId]);
  await client.query("insert into public.story_voices (story_id, document) values ($1, '{}')", [storyId]);
  await client.query("insert into public.story_recording_words (story_id, recording_id, words) values ($1, 'r1', '{}')", [storyId]);
  await client.query("insert into public.story_voice_runs (story_id, state, is_running) values ($1, '{}', false)", [storyId]);
});

afterAll(async () => {
  await database?.drop();
});

describe('a story', () => {
  it('is read by everybody in the workspace, with all that belongs to it, and by nobody else', async () => {
    for (const [person, rows] of [[ann.id, 1], [max, 1], [gus, 1], [ben.id, 0]] as const) {
      await as(person, async () => {
        expect(await count('select from public.stories where id = $1')).toBe(rows);
        for (const table of CHILDREN) expect(await count(`select from public.${table} where story_id = $1`)).toBe(rows);
      });
    }
  });

  it('is changed by members, and neither by a guest nor by a stranger', async () => {
    await as(max, async () => {
      expect(await save(1, 'v2')).toBe(true);
      expect(await count('update public.story_voices set revision = 2 where story_id = $1')).toBe(1);
      expect(await count("update public.story_recording_words set words = '[]' where story_id = $1")).toBe(1);
      expect(await count('update public.story_voice_runs set stop_requested = true where story_id = $1')).toBe(1);
      expect(await count('delete from public.stories where id = $1')).toBe(1);
    });
    for (const person of [gus, ben.id]) {
      await as(person, async () => {
        expect(await save(1, 'v2')).toBe(false);
        expect(await count('update public.story_voices set revision = 2 where story_id = $1')).toBe(0);
        expect(await count('update public.story_voice_runs set stop_requested = true where story_id = $1')).toBe(0);
        expect(await count('delete from public.story_recording_words where story_id = $1')).toBe(0);
        expect(await count('delete from public.stories where id = $1')).toBe(0);
        expect(await errorCode(() => count("insert into public.story_versions (story_id, version_id, answer) values ($1, 'v9', 'x')"))).toBe(NOT_ALLOWED);
        expect(await errorCode(() => addStory(ann.workspaceId, person, 'other-bbbbbb'))).toBe(NOT_ALLOWED);
      });
    }
  });

  it('loses its versions only by the hand of a member', async () => {
    const remove = () => count("delete from public.story_versions where story_id = $1 and version_id in ('v1')");
    await as(max, async () => expect(await remove()).toBe(1));
    for (const person of [gus, ben.id]) await as(person, async () => expect(await remove()).toBe(0));
  });

  it('cannot be moved to another workspace, nor made in the name of somebody else', async () => {
    await as(ann.id, async () => {
      expect(await errorCode(() => count('update public.stories set workspace_id = $2 where id = $1', [storyId, ben.workspaceId]))).toBe(NOT_ALLOWED);
      expect(await errorCode(() => addStory(ann.workspaceId, max, 'other-bbbbbb'))).toBe(NOT_ALLOWED);
    });
  });

  it('can have the same name in the address in two workspaces', async () => {
    await as(ben.id, async () => {
      expect(await errorCode(() => addStory(ben.workspaceId, ben.id, 'plan-aaaaaa'))).toBeNull();
    });
  });
});

describe('save_story', () => {
  it('saves the document and its new version, and refuses a state that is old', async () => {
    await as(ann.id, async () => {
      expect(await save(1, 'v2')).toBe(true);
      expect(await save(1, 'v3')).toBe(false);
      const { rows } = await client.query("select version_id, project::text as project, prompt from public.story_versions where story_id = $1 order by 1", [storyId]);
      // The keys keep their order.
      expect(rows).toEqual([{ version_id: 'v1', project: null, prompt: null }, { version_id: 'v2', project: '{"z":1,"a":2}', prompt: null }]);
      expect((await client.query('select name, revision from public.stories where id = $1', [storyId])).rows).toEqual([{ name: 'New', revision: 2 }]);
    });
  });
});

describe('the folder of a sound', () => {
  it('names its workspace, and any other name none', async () => {
    const of = async (name: string): Promise<unknown> => (await client.query('select public.workspace_of_sound($1) as id', [name])).rows[0]?.id;
    expect(await of(`${ann.workspaceId}/x/r1.wav`)).toBe(ann.workspaceId);
    for (const name of ['r1.wav', 'x/r1.wav', `../${ann.workspaceId}/r1.wav`, '']) expect(await of(name)).toBeNull();
  });
});
