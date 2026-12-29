import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createAccount, createTestDatabase, migrate, type TestDatabase } from './database';

async function countRows(client: pg.Client, table: string): Promise<number> {
  const { rows } = await client.query<{ count: number }>(`select count(*)::int as count from ${table}`);
  return rows[0]?.count ?? 0;
}

async function schemaDifferences(client: pg.Client): Promise<unknown[]> {
  return (await client.query('select * from public.accounts_schema_differences()')).rows;
}

describe('the account tables', () => {
  let database: TestDatabase;
  let client: pg.Client;

  beforeAll(async () => {
    database = await createTestDatabase();
    client = await database.connect();
  });

  afterAll(async () => {
    await database?.drop();
  });

  it('are as @emk/accounts released them', async () => {
    expect(await schemaDifferences(client)).toEqual([]);
  });

  it('replace the old ones', async () => {
    const { rows } = await client.query(`
      select to_regclass('public.tenant_memberships') as memberships,
        to_regproc('public.handle_new_user') as sign_up_function,
        to_regtype('public.member_role') as roles,
        (select array_agg(tgname::text order by tgname) from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal) as triggers
    `);
    // The two of the migration no_passwords, and none that makes accounts at a sign-up.
    const triggers = ['no_password_at_sign_up', 'no_password_later'];
    expect(rows).toEqual([{ memberships: null, sign_up_function: null, roles: null, triggers }]);
  });

  // A rule of this product on an account table could stop everybody after the first person.
  it('take more than one new person', async () => {
    for (let person = 0; person < 2; person += 1) {
      const { rows } = await client.query('select is_new from public.ensure_personal_workspace($1)', [
        await createAccount(client),
      ]);
      expect(rows).toEqual([{ is_new: true }]);
    }
  });
});

describe('a database with the old account tables', () => {
  it('keeps its accounts, and loses the content of the old organizations', async () => {
    const database = await createTestDatabase({ before: 'remove_old_accounts' });
    try {
      const client = await database.connect();
      const accounts = [await createAccount(client), await createAccount(client)].sort();
      const { rows: old } = await client.query<{ tenant_id: string }>(
        'select tenant_id from public.tenant_memberships where user_id = $1',
        [accounts[0]],
      );
      const { rows: made } = await client.query<{ id: string }>(
        'insert into public.presentations (tenant_id, created_by_user_id) values ($1, $2) returning id',
        [old[0]?.tenant_id, accounts[0]],
      );
      await client.query('insert into public.slides (presentation_id) values ($1)', [made[0]?.id]);
      await client.query("insert into public.smart_list_sources (tenant_id, presentation_id, name) values ($1, $2, 'List')", [
        old[0]?.tenant_id,
        made[0]?.id,
      ]);

      await migrate(database);

      const { rows: left } = await client.query<{ id: string }>('select id from auth.users order by id');
      expect(left.map((row) => row.id)).toEqual(accounts);
      for (const table of ['presentations', 'slides', 'smart_list_sources', 'workspaces', 'workspace_members', 'tenants']) {
        expect(await countRows(client, `public.${table}`), table).toBe(0);
      }
      expect(await schemaDifferences(client)).toEqual([]);
    } finally {
      await database.drop();
    }
  });
});
