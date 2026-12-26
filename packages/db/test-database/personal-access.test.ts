import { randomUUID } from 'node:crypto';

import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addPersonWithWorkspace, addToWorkspace, openPersonalAccess } from './content';
import { actingAs, createAccount, createTestDatabase, errorCode, type TestDatabase } from './database';

const NOT_ALLOWED = '42501';
const NOT_SIGNED_IN = '28000';
const FOREIGN_KEY = '23503';
const CALLS_AT_ONCE = 10;
const OWN_TABLES = ['profiles', 'tenants', 'tenant_members', 'workspaces', 'workspace_members'];

let database: TestDatabase;
let client: pg.Client;

beforeAll(async () => {
  database = await createTestDatabase();
  client = await database.connect();
});

afterAll(async () => {
  await database?.drop();
});

/** The number of rows in each table that the function may fill. */
async function counts(): Promise<Record<string, number>> {
  const found: Record<string, number> = {};
  for (const table of OWN_TABLES) {
    const { rows } = await client.query<{ count: number }>(`select count(*)::int as count from public.${table}`);
    found[table] = rows[0]?.count ?? 0;
  }
  return found;
}

function withOneMore(before: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(before).map(([table, count]) => [table, count + 1]));
}

async function profileOf(personId: string): Promise<unknown> {
  const { rows } = await client.query('select name, avatar_url from public.profiles where id = $1', [personId]);
  return rows[0];
}

const callWrapper = (): Promise<unknown> => client.query('select * from public.ensure_personal_access()');

describe('the first use', () => {
  it('creates one organization, one workspace and one profile, and the second call nothing', async () => {
    const before = await counts();
    const person = await createAccount(client);
    const first = await openPersonalAccess(client, person);
    expect(first).toMatchObject({ workspace_role: 'admin', organization_role: 'owner' });
    const after = await counts();
    expect(after).toEqual(withOneMore(before));

    expect(await openPersonalAccess(client, person)).toEqual(first);
    expect(await counts()).toEqual(after);
  });

  it('gives the same workspace to calls at the same time', async () => {
    const before = await counts();
    const person = await createAccount(client);
    const clients = await Promise.all(Array.from({ length: CALLS_AT_ONCE }, () => database.connect()));
    const answers = await Promise.all(clients.map((one) => openPersonalAccess(one, person)));
    expect(new Set(answers.map((answer) => JSON.stringify(answer))).size).toBe(1);
    expect(await counts()).toEqual(withOneMore(before));
  });

  it('gives a guest the workspace of the other person', async () => {
    const host = await addPersonWithWorkspace(client);
    const guest = await addToWorkspace(client, host.workspaceId, 'guest');
    expect(await openPersonalAccess(client, guest)).toEqual({
      workspace_id: host.workspaceId,
      tenant_id: host.tenantId,
      workspace_role: 'guest',
      organization_role: null,
    });
  });
});

describe('the profile', () => {
  it.each([
    ['name first', { name: 'Ann', full_name: 'Ann Smith', avatar_url: 'https://example.com/a.png' }, 'Ann', 'https://example.com/a.png'],
    ['full_name of Google and GitHub', { full_name: 'Ann Smith' }, 'Ann Smith', null],
    ['nothing without metadata', undefined, null, null],
  ])('takes %s', async (_name, metadata, name, avatar_url) => {
    const person = await createAccount(client, { metadata });
    await openPersonalAccess(client, person);
    expect(await profileOf(person)).toEqual({ name, avatar_url });
  });

  it('works for an account without an email address', async () => {
    const person = await createAccount(client, { email: null });
    expect(await openPersonalAccess(client, person)).toMatchObject({ workspace_role: 'admin' });
    expect(await profileOf(person)).toEqual({ name: null, avatar_url: null });
  });

  it('stays as it is when it exists', async () => {
    const person = await createAccount(client, { metadata: { name: 'From the account' } });
    await client.query("insert into public.profiles (id, name) values ($1, 'My name')", [person]);
    await openPersonalAccess(client, person);
    expect(await profileOf(person)).toEqual({ name: 'My name', avatar_url: null });
  });
});

describe('a sign-up', () => {
  it('creates nothing, and no required column of a profile can stop it', async () => {
    const before = await counts();
    await client.query('begin');
    try {
      await client.query('alter table public.profiles add column needed text not null default random()::text');
      await client.query('alter table public.profiles alter column needed drop default');
      await createAccount(client);
      expect(await counts()).toEqual(before);
    } finally {
      await client.query('rollback');
    }
  });
});

describe('the workspace functions', () => {
  it('refuse a call without a person', async () => {
    await actingAs(client, 'authenticated', null, async () => {
      expect(await errorCode(callWrapper)).toBe(NOT_SIGNED_IN);
    });
    await actingAs(client, 'anon', null, async () => {
      expect(await errorCode(callWrapper)).toBe(NOT_ALLOWED);
    });
  });

  it('create nothing for a person who was deleted', async () => {
    const before = await counts();
    expect(await errorCode(() => openPersonalAccess(client, randomUUID()))).toBe(FOREIGN_KEY);
    expect(await counts()).toEqual(before);
  });

  it('let nobody open the workspace of another person', async () => {
    const person = await createAccount(client);
    await actingAs(client, 'authenticated', person, async () => {
      const callForSomebody = (): Promise<unknown> => client.query('select * from public.ensure_personal_workspace($1)', [person]);
      expect(await errorCode(callForSomebody)).toBe(NOT_ALLOWED);
    });
  });
});
