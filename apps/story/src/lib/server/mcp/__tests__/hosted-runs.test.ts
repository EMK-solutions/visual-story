import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withStoryOwner, type StoryOwner } from '../../story-store';
import { RUN_TIMES, type GenerationRun, type RunStore } from '../generation-runs';
import { hostedRunStore } from '../hosted-runs';
import { fakeTables, type FakeTables } from './fake-tables';

const TABLE = 'story_generation_runs';
const START = Date.UTC(2026, 11, 29);
const STORY = 'parcel-000001';
const run = (id: string, more: Partial<GenerationRun> = {}): GenerationRun => ({
  id: `run-${id.repeat(12)}`,
  storyboardId: STORY,
  editionId: 'e1',
  mode: 'key-frames',
  startedAt: START,
  seenAt: START,
  answers: [],
  outcome: null,
  ...more,
});
const [ONE, TWO] = [run('1'), run('2')];
const LOST: GenerationRun['outcome'] = { kind: 'failed', error: 'No answer.', costUsd: null };

let tables: FakeTables;
beforeEach(() => {
  vi.useFakeTimers({ now: START, toFake: ['Date'] });
  tables = fakeTables({ stories: [{ id: 'row-1', slug: STORY, workspace_id: 'w-ann' }] });
});
afterEach(() => vi.useRealTimers());

/** The store of a server of its own, for this person. */
function server(owner: StoryOwner = tables.owner()): RunStore {
  const store = hostedRunStore();
  return {
    claim: (one) => withStoryOwner(owner, () => store.claim(one)),
    write: (one) => withStoryOwner(owner, () => store.write(one)),
    drop: (one) => withStoryOwner(owner, () => store.drop(one)),
    read: (id) => withStoryOwner(owner, () => store.read(id)),
  };
}
const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

describe('the runs of two servers', () => {
  it('have one place per storyboard', async () => {
    expect(await Promise.all([server().claim(ONE), server().claim(TWO)])).toEqual([true, false]);
    expect(await server().read(STORY)).toEqual(ONE);
  });

  it('are seen by the other one, with the time of the database', async () => {
    const first = server();
    await first.claim(ONE);
    later(5_000);
    const answered = { ...ONE, answers: [{ number: 1, most: 3, faults: 2 }] };
    await first.write(answered);
    expect(await server().read(STORY)).toEqual({ ...answered, seenAt: START + 5_000 });
  });

  it('keep the newer state when an older write arrives after it', async () => {
    const first = server();
    await first.claim(ONE);
    const ended = { ...ONE, seenAt: START + 2, outcome: LOST };
    await first.write(ended);
    await first.write({ ...ONE, seenAt: START + 1 });
    expect(tables.rows[TABLE]).toMatchObject([{ state: ended, is_running: false }]);
    expect((await server().read(STORY))?.outcome).toEqual(LOST);
  });

  it('give the place away after the end', async () => {
    const first = server();
    await first.claim(ONE);
    await first.write({ ...ONE, outcome: LOST });
    expect(await server().claim(TWO)).toBe(true);
    expect(await server().read(STORY)).toEqual(TWO);
  });

  it('give the place away after the silence, and the old run changes nothing any more', async () => {
    const [first, second] = [server(), server()];
    await first.claim(ONE);
    later(RUN_TIMES.silentMs);
    expect(await second.claim(TWO)).toBe(false);
    later(1);
    expect(await second.claim(TWO)).toBe(true);
    const taken = await second.read(STORY);
    await first.write({ ...ONE, outcome: LOST });
    await first.drop(ONE);
    expect(await second.read(STORY)).toEqual(taken);
    expect(taken?.id).toBe(TWO.id);
  });

  it('give the place back when a run is refused', async () => {
    const first = server();
    await first.claim(ONE);
    await first.drop(ONE);
    expect(await server().read(STORY)).toBeNull();
    expect(await server().claim(TWO)).toBe(true);
  });
});

describe('the store of runs', () => {
  it('knows no run of a storyboard that the person cannot open, and starts none', async () => {
    await server().claim(ONE);
    const ben = server(tables.owner('ben', 'w-ben'));
    expect(await ben.read(STORY)).toBeNull();
    await expect(ben.claim(TWO)).rejects.toThrow('The story is gone');
    expect(tables.rows[TABLE]).toHaveLength(1);
  });

  it('asks for the storyboard once', async () => {
    const store = server();
    await store.claim(ONE);
    tables.failNext('stories', 1);
    await store.write(ONE);
    expect(await store.read(STORY)).toEqual(ONE);
  });

  it('throws for a state that is no run, and a new run still takes the place', async () => {
    tables.rows[TABLE] = [{ story_id: 'row-1', run_id: ONE.id, state: { id: 'seven' }, is_running: false, updated_at: new Date().toISOString() }];
    await expect(server().read(STORY)).rejects.toThrow();
    expect(await server().claim(TWO)).toBe(true);
  });

  it('throws when the database fails', async () => {
    const store = server();
    tables.failNext(TABLE, 1);
    await expect(store.claim(ONE)).rejects.toThrow('the run was not started: 08006');
    await store.claim(ONE);
    tables.failNext(TABLE, 3);
    await expect(store.write(ONE)).rejects.toThrow('the run was not written: 08006');
    await expect(store.read(STORY)).rejects.toThrow('the run was not read: 08006');
    await expect(store.drop(ONE)).rejects.toThrow('the run was not removed: 08006');
  });
});
