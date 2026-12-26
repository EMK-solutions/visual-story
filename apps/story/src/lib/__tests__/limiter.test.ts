import { describe, expect, it } from 'vitest';
import { createLimiter } from '../limiter';

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** Jobs the test ends one by one; `started` in the order they began. */
function jobs() {
  const started: string[] = [];
  const ends = new Map<string, { resolve: (value: string) => void; reject: (error: Error) => void }>();
  const job = (name: string) => () => {
    started.push(name);
    return new Promise<string>((resolve, reject) => ends.set(name, { resolve, reject }));
  };
  return { started, job, end: (name: string) => ends.get(name)?.resolve(name), fail: (name: string) => ends.get(name)?.reject(new Error(name)) };
}

describe('createLimiter', () => {
  it('runs at most so many at a time, the others in order', async () => {
    const limit = createLimiter(2);
    const { started, job, end } = jobs();
    const all = Promise.all(['a', 'b', 'c', 'd'].map((name) => limit(job(name))));
    await settle();
    expect(started).toEqual(['a', 'b']);
    end('b');
    const late = limit(job('e'));
    await settle();
    expect(started).toEqual(['a', 'b', 'c']);
    end('a');
    end('c');
    await settle();
    expect(started).toEqual(['a', 'b', 'c', 'd', 'e']);
    end('d');
    end('e');
    expect(await all).toEqual(['a', 'b', 'c', 'd']);
    expect(await late).toBe('e');
  });

  it('goes on after a failure, and has all its places again', async () => {
    const limit = createLimiter(1);
    const { started, job, end, fail } = jobs();
    const first = limit(job('a'));
    const second = limit(job('b'));
    await settle();
    fail('a');
    await expect(first).rejects.toThrow('a');
    await settle();
    expect(started).toEqual(['a', 'b']);
    end('b');
    expect(await second).toBe('b');
    await expect(limit(() => { throw new Error('at once'); })).rejects.toThrow('at once');
    const last = [limit(job('c')), limit(job('d'))];
    await settle();
    expect(started).toEqual(['a', 'b', 'c']);
    end('c');
    await settle();
    end('d');
    expect(await Promise.all(last)).toEqual(['c', 'd']);
  });
});
