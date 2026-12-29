import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import pg from 'pg';

const MIGRATIONS_DIR = fileURLToPath(new URL('../../../supabase/migrations/', import.meta.url));
/** Made by run.mjs: a copy of the database as Supabase delivers it, without migrations. */
const TEMPLATE = 'story_template';
const TEST_DATABASE_NAME = /^story_test_[0-9a-f]+$/;
const MIGRATION_FILE = /^(\d+)_(.+)\.sql$/;

export interface TestDatabase {
  /**
   * A connection as `postgres`, the role that runs migrations. It bypasses row security. Closed by `drop`.
   * `supabase_auth_admin` is the auth server: the owner of its tables.
   */
  connect(role?: 'postgres' | 'supabase_auth_admin'): Promise<pg.Client>;
  drop(): Promise<void>;
}

interface Migration {
  version: string;
  /** The file name without the time and the ending. */
  name: string;
  file: string;
}

/** The client whose transaction `actingAs` has open, so `errorCode` can set a savepoint in it. */
const openTransaction = new AsyncLocalStorage<pg.Client>();

function databaseUrl(database?: string, user?: string): string {
  const value = process.env.TEST_DATABASE_URL;
  if (!value) throw new Error('Run pnpm test:db');
  const url = new URL(value);
  if (database !== undefined) url.pathname = `/${database}`;
  if (user !== undefined) url.username = user;
  return url.href;
}

async function openClient(database?: string, user?: string): Promise<pg.Client> {
  const client = new pg.Client({ connectionString: databaseUrl(database, user) });
  await client.connect();
  return client;
}

async function runAsAdmin(sql: string): Promise<void> {
  const client = await openClient();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

function readMigrations(): Migration[] {
  return readdirSync(MIGRATIONS_DIR)
    .sort()
    .flatMap((file) => {
      const [, version, name] = MIGRATION_FILE.exec(file) ?? [];
      return version !== undefined && name !== undefined ? [{ version, name, file }] : [];
    });
}

function migrationsBefore(name: string): Migration[] {
  const migrations = readMigrations();
  const index = migrations.findIndex((migration) => migration.name === name);
  if (index === -1) throw new Error(`No migration is called ${name}`);
  return migrations.slice(0, index);
}

async function runMigration(client: pg.Client, { version, name, file }: Migration): Promise<void> {
  await client.query('begin');
  try {
    await client.query(readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
    await client.query('insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)', [
      version,
      name,
    ]);
    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw new Error(`The migration ${file} failed`, { cause: error });
  }
}

/** Runs those of these migrations that the database does not have yet. It remembers them as the Supabase CLI does. */
async function runMigrations(database: TestDatabase, migrations: Migration[]): Promise<void> {
  const client = await database.connect();
  try {
    await client.query('create schema if not exists supabase_migrations');
    await client.query(
      'create table if not exists supabase_migrations.schema_migrations (version text primary key, name text)',
    );
    const { rows } = await client.query<{ version: string }>(
      'select version from supabase_migrations.schema_migrations',
    );
    const done = new Set(rows.map((row) => row.version));
    for (const migration of migrations) {
      if (!done.has(migration.version)) await runMigration(client, migration);
    }
  } finally {
    await client.end();
  }
}

function openTestDatabase(name: string): TestDatabase {
  const clients = new Set<pg.Client>();
  return {
    async connect(role) {
      // Only the superuser can take the role of the auth server, which has no password in the image.
      const client = await openClient(name, role === 'supabase_auth_admin' ? 'supabase_admin' : role);
      clients.add(client);
      if (role === 'supabase_auth_admin') await client.query('set session authorization supabase_auth_admin');
      return client;
    },
    async drop() {
      if (!TEST_DATABASE_NAME.test(name)) throw new Error(`${name} is not a test database`);
      await Promise.all([...clients].map((client) => client.end()));
      await runAsAdmin(`drop database ${name} with (force)`);
    },
  };
}

/** `before`: only the migrations in front of the file whose name after the time is this one. Throws when no file has it. */
export async function createTestDatabase(options: { before?: string } = {}): Promise<TestDatabase> {
  const migrations = options.before === undefined ? readMigrations() : migrationsBefore(options.before);
  const name = `story_test_${randomBytes(6).toString('hex')}`;
  await runAsAdmin(`create database ${name} template ${TEMPLATE}`);
  const database = openTestDatabase(name);
  try {
    await runMigrations(database, migrations);
  } catch (error) {
    await database.drop();
    throw error;
  }
  return database;
}

/** Runs the migrations that this database does not have yet. */
export async function migrate(database: TestDatabase): Promise<void> {
  await runMigrations(database, readMigrations());
}

/**
 * Runs `work` in a transaction as this role and person, and rolls back. `clientId`: the token of an app of this person.
 * `sessionId`: the session of the token. A real token of a person always has one.
 */
export async function actingAs<T>(
  client: pg.Client,
  role: 'anon' | 'authenticated' | 'service_role',
  userId: string | null,
  work: () => Promise<T>,
  clientId?: string,
  sessionId?: string,
): Promise<T> {
  const claims = {
    role,
    ...(userId === null ? {} : { sub: userId }),
    ...(clientId === undefined ? {} : { client_id: clientId }),
    ...(sessionId === undefined ? {} : { session_id: sessionId }),
  };
  await client.query('begin');
  try {
    // Both settings, because auth.uid() reads the first one or the second one, depending on its version.
    await client.query(
      "select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)",
      [userId ?? '', JSON.stringify(claims)],
    );
    await client.query(`set local role ${role}`);
    return await openTransaction.run(client, work);
  } finally {
    await client.query('rollback');
  }
}

/** Adds an account to auth.users and gives its id. */
export async function createAccount(
  client: pg.Client,
  account: { email?: string | null; metadata?: Record<string, string> } = {},
): Promise<string> {
  const id = randomUUID();
  const email = account.email === undefined ? `${id}@example.com` : account.email;
  await client.query(
    `insert into auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at)
     values ($1, 'authenticated', 'authenticated', $2, $3, now(), now())`,
    [id, email, account.metadata ?? {}],
  );
  return id;
}

/**
 * The SQLSTATE of the error, or null. An error that does not come from the database is thrown again.
 * Inside `actingAs` the transaction goes on afterwards.
 */
export async function errorCode(work: () => Promise<unknown>): Promise<string | null> {
  const client = openTransaction.getStore();
  await client?.query('savepoint error_code');
  try {
    await work();
  } catch (error) {
    await client?.query('rollback to savepoint error_code');
    if (error instanceof pg.DatabaseError && error.code !== undefined) return error.code;
    throw error;
  }
  await client?.query('release savepoint error_code');
  return null;
}
