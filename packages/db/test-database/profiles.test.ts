import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openPersonalAccess } from './content';
import { actingAs, createAccount, createTestDatabase, errorCode, migrate, type TestDatabase } from './database';

const NOT_ALLOWED = '42501';

let database: TestDatabase;
let client: pg.Client;
let ann: string;
let ben: string;

async function addPerson(name: string): Promise<string> {
  const id = await createAccount(client, { metadata: { name } });
  await openPersonalAccess(client, id);
  return id;
}

beforeAll(async () => {
  database = await createTestDatabase();
  client = await database.connect();
  ann = await addPerson('Ann');
  ben = await addPerson('Ben');
});

afterAll(async () => {
  await database?.drop();
});

describe('the table', () => {
  it('has the name and the picture, and nothing of billing', async () => {
    const { rows } = await client.query<{ name: string }>(
      `select column_name as name from information_schema.columns
       where table_schema = 'public' and table_name = 'profiles' order by 1`,
    );
    expect(rows.map((row) => row.name)).toEqual(['avatar_url', 'created_at', 'id', 'name', 'updated_at']);
  });

  it('is left without the subscriptions and the type of a plan', async () => {
    const { rows } = await client.query(
      "select to_regclass('public.subscriptions') as subscriptions, to_regtype('public.plan_type') as plan_type",
    );
    expect(rows).toEqual([{ subscriptions: null, plan_type: null }]);
  });
});

describe('a person', () => {
  it('reads only the own profile', async () => {
    await actingAs(client, 'authenticated', ann, async () => {
      const { rows } = await client.query('select id, name from public.profiles');
      expect(rows).toEqual([{ id: ann, name: 'Ann' }]);
    });
  });

  it('changes the own name and picture, and the time of the change moves', async () => {
    await actingAs(client, 'authenticated', ann, async () => {
      const { rows } = await client.query(
        `update public.profiles set name = 'Anna', avatar_url = 'https://example.com/a.png' where id = $1
         returning name, avatar_url, updated_at > created_at as moved`,
        [ann],
      );
      expect(rows).toEqual([{ name: 'Anna', avatar_url: 'https://example.com/a.png', moved: true }]);
    });
  });

  it('does not change the profile of another person', async () => {
    await actingAs(client, 'authenticated', ann, async () => {
      const { rowCount } = await client.query("update public.profiles set name = 'Mine' where id = $1", [ben]);
      expect(rowCount).toBe(0);
    });
  });

  it.each([
    ['change the id', 'update public.profiles set id = gen_random_uuid()'],
    ['change created_at', 'update public.profiles set created_at = now()'],
    ['change updated_at', 'update public.profiles set updated_at = now()'],
    ['add a profile', 'insert into public.profiles (id) values (gen_random_uuid())'],
    ['delete a profile', 'delete from public.profiles'],
  ])('cannot %s', async (_name, sql) => {
    await actingAs(client, 'authenticated', ann, async () => {
      expect(await errorCode(() => client.query(sql))).toBe(NOT_ALLOWED);
    });
  });
});

describe('anon', () => {
  it('cannot read a profile', async () => {
    await actingAs(client, 'anon', null, async () => {
      expect(await errorCode(() => client.query('select id from public.profiles'))).toBe(NOT_ALLOWED);
    });
  });
});

describe('a database that exists', () => {
  it('keeps the name of a person who had a plan', async () => {
    const old = await createTestDatabase({ before: 'remove_old_accounts' });
    try {
      const oldClient = await old.connect();
      const person = await createAccount(oldClient, { metadata: { name: 'Cleo' } });
      const { rowCount } = await oldClient.query("update public.profiles set plan = 'pro' where id = $1", [person]);
      expect(rowCount).toBe(1);

      await migrate(old);
      const { rows } = await oldClient.query('select name from public.profiles where id = $1', [person]);
      expect(rows).toEqual([{ name: 'Cleo' }]);
    } finally {
      await old.drop();
    }
  });
});
