import { describe, expect, it } from 'vitest';
import { MAP_IDS, getDataSet, getMap, getRegion, mapIndexSchema, projectLonLat, splitRegionRef } from '../index';

const EUROPE = getMap('western-europe')!;

describe('map index', () => {
  it('has the 13 countries of the sales data, with the same names and codes', () => {
    const rows = getDataSet('sales-by-country')!.rows;
    expect(rows).toHaveLength(13);
    expect(EUROPE.regions.map(({ code, name }) => ({ code, name }))).toEqual(rows.map(({ code, country }) => ({ code, name: country })));
  });

  it('keeps every box inside the map and every anchor inside its box', () => {
    for (const id of MAP_IDS) {
      const { width, height, regions } = getMap(id)!;
      for (const { code, box, anchor } of regions) {
        expect(box.x, code).toBeGreaterThanOrEqual(0);
        expect(box.y, code).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, code).toBeLessThanOrEqual(width);
        expect(box.y + box.height, code).toBeLessThanOrEqual(height);
        expect(anchor.x > box.x && anchor.x < box.x + box.width, code).toBe(true);
        expect(anchor.y > box.y && anchor.y < box.y + box.height, code).toBe(true);
      }
    }
  });

  it('finds a region by its reference', () => {
    expect(getRegion('western-europe/CH')?.name).toBe('Switzerland');
    expect(getRegion('western-europe/XX')).toBeUndefined();
    expect(getRegion('CH')).toBeUndefined();
    expect(getMap('atlantis')).toBeUndefined();
  });

  it('splits a reference at the last slash', () => {
    expect(splitRegionRef('ch/cantons/ZH')).toEqual({ mapId: 'ch/cantons', code: 'ZH' });
    expect(getRegion('ch/cantons/ZH')?.name).toBe('Zurich');
    // A map has its own codes: the same two letters are Belgium on another one.
    expect([getRegion('ch/cantons/BE')?.name, getRegion('western-europe/BE')?.name]).toEqual(['Bern', 'Belgium']);
    for (const ref of ['ZH', '/ZH', 'ch/']) expect(splitRegionRef(ref)).toBeUndefined();
  });

  it('says where a map lies on another one: on a region that exists, in its own shape', () => {
    const placed = MAP_IDS.map((id) => getMap(id)!).filter(({ place }) => place !== undefined);
    expect(placed.map(({ id }) => id)).toContain('ch/cantons');
    for (const { id, place, width, height } of placed) {
      const { map, region, box } = place!;
      const outer = getRegion(`${map}/${region}`);
      expect(outer, id).toBeDefined();
      expect(Math.abs(box.width / box.height / (width / height) - 1), id).toBeLessThan(0.005);
      // The region lies in the middle of the box, more or less.
      expect(box.x < outer!.anchor.x && outer!.anchor.x < box.x + box.width && box.y < outer!.anchor.y && outer!.anchor.y < box.y + box.height, id).toBe(true);
    }
    const { place: _, ...without } = EUROPE;
    expect(mapIndexSchema.safeParse({ ...without, place: { map: 'world', region: 'EU', box: { x: 0, y: 0, width: 0, height: 1 }, isExact: false } }).success).toBe(false);
  });

  it('refuses a region code used twice', () => {
    const [first] = EUROPE.regions;
    const result = mapIndexSchema.safeParse({ ...EUROPE, regions: [first, first] });
    expect(result.error?.issues[0]?.message).toBe('duplicate region code');
  });
});

describe('projectLonLat', () => {
  it('puts the centre of the projection where the index says', () => {
    const { centre, translate } = EUROPE.projection;
    const { x, y } = projectLonLat(EUROPE, ...centre);
    expect(x).toBeCloseTo(translate[0], 6);
    expect(y).toBeCloseTo(translate[1], 6);
  });

  it('has north up and east on the right', () => {
    const paris = projectLonLat(EUROPE, 2.35, 48.86);
    const berlin = projectLonLat(EUROPE, 13.4, 52.52);
    expect(berlin.x).toBeGreaterThan(paris.x);
    expect(berlin.y).toBeLessThan(paris.y);
  });

  it('draws the world with Equal Earth: straight latitudes, the middle where the index says, and both sides of 180° beside each other', () => {
    const world = getMap('world')!;
    const { centre, scale, translate } = world.projection;
    const middle = projectLonLat(world, centre[0], 0);
    expect([middle.x, middle.y]).toEqual([expect.closeTo(translate[0], 6), expect.closeTo(translate[1], 6)]);
    expect(projectLonLat(world, -100, 45).y).toBeCloseTo(projectLonLat(world, 120, 45).y, 9);
    expect(projectLonLat(world, 179.999, 10).x).toBeCloseTo(projectLonLat(world, -179.999, 10).x, 1);
    expect(projectLonLat(world, -179, 10).x).toBeGreaterThan(projectLonLat(world, 179, 10).x);
    // The published width and height of the whole earth on a sphere of radius 1.
    expect((projectLonLat(world, centre[0] + 179.9999, 0).x - translate[0]) / scale).toBeCloseTo(2.7066, 3);
    expect((translate[1] - projectLonLat(world, 0, 90).y) / scale).toBeCloseTo(1.3173, 3);
  });
});
