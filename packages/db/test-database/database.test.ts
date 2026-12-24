import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { actingAs, createAccount, createTestDatabase, errorCode, migrate, type TestDatabase } from './database';

const SECOND_MIGRATION = 'new_user_search_path';
const UNDEFINED_TABLE = '42P01';

let database: TestDatabase;
let client: pg.Client;

beforeAll(async () => {
  database = await createTestDatabase();
  client = await database.connect();
});

afterAll(async () => {
  await database?.drop();
});

async function migrationNames(from: pg.Client): Promise<string[]> {
  const { rows } = await from.query<{ name: string }>(
    'select name from supabase_migrations.schema_migrations order by version',
  );
  return rows.map((row) => row.name);
}

async function currentPerson(): Promise<string | null | undefined> {
  const { rows } = await client.query<{ uid: string | null }>('select auth.uid() as uid');
  return rows[0]?.uid;
}

async function hasTable(from: pg.Client, table: string): Promise<boolean> {
  const { rows } = await from.query<{ found: boolean }>('select to_regclass($1) is not null as found', [table]);
  return rows[0]?.found ?? false;
}

describe('createTestDatabase', () => {
  it('runs all migrations', async () => {
    expect((await migrationNames(client)).slice(0, 2)).toEqual(['initial_schema', SECOND_MIGRATION]);
    expect(await hasTable(client, 'public.presentations')).toBe(true);
  });

  it('connects as the role of the migrations, which is no superuser', async () => {
    const { rows } = await client.query('select current_user::text as name, rolsuper from pg_roles where rolname = current_user');
    expect(rows).toEqual([{ name: 'postgres', rolsuper: false }]);
  });

  it('makes databases that do not see the tables of each other', async () => {
    const other = await createTestDatabase();
    try {
      const otherClient = await other.connect();
      await otherClient.query('create table public.only_here (id int)');
      expect(await hasTable(otherClient, 'public.only_here')).toBe(true);
      expect(await hasTable(client, 'public.only_here')).toBe(false);
    } finally {
      await other.drop();
    }
  });

  it('refuses a name that no migration has', async () => {
    await expect(createTestDatabase({ before: 'no_such_file' })).rejects.toThrow('No migration is called no_such_file');
  });

  it('stops in front of the named file, and migrate runs the rest once', async () => {
    const old = await createTestDatabase({ before: SECOND_MIGRATION });
    try {
      const oldClient = await old.connect();
      expect(await migrationNames(oldClient)).toEqual(['initial_schema']);

      await migrate(old);
      const names = await migrationNames(oldClient);
      expect(names).toEqual(await migrationNames(client));

      // A second run of the first file would fail, because its tables exist.
      await migrate(old);
      expect(await migrationNames(oldClient)).toEqual(names);
    } finally {
      await old.drop();
    }
  });
});

describe('actingAs', () => {
  it('acts as the role and the person', async () => {
    const person = await createAccount(client);
    const seen = await actingAs(client, 'authenticated', person, async () => {
      const { rows } = await client.query<{ role: string }>('select current_user::text as role');
      return { role: rows[0]?.role, person: await currentPerson() };
    });
    expect(seen).toEqual({ role: 'authenticated', person });
  });

  it('has no person without an id, and none is left afterwards', async () => {
    expect(await actingAs(client, 'anon', null, currentPerson)).toBeNull();
    expect(await currentPerson()).toBeNull();
  });

  it('leaves no row behind', async () => {
    await client.query('create table public.notes (id int)');
    await client.query('grant select, insert on public.notes to service_role');
    const inside = await actingAs(client, 'service_role', null, async () => {
      await client.query('insert into public.notes values (1)');
      return (await client.query('select from public.notes')).rowCount;
    });
    expect(inside).toBe(1);
    expect((await client.query('select from public.notes')).rowCount).toBe(0);
  });
});

describe('errorCode', () => {
  it('gives the code of the error, and the next statement of the transaction works', async () => {
    const person = await createAccount(client);
    await actingAs(client, 'authenticated', person, async () => {
      expect(await errorCode(() => client.query('select from public.no_such_table'))).toBe(UNDEFINED_TABLE);
      expect(await currentPerson()).toBe(person);
    });
  });

  it('gives null without an error', async () => {
    expect(await errorCode(() => client.query('select 1'))).toBeNull();
  });

  it('works outside a transaction too', async () => {
    expect(await errorCode(() => client.query('select from public.no_such_table'))).toBe(UNDEFINED_TABLE);
    expect(await currentPerson()).toBeNull();
  });

  it('throws an error again that does not come from the database', async () => {
    await expect(errorCode(() => Promise.reject(new Error('a mistake in the test')))).rejects.toThrow('a mistake');
  });
});
