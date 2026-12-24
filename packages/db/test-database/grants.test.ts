import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestDatabase, type TestDatabase } from './database';

/** These two still have the automatic grants of Supabase. The migration that removes billing sets theirs. */
const WITHOUT_OWN_GRANTS = ['profiles', 'subscriptions'];

let database: TestDatabase;
let client: pg.Client;

beforeAll(async () => {
  database = await createTestDatabase();
  client = await database.connect();
});

afterAll(async () => {
  await database?.drop();
});

/** The names that a query over the catalog finds. Each test expects none, so a failure lists what is wrong. */
async function names(sql: string, values: unknown[] = []): Promise<string[]> {
  const { rows } = await client.query<{ name: string }>(sql, values);
  return rows.map((row) => row.name);
}

/** Tables and views of `public` on which this role has one of these rights. */
function tablesWithRight(role: string, tableRights: string, columnRights: string): Promise<string[]> {
  return names(
    `select relname as name from pg_class
     where relnamespace = 'public'::regnamespace and relkind in ('r', 'p', 'v', 'm', 'f') and relname <> all ($4)
       and (has_table_privilege($1, oid, $2) or has_any_column_privilege($1, oid, $3))
     order by 1`,
    [role, tableRights, columnRights, WITHOUT_OWN_GRANTS],
  );
}

describe('every table in public', () => {
  it('is found by these checks', async () => {
    const tables = await names("select tablename as name from pg_tables where schemaname = 'public'");
    expect(tables).toEqual(expect.arrayContaining(['presentations', 'workspaces', ...WITHOUT_OWN_GRANTS]));
  });

  it('has row security on', async () => {
    expect(await names("select tablename as name from pg_tables where schemaname = 'public' and not rowsecurity")).toEqual([]);
  });

  it('gives nothing to anon', async () => {
    const all = 'select, insert, update, delete, truncate, references, trigger';
    expect(await tablesWithRight('anon', all, 'select, insert, update, references')).toEqual([]);
  });

  it('gives no truncate, references or trigger to authenticated', async () => {
    expect(await tablesWithRight('authenticated', 'truncate, references, trigger', 'references')).toEqual([]);
  });
});

describe('every function in public', () => {
  it('is closed for anon, except the functions of triggers', async () => {
    const open = await names(
      `select oid::regprocedure::text as name from pg_proc
       where pronamespace = 'public'::regnamespace and prorettype <> 'trigger'::regtype
         and has_function_privilege('anon', oid, 'execute')`,
    );
    expect(open).toEqual([]);
  });

  it('has a fixed search_path when it runs with the rights of its owner', async () => {
    const loose = await names(
      `select oid::regprocedure::text as name from pg_proc
       where pronamespace = 'public'::regnamespace and prosecdef
         and not exists (select from unnest(proconfig) setting where setting like 'search_path=%')`,
    );
    expect(loose).toEqual([]);
  });
});
