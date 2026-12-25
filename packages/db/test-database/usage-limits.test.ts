import { randomUUID } from 'node:crypto';

import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addPersonWithWorkspace, type PersonWithWorkspace } from './content';
import { actingAs, createTestDatabase, errorCode, type TestDatabase } from './database';

const MONTHLY_CREDITS = 3000;
const NOT_ALLOWED = '42501';

let database: TestDatabase;
let client: pg.Client;

beforeAll(async () => {
  database = await createTestDatabase();
  client = await database.connect();
});

afterAll(async () => {
  await database?.drop();
});

/** Reserves with the rights of the role that this connection has at the moment. */
async function reserve(person: PersonWithWorkspace, credits: number): Promise<unknown> {
  const { rows } = await client.query<{ is_reserved: boolean; credits_left: string }>(
    "select * from public.reserve_usage($1, $2, $3, $4, 'model', $5, 1800)",
    [person.tenantId, randomUUID(), person.workspaceId, person.id, credits],
  );
  return rows;
}

async function readSummary(readerId: string, tenantId: string): Promise<unknown[]> {
  return actingAs(client, 'authenticated', readerId, async () => {
    const { rows } = await client.query(
      'select on_limit, monthly_credits, reserved_credits, credits_left from public.usage_summary($1)',
      [tenantId],
    );
    return rows;
  });
}

describe('the billing tables', () => {
  it('are as @emk/billing released them, and so are the account tables', async () => {
    expect((await client.query('select * from public.billing_schema_differences()')).rows).toEqual([]);
    expect((await client.query('select * from public.accounts_schema_differences()')).rows).toEqual([]);
  });

  it('give every organization 3,000 credits a month, and stop there', async () => {
    const { rows } = await client.query('select monthly_credits, on_limit from public.billing_defaults');
    expect(rows).toEqual([{ monthly_credits: String(MONTHLY_CREDITS), on_limit: 'stop' }]);
  });
});

describe('a new person', () => {
  it('can reserve the credits of the month, and not one more', async () => {
    const person = await addPersonWithWorkspace(client);
    await actingAs(client, 'service_role', null, async () => {
      expect(await reserve(person, MONTHLY_CREDITS)).toEqual([{ is_reserved: true, credits_left: '0' }]);
      expect(await reserve(person, 1)).toEqual([{ is_reserved: false, credits_left: '0' }]);
    });
  });

  it('reads the own usage, and nobody else does', async () => {
    const person = await addPersonWithWorkspace(client);
    const other = await addPersonWithWorkspace(client);
    await reserve(person, 500);
    expect(await readSummary(person.id, person.tenantId)).toEqual([
      { on_limit: 'stop', monthly_credits: '3000', reserved_credits: '500', credits_left: '2500' },
    ]);
    expect(await readSummary(other.id, person.tenantId)).toEqual([]);
  });

  it('cannot count or grant credits', async () => {
    const person = await addPersonWithWorkspace(client);
    await actingAs(client, 'authenticated', person.id, async () => {
      expect(await errorCode(() => reserve(person, 1))).toBe(NOT_ALLOWED);
      const grant = (): Promise<unknown> =>
        client.query("select public.grant_credits($1, 'mine', 1000, null, 'Mine')", [person.tenantId]);
      expect(await errorCode(grant)).toBe(NOT_ALLOWED);
    });
  });
});
