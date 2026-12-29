import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OWN_ROUND_LIMITS, ownRoundStore, roundsKey, type OpenRounds } from '../own-rounds';
import type { RunAsk } from '../run-target';

const ASK: RunAsk = { storyboardId: 'sb-1', mode: 'key-frames', sceneIds: ['scene-1', 'scene-2'] };

describe('roundsKey', () => {
  it('does not depend on the order of the scenes', () => {
    const sceneIds = ['scene-2', 'scene-1'];
    expect(roundsKey({ ...ASK, sceneIds }, 'e1')).toBe(roundsKey(ASK, 'e1'));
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
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('the store of rounds', () => {
  const store = ownRoundStore();
  const rounds = (more: Partial<OpenRounds> = {}): OpenRounds => ({ state: 'open', requestHash: 'hash', basedOn: null, answers: [], usedAt: Date.now(), ...more });
  const write = (key: string, more?: Partial<OpenRounds>): Promise<void> => store.write(key, rounds(more));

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
    expect(await store.read('a')).toMatchObject({ answers: ['one'] });
    expect(await store.read('b')).toMatchObject({ answers: ['two'] });
    expect(await store.read('c')).toBeNull();
  });

  it('lets go of an entry 6 hours after its last use', async () => {
    await write('old');
    await write('used');
    vi.advanceTimersByTime(OWN_ROUND_LIMITS.keptMs);
    await write('used');
    expect(await store.read('old')).not.toBeNull();
    vi.advanceTimersByTime(1);
    // Nothing was written since: the time counts on its own.
    expect(await store.read('old')).toBeNull();
    expect(await store.read('used')).not.toBeNull();
  });

  it('lets go of the oldest one for the 101st', async () => {
    for (let index = 1; index <= OWN_ROUND_LIMITS.entries; index += 1) {
      await write(`key-${index}`);
      vi.advanceTimersByTime(1);
    }
    await write('key-1');
    vi.advanceTimersByTime(1);
    await write('key-101');
    expect(await store.read('key-2')).toBeNull();
    expect(await store.read('key-1')).not.toBeNull();
    expect(await store.read('key-3')).not.toBeNull();
    expect(await store.read('key-101')).not.toBeNull();
  });
});
