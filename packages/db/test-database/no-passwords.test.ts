import type pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createAccount, createTestDatabase, errorCode, migrate, type TestDatabase } from './database';

const RAISED = 'P0001';
const REFUSAL = 'This site has no passwords.';
const HASH = '$2a$10$not-a-real-hash';

let database: TestDatabase;
/** The auth server. All tests use its role, except where the rights of another one matter. */
let client: pg.Client;

/** The image of the tests has the first tables of the auth server. The real ones have this column. */
async function addConfirmationOfEmail(on: pg.Client): Promise<void> {
  await on.query('alter table auth.users add column if not exists email_confirmed_at timestamptz');
}

beforeAll(async () => {
  database = await createTestDatabase();
  client = await database.connect('supabase_auth_admin');
  await addConfirmationOfEmail(client);
});

afterAll(async () => {
  await database?.drop();
});

/** Adds an account as the auth server does at a sign-up: with a password, and not confirmed. */
async function signUp(on: pg.Client = client): Promise<string> {
  const { rows } = await on.query<{ id: string }>(
    `insert into auth.users (id, aud, role, email, encrypted_password)
     values (gen_random_uuid(), 'authenticated', 'authenticated', gen_random_uuid() || '@example.test', $1)
     returning id`,
    [HASH],
  );
  return rows[0]!.id;
}

async function confirm(id: string, on: pg.Client = client): Promise<void> {
  await on.query('update auth.users set email_confirmed_at = now() where id = $1', [id]);
}

async function confirmedAccount(): Promise<string> {
  const id = await createAccount(client);
  await confirm(id);
  return id;
}

async function passwordOf(id: string, on: pg.Client = client): Promise<string | null> {
  const { rows } = await on.query<{ password: string | null }>(
    'select encrypted_password as password from auth.users where id = $1',
    [id],
  );
  return rows[0]!.password;
}

function setPassword(id: string, password: string | null, on: pg.Client = client): Promise<unknown> {
  return on.query('update auth.users set encrypted_password = $2 where id = $1', [id, password]);
}

describe('a new account', () => {
  it('is stored without the password that came with it', async () => {
    expect(await passwordOf(await signUp())).toBeNull();
  });

  it('has none after the address is confirmed', async () => {
    const id = await signUp();
    await confirm(id);
    expect(await passwordOf(id)).toBeNull();
  });

  it('drops a password without an error before the address is confirmed', async () => {
    const id = await signUp();
    expect(await errorCode(() => setPassword(id, HASH))).toBeNull();
    expect(await passwordOf(id)).toBeNull();
  });

  it('counts as new while only its phone is confirmed, as the auth server sees it', async () => {
    const id = await signUp();
    await client.query('update auth.users set confirmed_at = now() where id = $1', [id]);
    expect(await errorCode(() => setPassword(id, HASH))).toBeNull();
    expect(await passwordOf(id)).toBeNull();
  });
});

describe('an account in use', () => {
  it('refuses a password and says why', async () => {
    const id = await confirmedAccount();
    expect(await errorCode(() => setPassword(id, HASH))).toBe(RAISED);
    await expect(setPassword(id, HASH)).rejects.toThrow(REFUSAL);
    expect(await passwordOf(id)).toBeNull();
  });

  it('refuses a password that comes with other changes', async () => {
    const id = await confirmedAccount();
    const change = () =>
      client.query('update auth.users set updated_at = now(), encrypted_password = $2 where id = $1', [id, HASH]);
    expect(await errorCode(change)).toBe(RAISED);
  });

  it.each([
    ['null', null],
    ['an empty text', ''],
  ])('takes %s as the password', async (_name, password) => {
    const id = await confirmedAccount();
    expect(await errorCode(() => setPassword(id, password))).toBeNull();
    expect(await passwordOf(id)).toBe(password);
  });

  it('changes its other columns', async () => {
    const id = await confirmedAccount();
    const { rows } = await client.query<{ name: string }>(
      `update auth.users set raw_user_meta_data = '{"name":"Ann"}', last_sign_in_at = now() where id = $1
       returning raw_user_meta_data ->> 'name' as name`,
      [id],
    );
    expect(rows).toEqual([{ name: 'Ann' }]);
  });
});

describe('a new version of the auth server', () => {
  let other: TestDatabase;
  let owner: pg.Client;

  beforeEach(async () => {
    other = await createTestDatabase();
    owner = await other.connect('supabase_auth_admin');
  });

  afterEach(async () => {
    await other?.drop();
  });

  it('can change the type of the column, and the rule stays', async () => {
    await addConfirmationOfEmail(owner);
    const id = await signUp(owner);
    await confirm(id, owner);
    await expect(setPassword(id, HASH, owner)).rejects.toThrow(REFUSAL);

    await owner.query('alter table auth.users alter column encrypted_password type text');
    await expect(setPassword(id, HASH, owner)).rejects.toThrow(REFUSAL);
    expect(await passwordOf(await signUp(owner), owner)).toBeNull();
  });

  it('can take the column away, and accounts still work', async () => {
    const id = await signUp(owner);
    await owner.query('alter table auth.users drop column encrypted_password');
    const change = () => owner.query('update auth.users set last_sign_in_at = now() where id = $1', [id]);
    expect(await errorCode(change)).toBeNull();
    expect(await errorCode(() => createAccount(owner))).toBeNull();
  });

  it('stores no password without the column that says who has confirmed', async () => {
    const id = await signUp(owner);
    expect(await errorCode(() => setPassword(id, HASH, owner))).toBeNull();
    expect(await passwordOf(id, owner)).toBeNull();
  });

  it('is free of the rule after the statement of ADR-019', async () => {
    const postgres = await other.connect();
    await postgres.query('drop function public.keep_passwords_out() cascade');
    expect(await passwordOf(await signUp(owner), owner)).toBe(HASH);
  });
});

describe('the function', () => {
  it.each(['anon', 'authenticated', 'service_role'])('is closed for %s', async (role) => {
    const { rows } = await client.query(
      "select has_function_privilege($1, 'public.keep_passwords_out()', 'execute') as open",
      [role],
    );
    expect(rows).toEqual([{ open: false }]);
  });
});

describe('a database that exists', () => {
  it('loses the passwords that it has, and keeps the accounts', async () => {
    const old = await createTestDatabase({ before: 'no_passwords' });
    try {
      const oldClient = await old.connect('supabase_auth_admin');
      await addConfirmationOfEmail(oldClient);
      const id = await signUp(oldClient);
      await confirm(id, oldClient);
      expect(await passwordOf(id, oldClient)).toBe(HASH);

      await migrate(old);
      expect(await passwordOf(id, oldClient)).toBeNull();
      await expect(setPassword(id, HASH, oldClient)).rejects.toThrow(REFUSAL);
    } finally {
      await old.drop();
    }
  });
});
