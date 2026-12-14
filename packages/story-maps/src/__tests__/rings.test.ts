import { describe, expect, it } from 'vitest';
import { bordersOf, loadOutlines, ringsOf } from '../index';

describe('ringsOf', () => {
  it('reads the corners of every ring, and the box around them', () => {
    const [first, second] = ringsOf('M0 5L10.5 0L10 20ZM-3 1L4 2L0 9Z');
    expect([...first!.points]).toEqual([0, 5, 10.5, 0, 10, 20]);
    expect(first!.box).toEqual({ x: 0, y: 0, width: 10.5, height: 20 });
    expect([...second!.points]).toEqual([-3, 1, 4, 2, 0, 9]);
  });

  it('reads lines that are not closed, and nothing from an empty path', async () => {
    expect([...ringsOf('M1 2L3 4')[0]!.points]).toEqual([1, 2, 3, 4]);
    expect(ringsOf('')).toEqual([]);
    const borders = bordersOf(await loadOutlines('western-europe'), 'CH');
    expect(ringsOf(borders)).toHaveLength(borders.split('M').length - 1);
  });

  it('reads a path once', () => {
    expect(ringsOf('M0 0L1 0L1 1Z')).toBe(ringsOf('M0 0L1 0L1 1Z'));
  });
});
