import { describe, expect, it } from 'vitest';
import { DEMO_FRAME } from '../types';
import { arrangeBoxes, arrangeInside, center, frameWindow } from '../verbs/arrange';
import { drillWindow } from '../verbs/drill';
import { nextRegion } from '../verbs/travel';

const square = { width: 100, height: 100 };
const sizes = { a: square, b: square, c: square, d: square };
const stage = { x: 0, y: 0, width: 1920, height: 1080 };

describe('arrangeBoxes', () => {
  it('centres a row on the stage with equal gaps', () => {
    const boxes = arrangeBoxes(['a', 'b', 'c'], 'row', { stage, sizes });
    const xs = ['a', 'b', 'c'].map((id) => boxes[id]?.x ?? NaN);
    expect(xs[1]! - xs[0]!).toBeCloseTo(xs[2]! - xs[1]!);
    expect(center(boxes.b!)).toEqual({ x: 960, y: 540 });
  });

  it('spaces a cycle evenly around its hub, starting at the top', () => {
    const hub = { x: 910, y: 490, width: 100, height: 100 };
    const boxes = arrangeBoxes(['a', 'b', 'c', 'd'], 'cycle', { stage, sizes, hub });
    const middles = ['a', 'b', 'c', 'd'].map((id) => center(boxes[id]!));
    const radii = middles.map((point) => Math.hypot(point.x - 960, point.y - 540));
    for (const radius of radii) expect(radius).toBeCloseTo(radii[0]!);
    expect(middles[0]!.x).toBeCloseTo(960);
    expect(middles[0]!.y).toBeLessThan(540);
    expect(radii[0]!).toBeGreaterThan(100);
  });

  it('shrinks a shape that would spill out of its stage', () => {
    const wide = { a: { width: 900, height: 300 }, b: { width: 900, height: 300 } };
    const small = { x: 0, y: 0, width: 1000, height: 600 };
    const boxes = arrangeInside(['a', 'b'], 'row', { stage: small, sizes: wide });
    expect(boxes.b!.x + boxes.b!.width).toBeLessThanOrEqual(1000.5);
    expect(boxes.a!.width / boxes.a!.height).toBeCloseTo(3);
  });
});

describe('windows', () => {
  it('frames any box at 16:9', () => {
    const window = frameWindow({ x: 0, y: 0, width: 100, height: 400 }, DEMO_FRAME);
    expect(window.width / window.height).toBeCloseTo(16 / 9);
    expect(window.height).toBeCloseTo(400);
  });

  it('drills at most 4× closer than the view it leaves', () => {
    const tiny = { x: 1000, y: 500, width: 10, height: 10 };
    const window = drillWindow(tiny, stage, DEMO_FRAME, false);
    expect(window.width).toBeCloseTo(1920 / 4);
    expect(window.width / window.height).toBeCloseTo(16 / 9);
  });

  it('places the next region one window away', () => {
    expect(nextRegion(stage, 'right').x).toBeGreaterThan(1920);
    expect(nextRegion(stage, 'above').y).toBeLessThan(-1080);
  });
});
