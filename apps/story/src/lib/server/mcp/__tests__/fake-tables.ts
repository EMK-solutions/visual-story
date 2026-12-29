import type { SupabaseClient } from '@supabase/supabase-js';
import type { StoryOwner } from '../../story-store';

/**
 * Tables in memory for the stores of a hosted site, with the calls these make and no others. They know the primary keys
 * and `updated_at`, not the rules of the database: `packages/db/test-database` tests those.
 */

type Row = Record<string, unknown>;
type Test = (row: Row) => boolean;
interface Answer {
  data: unknown;
  error: { code: string } | null;
}

const PRIMARY_KEYS: Readonly<Record<string, readonly string[]>> = {
  story_generation_runs: ['story_id'],
  story_own_rounds: ['story_id', 'user_id', 'key_hash'],
};

export interface FakeTables {
  rows: Record<string, Row[]>;
  /** The next calls on this table fail. */
  failNext(table: string, calls: number): void;
  /** A person with a client of their own, as one server has it. */
  owner(userId?: string, workspaceId?: string): StoryOwner;
}

/** What the database would store: no `undefined`, and nothing shared with the caller. */
const stored = (value: Row): Row => JSON.parse(JSON.stringify(value)) as Row;
const now = (): string => new Date().toISOString();
const isBefore = (one: unknown, other: string): boolean => Date.parse(String(one)) < Date.parse(other);

/** The value of a column, or of a field in a JSON column as text: `state->>seenAt`. */
function valueAt(row: Row, column: string): unknown {
  const [name = '', field] = column.split('->>');
  if (field === undefined) return row[name];
  const value = (row[name] as Row | null)?.[field];
  return value === undefined || value === null ? null : String(value);
}

/** Only the one condition `claim` asks for. */
function eitherOf(text: string): Test {
  const [, silentSince] = /^is_running\.eq\.false,updated_at\.lt\.(.+)$/.exec(text) ?? [];
  if (silentSince === undefined) throw new Error(`The fake tables do not know ${text}`);
  return (row) => row.is_running === false || isBefore(row.updated_at, silentSince);
}

export function fakeTables(rows: Record<string, Row[]>): FakeTables {
  const faults = new Map<string, number>();

  function insert(table: string, value: Row): Answer {
    const row = { revision: 1, ...stored(value), updated_at: now() };
    const isSame: Test = (other) => (PRIMARY_KEYS[table] ?? []).every((column) => other[column] === (row as Row)[column]);
    if (rows[table]?.some(isSame)) return { data: null, error: { code: '23505' } };
    rows[table] = [...(rows[table] ?? []), row];
    return { data: null, error: null };
  }

  function update(table: string, value: Row, matches: Test): Answer {
    const changed: Row[] = [];
    rows[table] = (rows[table] ?? []).map((row) => {
      if (!matches(row)) return row;
      const next = { ...row, ...stored(value), updated_at: now() };
      changed.push(next);
      return next;
    });
    return { data: changed, error: null };
  }

  function remove(table: string, matches: Test): Answer {
    rows[table] = (rows[table] ?? []).filter((row) => !matches(row));
    return { data: null, error: null };
  }

  /** A call that takes conditions and works when it is awaited, as those of the real client. */
  function call(table: string, work: (matches: Test) => Answer) {
    const tests: Test[] = [];
    const run = (): Answer => {
      const left = faults.get(table) ?? 0;
      faults.set(table, Math.max(0, left - 1));
      return left > 0 ? { data: null, error: { code: '08006' } } : work((row) => tests.every((test) => test(row)));
    };
    const also = (test: Test) => {
      tests.push(test);
      return query;
    };
    const query = {
      eq: (column: string, value: unknown) => also((row) => row[column] === value),
      match: (values: Row) => also((row) => Object.entries(values).every(([column, value]) => row[column] === value)),
      lt: (column: string, value: string) => also((row) => isBefore(row[column], value)),
      lte: (column: string, value: string) =>
        also((row) => {
          const there = valueAt(row, column);
          return typeof there === 'string' && there <= value;
        }),
      gte: (column: string, value: string) => also((row) => !isBefore(row[column], value)),
      or: (text: string) => also(eitherOf(text)),
      select: () => query,
      maybeSingle: async () => {
        const { data, error } = run();
        return { data: (data as Row[] | null)?.[0] ?? null, error };
      },
      then: <T>(done: (answer: Answer) => T, failed?: (error: unknown) => T) => Promise.resolve().then(run).then(done, failed),
    };
    return query;
  }

  const from = (table: string) => ({
    select: () => call(table, (matches) => ({ data: (rows[table] ?? []).filter(matches), error: null })),
    insert: (value: Row) => call(table, () => insert(table, value)),
    update: (value: Row) => call(table, (matches) => update(table, value, matches)),
    delete: () => call(table, (matches) => remove(table, matches)),
  });

  return {
    rows,
    failNext: (table, calls) => void faults.set(table, calls),
    owner: (userId = 'ann', workspaceId = 'w-ann') => ({ client: { from } as unknown as SupabaseClient, userId, workspaceId }),
  };
}
