import type { MapIndex, MapProjection } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import type { LonLat } from '../config';
import { placeOnMap } from '../place-map';

const PROJECTION: MapProjection = { type: 'lambert-azimuthal-equal-area', centre: [4, 48.5], scale: 2400, translate: [960, 540] };
const COAST: LonLat[] = [[6, 46], [10, 46], [10, 48], [6, 48], [8, 47.5]];

const mapWith = (projection: Partial<MapProjection>): MapIndex => ({ id: 'test', title: 'Test', source: 'test', hash: '0'.repeat(16), width: 1920, height: 1080, regions: [], projection: { ...PROJECTION, ...projection } });

describe('placeOnMap', () => {
  const outer = mapWith({});

  it('puts a map on itself', () => {
    expect(placeOnMap(outer, outer, COAST)).toEqual({ box: { x: 0, y: 0, width: 1920, height: 1080 }, isExact: true });
  });

  it('finds a map of another size and place with the same projection exactly', () => {
    const { box, isExact } = placeOnMap(mapWith({ scale: 24_000, translate: [100, -200] }), outer, COAST);
    expect(isExact).toBe(true);
    expect(box.width).toBeCloseTo(192, 2);
    expect(box.height).toBeCloseTo(108, 2);
    // The centre of the projection lies on itself.
    expect([box.x + (100 / 1920) * box.width, box.y + (-200 / 1080) * box.height].map(Math.round)).toEqual([960, 540]);
  });

  it('finds the nearest place of a map with another centre, in its own shape, and says that it is not exact', () => {
    const { box, isExact } = placeOnMap(mapWith({ centre: [20, 40], scale: 24_000 }), outer, COAST);
    expect(isExact).toBe(false);
    expect(box.width / box.height).toBeCloseTo(1920 / 1080, 3);
  });

  it('needs corners', () => {
    expect(() => placeOnMap(outer, outer, [])).toThrow('no corners');
  });
});
