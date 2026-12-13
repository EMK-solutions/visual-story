import { describe, expect, it } from 'vitest';
import type { Ring } from '../geometry';
import { labelAnchor, labelRoom } from '../label-anchor';

const expectAnchor = (ring: Ring, [x, y]: [number, number]): void => {
  for (const each of [ring, [...ring].reverse()]) {
    const anchor = labelAnchor(each);
    expect(anchor[0]).toBeCloseTo(x, 6);
    expect(anchor[1]).toBeCloseTo(y, 6);
  }
};

describe('labelAnchor', () => {
  it('is the middle of a rectangle', () => {
    expectAnchor([[10, 20], [50, 20], [50, 40], [10, 40]], [30, 30]);
  });

  it('is halfway between the borders at the height of the centre of area', () => {
    // A right triangle: its centre of area is at a third of the height, where it is 8 wide.
    expectAnchor([[0, 0], [12, 0], [0, 12]], [4, 4]);
  });

  it('is in the longest piece when a hollow cuts the line', () => {
    // A U with a wide left arm. Its centre of area is in the hollow.
    const ring: Ring = [[0, 0], [4, 0], [4, 9], [8, 9], [8, 0], [10, 0], [10, 10], [0, 10]];
    expect(labelAnchor(ring)[0]).toBeCloseTo(2, 6);
  });
});

describe('labelRoom', () => {
  it('is the width of the land for an anchor in its middle, and less for one beside it', () => {
    const ring: Ring = [[0, 0], [100, 0], [100, 60], [0, 60]];
    expect(labelRoom(ring, { x: 50, y: 30 })).toBeCloseTo(100);
    expect(labelRoom(ring, { x: 30, y: 30 })).toBeCloseTo(60);
  });

  it('takes the mean over the height of the letters, so land lower than that has less', () => {
    const ring: Ring = [[0, 0], [100, 0], [100, 10], [0, 10]];
    const room = labelRoom(ring, { x: 50, y: 5 });
    expect(room).toBeGreaterThan(0);
    expect(room).toBeLessThan(60);
  });
});
