import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withStoryOwner, type StoryOwner } from '../../story-store';
import { hostedRoundStore } from '../hosted-rounds';
import { OWN_ROUND_LIMITS, type OpenRounds, type OwnRoundKey, type OwnRounds, type OwnRoundStore } from '../own-rounds';
import { fakeTables, type FakeTables } from './fake-tables';

const TABLE = 'story_own_rounds';
const STORY = 'parcel-000001';
const KEY: OwnRoundKey = { storyboardId: STORY, text: 'key frames' };
const OTHER: OwnRoundKey = { storyboardId: STORY, text: 'animated' };
const open = (...answers: string[]): OpenRounds => ({ state: 'open', requestHash: 'hash', basedOn: null, answers, usedAt: 1 });
const ENDED: OwnRounds = { state: 'ended', answerHash: 'hash', reply: { state: 'done', versionId: 'v1' }, usedAt: 1 };

let tables: FakeTables;
beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 29), toFake: ['Date'] });
  tables = fakeTables({ stories: [{ id: 'row-1', slug: STORY, workspace_id: 'w-ann' }] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** The store of a server of its own, for this person. */
function server(owner: StoryOwner = tables.owner()): OwnRoundStore {
  const store = hostedRoundStore();
  return {
    read: (key) => withStoryOwner(owner, () => store.read(key)),
    write: (key, rounds, held) => withStoryOwner(owner, () => store.write(key, rounds, held)),
  };
}

describe('the rounds of two servers', () => {
  it('go on where the other one stopped', async () => {
    expect(await server().read(KEY)).toBeNull();
    expect(await server().write(KEY, open(), null)).toBe(true);
    const held = await server().read(KEY);
    expect(held).toEqual({ rounds: open(), revision: 1 });
    expect(await server().write(KEY, open('one'), held)).toBe(true);
    const next = await server().read(KEY);
    expect(next).toEqual({ rounds: open('one'), revision: 2 });
    expect(await server().write(KEY, ENDED, next)).toBe(true);
    expect(await server().read(KEY)).toEqual({ rounds: ENDED, revision: 3 });
    expect(await server().read(OTHER)).toBeNull();
  });

  it('take one of two first writes', async () => {
    expect(await Promise.all([server().write(KEY, open('one'), null), server().write(KEY, open('two'), null)])).toEqual([true, false]);
    expect((await server().read(KEY))?.rounds).toEqual(open('one'));
  });

  it('take one of two writes on the same entry', async () => {
    await server().write(KEY, open(), null);
    const held = await server().read(KEY);
    expect(await Promise.all([server().write(KEY, open('one'), held), server().write(KEY, open('two'), held)])).toEqual([true, false]);
    expect(await server().read(KEY)).toEqual({ rounds: open('one'), revision: 2 });
  });
});

describe('the store of rounds', () => {
  it('forgets an entry 6 hours after its last write, and its place can be taken', async () => {
    await server().write(KEY, open('old'), null);
    await server().write(OTHER, open('old'), null);
    vi.setSystemTime(Date.now() + OWN_ROUND_LIMITS.keptMs);
    expect(await server().read(KEY)).not.toBeNull();
    vi.setSystemTime(Date.now() + 1);
    expect(await server().read(KEY)).toBeNull();
    expect(await server().write(KEY, open('new'), null)).toBe(true);
    expect(tables.rows[TABLE]).toMatchObject([{ state: open('new'), revision: 1 }]);
  });

  it('keeps the rounds of each person apart', async () => {
    tables.rows.stories?.push({ id: 'row-1', slug: STORY, workspace_id: 'w-ben' });
    const ben = server(tables.owner('ben', 'w-ben'));
    await server().write(KEY, open('of Ann'), null);
    expect(await ben.read(KEY)).toBeNull();
    expect(await ben.write(KEY, open('of Ben'), null)).toBe(true);
    expect((await server().read(KEY))?.rounds).toEqual(open('of Ann'));
  });

  it('knows nothing of a storyboard that the person cannot open, and writes nothing there', async () => {
    const ben = server(tables.owner('ben', 'w-ben'));
    expect(await ben.read(KEY)).toBeNull();
    await expect(ben.write(KEY, open(), null)).rejects.toThrow('The story is gone');
    expect(tables.rows[TABLE]).toBeUndefined();
  });

  it('removes an entry it cannot read, so that a new one can begin', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await server().write(KEY, open(), null);
    const [row] = tables.rows[TABLE] ?? [];
    if (row !== undefined) row.state = { state: 'half' };
    expect(await server().read(KEY)).toBeNull();
    expect(log).toHaveBeenCalledTimes(1);
    expect(await server().write(KEY, open('new'), null)).toBe(true);
  });

  it('throws when the database fails', async () => {
    tables.failNext(TABLE, 2);
    await expect(server().read(KEY)).rejects.toThrow('the rounds were not read: 08006');
    await expect(server().write(KEY, open(), null)).rejects.toThrow('the old rounds were not removed: 08006');
    expect(await server().write(KEY, open(), null)).toBe(true);
  });
});
