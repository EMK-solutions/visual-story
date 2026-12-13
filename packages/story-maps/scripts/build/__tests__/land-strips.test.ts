import { describe, expect, it } from 'vitest';
import type { Ring } from '../geometry';
import { landStrips } from '../land-strips';

describe('landStrips', () => {
  const box = { x: 100, y: 0, width: 100, height: 64 };

  it('reaches from border to border where the land is straight', () => {
    const square: Ring = [[100, 0], [200, 0], [200, 64], [100, 64]];
    expect(landStrips(square, box)).toEqual(Array.from({ length: 32 }, () => [0, 1000]));
  });

  it('takes the wider arm of a U, and the narrowest place of a slope', () => {
    const shape: Ring = [[100, 0], [120, 0], [120, 32], [140, 32], [140, 0], [200, 0], [200, 64], [132, 64]];
    const strips = landStrips(shape, box);
    expect(strips[0]).toEqual([400, 1000]);
    // Below the notch the left border runs inwards, so a strip begins where its lower end does.
    expect(strips[31]![0]).toBeGreaterThanOrEqual(318);
    expect(strips[31]![1]).toBe(1000);
  });

  it('is empty where no piece lasts for a whole strip', () => {
    const flat: Ring = [[100, 0.9], [200, 0.2], [200, 0.4], [100, 1.1]];
    expect(landStrips(flat, box)[0]).toEqual([0, 0]);
    expect(landStrips(flat, box)[20]).toEqual([0, 0]);
  });
});
