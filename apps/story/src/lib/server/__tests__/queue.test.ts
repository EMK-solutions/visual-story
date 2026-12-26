import { describe, expect, it } from 'vitest';
import { createQueue } from '../queue';

/** A change that notes its start and its end and waits to be let go. */
function held(log: string[], name: string) {
  let release = (): void => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const change = async () => {
    log.push(`${name} starts`);
    await gate;
    log.push(`${name} ends`);
    return name;
  };
  return { change, release: () => release() };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createQueue', () => {
  it('runs the changes of one id one after the other', async () => {
    const queue = createQueue('test.one-id');
    const log: string[] = [];
    const first = held(log, 'first');
    const second = held(log, 'second');
    const results = [queue('a', first.change), queue('a', second.change)];
    second.release();
    await settle();
    expect(log).toEqual(['first starts']);

    first.release();
    expect(await Promise.all(results)).toEqual(['first', 'second']);
    expect(log).toEqual(['first starts', 'first ends', 'second starts', 'second ends']);
  });

  it('goes on after a change that failed', async () => {
    const queue = createQueue('test.failed');
    const failed = queue('a', async () => {
      throw new Error('broken');
    });
    const next = queue('a', async () => 'next');

    await expect(failed).rejects.toThrow('broken');
    await expect(next).resolves.toBe('next');
  });

  it.each([
    ['two ids', 'test.ids', 'test.ids', 'b'],
    ['two keys', 'test.key-1', 'test.key-2', 'a'],
  ])('runs the changes of %s side by side', async (_what, firstKey, secondKey, secondId) => {
    const log: string[] = [];
    const first = held(log, 'first');
    const second = held(log, 'second');
    const results = [createQueue(firstKey)('a', first.change), createQueue(secondKey)(secondId, second.change)];
    await settle();
    expect(log).toEqual(['first starts', 'second starts']);

    first.release();
    second.release();
    await Promise.all(results);
  });

  it('shares its queue with another of the same key', async () => {
    const log: string[] = [];
    const first = held(log, 'first');
    const second = held(log, 'second');
    const results = [createQueue('test.shared')('a', first.change), createQueue('test.shared')('a', second.change)];
    await settle();
    expect(log).toEqual(['first starts']);

    first.release();
    second.release();
    await Promise.all(results);
    expect(log).toEqual(['first starts', 'first ends', 'second starts', 'second ends']);
  });
});
