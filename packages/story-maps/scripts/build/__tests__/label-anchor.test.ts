import { describe, expect, it } from 'vitest';
import type { Ring } from '../geometry';
import { closeRoom, labelAnchor, labelRoom, narrowestRoom } from '../label-anchor';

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

describe('closeRoom', () => {
  /** 100 wide above y = 50, and only 60 wide below it. */
  const STEP: Ring = [[0, 0], [100, 0], [100, 50], [80, 50], [80, 100], [20, 100], [20, 50], [0, 50]];

  it('counts the narrowest place along the line', () => {
    expect(narrowestRoom(STEP, { x: 50, y: 20 }, 10)).toBeCloseTo(100);
    expect(narrowestRoom(STEP, { x: 50, y: 45 }, 10)).toBeCloseTo(60);
  });

  it('moves the line off a step where that gives much more room, no further than needed', () => {
    const { y, room } = closeRoom(STEP, { x: 50, y: 45 }, 10);
    expect(room).toBeCloseTo(100);
    expect(y).toBeLessThan(45);
    expect(y).toBeGreaterThan(35);
  });

  it('stays on the anchor for a little more room', () => {
    const slope: Ring = [[0, 0], [100, 0], [80, 100], [20, 100]];
    expect(closeRoom(slope, { x: 50, y: 50 }, 10).y).toBe(50);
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
