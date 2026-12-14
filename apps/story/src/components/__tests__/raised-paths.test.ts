import { DEMO_FRAME, RAISE, getMap, tiltPlane } from '@visual-flow/story-core';
import { loadOutlines, ringsOf, type MapOutlines } from '@visual-flow/story-maps';
import { beforeAll, describe, expect, it } from 'vitest';
import { heightLevels, raisedOutline, raisedParts, shadowPath, topPath, wallPath, type RaisedCountry } from '../tilt/raised-paths';
import type { DrawnMap } from '../tilt/tilted-path';

const WHOLE = { x: 0, y: 0, width: 1920, height: 1080 };
const PLACE: DrawnMap = { units: WHOLE, world: WHOLE };
const PLANE = tiltPlane(WHOLE, DEMO_FRAME, 45);
const outlineOf = (path: string) => raisedOutline(ringsOf(path), PLACE, PLANE, DEMO_FRAME, 100);

const SQUARE = 'M800 400L1000 400L1000 600L800 600Z';
const BACKWARDS = 'M800 400L800 600L1000 600L1000 400Z';
const HOLE = 'M850 450L850 550L950 550L950 450Z';

type Corner = [number, number];
const shapesOf = (path: string): Corner[][] => path.split('M').slice(1).map((shape) => shape.replace('Z', '').split('L').map((pair) => pair.split(' ').map(Number) as Corner));
const areaOf = (shape: Corner[]): number => shape.reduce((sum, [x, y], index) => sum + x * shape[(index + 1) % shape.length]![1] - shape[(index + 1) % shape.length]![0] * y, 0) / 2;

describe('heightLevels', () => {
  it.each([
    ['equal heights are one level', [36, 36, 36], [36]],
    ['close ones are drawn as high as the highest of them', [33, 31, 72], [33, 72]],
    ['a level never grows over the gap, step by step', [10, 12, 14, 16], [12, 16]],
    ['different ones, from low to high', [72, 37, 64], [37, 64, 72]],
    ['a country on the map has none', [0, 20], [20]],
  ])('%s', (_, heights, levels) => {
    expect(heightLevels(heights)).toEqual(levels);
  });
});

describe('the sides of a raised country', () => {
  it.each([
    ['a square', SQUARE, 1],
    ['a ring in the other direction', BACKWARDS, 1],
    ['a ring with a hole, whose far edge shows', SQUARE + HOLE, 2],
    ['a hole that runs as the ring around it', SQUARE + 'M850 450L950 450L950 550L850 550Z', 2],
  ])('are the ones that face the viewer, all in the same direction: %s', (_, path, count) => {
    const sides = shapesOf(wallPath(outlineOf(path), PLANE, 0, 50));
    expect(sides).toHaveLength(count);
    for (const side of sides) expect(areaOf(side)).toBeGreaterThan(0);
  });

  it('are one shape where they follow each other, from the foot up to the corners of the top', () => {
    const outline = outlineOf('M800 400L1000 400L1000 500L900 600L800 500Z');
    const [side, ...others] = shapesOf(wallPath(outline, PLANE, 0, 50));
    expect(others).toEqual([]);
    const corners = (height: number): string[] => shapesOf(topPath(outline, PLANE, height))[0]!.slice(2).map(String);
    expect(side!.map(String)).toEqual([...corners(0), ...corners(50).reverse()]);
  });

  it('show beside the middle of the view, where one looks at them from the side', () => {
    const leftOf = (path: string): number => shapesOf(wallPath(outlineOf(path), PLANE, 0, 50))[0]!.length;
    expect([leftOf(SQUARE), leftOf(SQUARE.replaceAll('1000', '300').replaceAll('800', '100'))]).toEqual([4, 6]);
  });

  it('are not there without a height, nor is a shadow', () => {
    expect(wallPath(outlineOf(SQUARE), PLANE, 0, 0)).toBe('');
    expect(shadowPath(outlineOf(SQUARE), PLANE, 0)).toBe('');
  });

  it('throw a shadow to the lower right, whose rings all run in the same direction', () => {
    const shadow = shapesOf(shadowPath(outlineOf(SQUARE + BACKWARDS.replaceAll('800', '1200').replaceAll('1000', '1400')), PLANE, 40));
    expect(shadow.map((shape) => areaOf(shape) > 0)).toEqual([true, true]);
    const [x, y] = shapesOf(topPath(outlineOf(SQUARE), PLANE, 0))[0]![0]!;
    expect(shadow[0]!.map(([left, top]) => [left - x, top - y])).toContainEqual([200, 140]);
  });
});

describe('raisedParts', () => {
  const map = getMap('western-europe')!;
  let outlines: MapOutlines;
  beforeAll(async () => {
    outlines = await loadOutlines('western-europe');
  });
  const raised = (heights: Record<string, number>): RaisedCountry[] =>
    Object.entries(heights).map(([code, raise]) => {
      const place: DrawnMap = { units: { x: 0, y: 0, width: map.width, height: map.height }, world: { x: 0, y: 0, width: map.width, height: map.height } };
      return { code, raise, anchor: map.regions.find((region) => region.code === code)!.anchor, outline: raisedOutline(ringsOf(outlines.regions[code]!), place, PLANE, DEMO_FRAME, RAISE.most) };
    });

  it('draws level by level: no top before the sides under it, and no low side over a higher top', () => {
    const parts = raisedParts(raised({ IT: 33, FR: 64, DE: 72 }), PLANE);
    expect(parts.map(({ kind, code }) => `${kind} ${code}`)).toEqual(['side DE', 'side FR', 'side IT', 'top IT', 'side DE', 'side FR', 'top FR', 'side DE', 'top DE']);
  });

  it('keeps the own height of each country within a level', () => {
    const [it, gb] = raisedParts(raised({ IT: 33, GB: 31 }), PLANE).filter(({ kind }) => kind === 'top').sort((one, other) => one.code.localeCompare(other.code)).reverse();
    expect(PLANE.heightFor(map.regions.find(({ code }) => code === 'IT')!.anchor, 33)).toBe(it!.height);
    expect(PLANE.heightFor(map.regions.find(({ code }) => code === 'GB')!.anchor, 31)).toBe(gb!.height);
  });

  it('numbers the levels, and so the number of a shape stays while its country rises', () => {
    const at = (share: number) => raisedParts(raised({ IT: 33 * share, DE: 72 * share }), PLANE).map(({ kind, code, level }) => `${kind} ${code} ${level}`);
    expect(at(1)).toEqual(['side DE 0', 'side IT 0', 'top IT 0', 'side DE 1', 'top DE 1']);
    expect(at(0.3)).toEqual(at(1));
  });

  it('draws nothing for countries on the map', () => {
    expect(raisedParts(raised({ IT: 0, FR: 0 }), PLANE)).toEqual([]);
  });
});
