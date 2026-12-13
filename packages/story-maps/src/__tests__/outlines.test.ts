import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// Compiles story-core before the tests, as that can take longer than a hook may when every package is checked at once.
import '../index';

const ID = 'western-europe';
/** A fresh import takes about a second alone, and over ten when the whole workspace is tested at once. */
const IMPORT_TIMEOUT_MS = 60_000;

describe('loading outlines', () => {
  let maps: typeof import('../index');
  beforeEach(async () => {
    vi.resetModules();
    maps = await import('../index');
  }, IMPORT_TIMEOUT_MS);

  it('has nothing before loading and the outlines after it', async () => {
    expect(maps.outlinesOf(ID)).toBeUndefined();
    const outlines = await maps.loadOutlines(ID);
    expect(outlines.id).toBe(ID);
    expect(maps.outlinesOf(ID)).toBe(outlines);
  });

  it('shares one request', () => {
    expect(maps.loadOutlines(ID)).toBe(maps.loadOutlines(ID));
  });

  it('rejects an unknown map, which can be asked for again', async () => {
    const first = maps.loadOutlines('atlantis');
    await expect(first).rejects.toThrow('"atlantis"');
    const second = maps.loadOutlines('atlantis');
    expect(second).not.toBe(first);
    await expect(second).rejects.toThrow('"atlantis"');
    await expect(maps.loadOutlines('constructor')).rejects.toThrow('no outlines');
  });

  it('loads each level on its own, the coarse one unless asked', async () => {
    const request = vi.spyOn(globalThis, 'fetch');
    const fine = await maps.loadOutlines(ID, 'fine');
    expect(fine.detail).toBe('fine');
    expect(maps.outlinesOf(ID)).toBeUndefined();
    expect(maps.outlinesOf(ID, 'fine')).toBe(fine);
    const coarse = await maps.loadOutlines(ID);
    expect(coarse.detail).toBe('coarse');
    expect(maps.outlinesOf(ID)).toBe(coarse);
    expect(request.mock.calls.map(([address]) => String(address).split('.').at(-2))).toEqual(['fine', 'coarse']);
    request.mockRestore();
  });

  it('keeps a failure of one level away from the other, and refuses the file of the other level', async () => {
    const coarse = await maps.loadOutlines(ID);
    const request = vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async () => new Response(JSON.stringify(coarse)));
    await expect(maps.loadOutlines(ID, 'fine')).rejects.toThrow('does not hold its outlines (fine)');
    expect(maps.outlinesOf(ID)).toBe(coarse);
    expect(maps.outlinesOf(ID, 'fine')).toBeUndefined();
    expect((await maps.loadOutlines(ID, 'fine')).detail).toBe('fine');
    request.mockRestore();
    await expect(maps.loadOutlines('atlantis', 'fine')).rejects.toThrow('no outlines');
  });

  describe('after a failure', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    const answer = (value: unknown, init?: ResponseInit) => new Response(JSON.stringify(value), init);
    it.each<[string, () => Promise<Response>, string]>([
      ['no connection', () => Promise.reject(new TypeError('Failed to fetch')), 'Failed to fetch'],
      ['an error of the server', async () => answer({ error: 'gone' }, { status: 503 }), 'status 503'],
      ['the outlines of another map', async () => answer({ id: 'atlantis', hash: '', regions: {}, land: '' }), 'does not hold its outlines'],
      ['outlines of another build', async () => answer({ id: ID, hash: '0000000000000000', regions: {}, land: '' }), 'does not hold its outlines'],
      ['a page instead of data', async () => new Response('<html>'), 'JSON'],
    ])('(%s) asks the server again, past the cache, and then has the outlines', async (_name, fail, message) => {
      const request = vi.spyOn(globalThis, 'fetch').mockImplementationOnce(fail);
      await expect(maps.loadOutlines(ID)).rejects.toThrow(message);
      expect(maps.outlinesOf(ID)).toBeUndefined();
      const outlines = await maps.loadOutlines(ID);
      expect(outlines.regions.FR).toMatch(/^M/);
      expect(maps.outlinesOf(ID)).toBe(outlines);
      expect(request.mock.calls.map(([, init]) => init?.cache)).toEqual([undefined, 'reload']);
    });
  });
});
