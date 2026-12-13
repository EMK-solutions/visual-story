import { describe, expect, it } from 'vitest';
import { bordersOf, isOnRegion, loadOutlines, sharedBorders } from '../index';
import type { MapOutlines } from '../types';

/** Two squares side by side, `A` and `B`, with land below both. They run along their border in opposite directions. */
const SQUARES = {
  regions: { A: 'M0 0L10 0L10 10L0 10Z', B: 'M10 10L10 0L20 0L20 10Z' },
  land: 'M0 10L10 10L20 10L20 20L0 20Z',
} as unknown as MapOutlines;
/** The lines of a path, each with its lower end first, sorted. */
const linesOf = (path: string): string[] =>
  path
    .split('M')
    .slice(1)
    .flatMap((part) => {
      const points = part.replace('Z', '').split('L').map((point) => point.trim());
      return points.slice(1).map((point, index) => [points[index]!, point].sort().join(' - '));
    })
    .sort();

describe('the borders of a map', () => {
  it('are each there once, without coasts', () => {
    expect(linesOf(sharedBorders(SQUARES, new Set()))).toEqual(['0 10 - 10 10', '10 0 - 10 10', '10 10 - 20 10']);
  });

  it('leave out those of regions that are drawn by themselves', () => {
    expect(linesOf(sharedBorders(SQUARES, new Set(['A'])))).toEqual(['10 10 - 20 10']);
    expect(linesOf(bordersOf(SQUARES, 'A'))).toEqual(['0 10 - 10 10', '10 0 - 10 10']);
  });

  it('are much less to draw than all outlines on the real map', async () => {
    const outlines = (await loadOutlines('western-europe'))!;
    const count = (path: string): number => linesOf(path).length;
    const borders = sharedBorders(outlines, new Set());
    expect(new Set(linesOf(borders)).size).toBe(count(borders));
    expect(count(borders)).toBeLessThan(count([...Object.values(outlines.regions), outlines.land].join('')) / 2);
  });
});

describe('isOnRegion', () => {
  it('knows the land of a region from that of its neighbour and from a hole', () => {
    expect([[5, 5], [15, 5], [5, 15]].map(([x, y]) => isOnRegion(SQUARES, 'A', { x: x!, y: y! }))).toEqual([true, false, false]);
    const ring = { ...SQUARES, regions: { A: 'M0 0L30 0L30 30L0 30ZM10 10L20 10L20 20L10 20Z' } };
    expect([[5, 5], [15, 15]].map(([x, y]) => isOnRegion(ring, 'A', { x: x!, y: y! }))).toEqual([true, false]);
    expect(isOnRegion(SQUARES, 'XX', { x: 5, y: 5 })).toBe(false);
  });
});
