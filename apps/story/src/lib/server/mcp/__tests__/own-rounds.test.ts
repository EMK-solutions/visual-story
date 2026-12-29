import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OWN_ROUND_LIMITS, ownRoundsSchema, ownRoundStore, roundsKey, type OpenRounds, type OwnRoundKey } from '../own-rounds';
import type { RunAsk } from '../run-target';

const ASK: RunAsk = { storyboardId: 'sb-1', mode: 'key-frames', sceneIds: ['scene-1', 'scene-2'] };

describe('roundsKey', () => {
  it('does not depend on the order of the scenes', () => {
    const sceneIds = ['scene-2', 'scene-1'];
    expect(roundsKey({ ...ASK, sceneIds }, 'e1')).toEqual(roundsKey(ASK, 'e1'));
    expect(roundsKey(ASK, 'e1').storyboardId).toBe('sb-1');
    expect(sceneIds).toEqual(['scene-2', 'scene-1']);
  });

  it('differs by storyboard, variant, mode, scenes and base', () => {
    const keys = [
      roundsKey(ASK, 'e1'),
      roundsKey(ASK, 'e2'),
      roundsKey({ ...ASK, storyboardId: 'sb-2' }, 'e1'),
      roundsKey({ ...ASK, mode: 'animated' }, 'e1'),
      roundsKey({ ...ASK, sceneIds: undefined }, 'e1'),
      roundsKey({ ...ASK, sceneIds: ['scene-1'] }, 'e1'),
      roundsKey({ ...ASK, baseVersionId: null }, 'e1'),
      roundsKey({ ...ASK, baseVersionId: 'v1' }, 'e1'),
    ];
    expect(new Set(keys.map(({ text }) => text)).size).toBe(keys.length);
  });
});

describe('the store of rounds', () => {
  const store = ownRoundStore();
  const rounds = (more: Partial<OpenRounds> = {}): OpenRounds => ({ state: 'open', requestHash: 'hash', basedOn: null, answers: [], usedAt: Date.now(), ...more });
  const keyOf = (text: string): OwnRoundKey => ({ storyboardId: 'sb-1', text });
  const read = async (text: string) => (await store.read(keyOf(text)))?.rounds ?? null;
  const write = async (text: string, more?: Partial<OpenRounds>): Promise<void> => {
    expect(await store.write(keyOf(text), rounds(more), await store.read(keyOf(text)))).toBe(true);
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(globalThis, Symbol.for('visualstory.own-model-rounds'));
  });

  it('keeps the answers of each key apart', async () => {
    await write('a', { answers: ['one'] });
    await write('b', { answers: ['two'] });
    expect(await read('a')).toMatchObject({ answers: ['one'] });
    expect(await read('b')).toMatchObject({ answers: ['two'] });
    expect(await read('c')).toBeNull();
  });

  it('refuses a write on an entry that has changed since it was read', async () => {
    const key = keyOf('a');
    expect(await store.write(key, rounds(), null)).toBe(true);
    expect(await store.write(key, rounds({ answers: ['late'] }), null)).toBe(false);
    const held = await store.read(key);
    expect(held?.revision).toBe(1);
    expect(await store.write(key, rounds({ answers: ['one'] }), held)).toBe(true);
    expect(await store.write(key, rounds({ answers: ['late'] }), held)).toBe(false);
    expect(await store.read(key)).toMatchObject({ rounds: { answers: ['one'] }, revision: 2 });
  });

  it('lets go of an entry 6 hours after its last use', async () => {
    await write('old');
    await write('used');
    vi.advanceTimersByTime(OWN_ROUND_LIMITS.keptMs);
    await write('used');
    expect(await read('old')).not.toBeNull();
    vi.advanceTimersByTime(1);
    // Nothing was written since: the time counts on its own.
    expect(await read('old')).toBeNull();
    expect(await read('used')).not.toBeNull();
  });

  it('lets go of the oldest one for the 101st', async () => {
    for (let index = 1; index <= OWN_ROUND_LIMITS.entries; index += 1) {
      await write(`key-${index}`);
      vi.advanceTimersByTime(1);
    }
    await write('key-1');
    vi.advanceTimersByTime(1);
    await write('key-101');
    expect(await read('key-2')).toBeNull();
    expect(await read('key-1')).not.toBeNull();
    expect(await read('key-3')).not.toBeNull();
    expect(await read('key-101')).not.toBeNull();
  });
});

describe('stored rounds', () => {
  it('tell a run without a base from one that has none to build on', () => {
    const open = { state: 'open', requestHash: 'hash', answers: [], usedAt: 1 } as const;
    const stored = (value: object): unknown => JSON.parse(JSON.stringify(ownRoundsSchema.parse(JSON.parse(JSON.stringify(value)))));
    expect(stored({ ...open, basedOn: undefined })).toEqual(open);
    expect(stored({ ...open, basedOn: null })).toEqual({ ...open, basedOn: null });
    expect(ownRoundsSchema.safeParse({ ...open, state: 'half' }).success).toBe(false);
  });
});
