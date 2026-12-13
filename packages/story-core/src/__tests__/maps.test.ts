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
    expect(getRegion('ch/cantons/ZH')).toBeUndefined();
    for (const ref of ['ZH', '/ZH', 'ch/']) expect(splitRegionRef(ref)).toBeUndefined();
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
});
