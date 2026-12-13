import { beforeEach, describe, expect, it, vi } from 'vitest';

const ID = 'western-europe';

describe('loading outlines', () => {
  let maps: typeof import('../index');
  beforeEach(async () => {
    vi.resetModules();
    maps = await import('../index');
  });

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
});
