import type { Position } from 'geojson';
import { describe, expect, it } from 'vitest';
import { boxOfPath, isInside, ringsOf } from '../../../src/__tests__/path-rings';
import { buildMap } from '../build-map';
import type { MapConfig } from '../config';
import { countryFeatures, type CountryFeature } from '../geometry';

function country(adm0: string, ...rings: Position[][]): CountryFeature {
  return {
    type: 'Feature',
    properties: { ADM0_A3: adm0 },
    geometry: { type: 'MultiPolygon', coordinates: rings.map((ring) => [[...ring, ring[0]!]]) },
  };
}

function square(west: number, south: number, size: number): Position[] {
  return [[west, south], [west, south + size], [west + size, south + size], [west + size, south]];
}

/** South to north, with one corner that is too flat to survive. */
const BORDER: Position[] = [[10, 45], [10.6, 47], [9.5, 50], [9.503, 50.01], [10.4, 53], [10, 55]];
const OVERSEAS = square(-53, 3, 3);
const ISLET = square(12, 55.02, 0.02);

const WEST = country('AAA', [[5, 45], ...BORDER, [5, 55]], OVERSEAS);
// Wound the other way round on purpose: the build must not depend on it.
const EAST = country('BBB', [...[...BORDER].reverse(), [15, 45], [15, 55]], ISLET);
const NEIGHBOUR = country('CCC', [[15, 45], [15, 55], [25, 55], [25, 45]]);
const FAR_AWAY = country('FAR', square(150, -40, 10));
const COUNTRIES = [NEIGHBOUR, EAST, WEST, FAR_AWAY];

const CONFIG: MapConfig = {
  id: 'test',
  title: 'Test',
  source: 'hand-written',
  centre: [10, 50],
  width: 1000,
  height: 600,
  margin: 20,
  regions: [
    { code: 'AA', adm0: 'AAA', name: 'West', mainPart: [0, 40, 20, 60] },
    { code: 'BB', adm0: 'BBB', name: 'East' },
  ],
};

function single(feature: CountryFeature): ReturnType<typeof buildMap> {
  return buildMap([...COUNTRIES, feature], {
    ...CONFIG,
    regions: [...CONFIG.regions, { code: 'XX', adm0: feature.properties.ADM0_A3, name: 'Extra' }],
  });
}

describe('buildMap', () => {
  const { index, outlines, fine } = buildMap(COUNTRIES, CONFIG);

  it('draws a shared border with the same points in both countries', () => {
    const west = ringsOf(outlines.regions.AA!).flat().map(String);
    const east = ringsOf(outlines.regions.BB!).flat().map(String);
    // Five of the six border points: the flat corner is gone on both sides.
    expect(west.filter((point) => east.includes(point))).toHaveLength(BORDER.length - 1);
  });

  it('drops an overseas part, which does not stretch the box', () => {
    expect(ringsOf(outlines.regions.AA!)).toHaveLength(1);
    const [west, east] = index.regions;
    expect(west!.box.width).toBeLessThan(CONFIG.width / 2);
    // A fit to both parts would leave the two countries a fraction of the height.
    expect(west!.box.height).toBeGreaterThan(CONFIG.height * 0.85);
  });

  it('keeps box and path together, and centres the regions', () => {
    for (const { code, box } of index.regions) {
      const drawn = boxOfPath(outlines.regions[code]!);
      for (const side of ['x', 'y', 'width', 'height'] as const) expect(box[side]).toBeCloseTo(drawn[side], 5);
    }
    const [west, east] = index.regions;
    expect((west!.box.x + east!.box.x + east!.box.width) / 2).toBeCloseTo(CONFIG.width / 2, 0);
  });

  it('draws the neighbour as land, cut a little outside the map, and nothing from far away', () => {
    expect(Object.keys(outlines.regions)).toEqual(['AA', 'BB']);
    expect(index.regions.map(({ code }) => code)).toEqual(['AA', 'BB']);
    const land = boxOfPath(outlines.land);
    expect(ringsOf(outlines.land)).toHaveLength(1);
    expect(land.x + land.width).toBeGreaterThan(index.regions[1]!.box.x + index.regions[1]!.box.width);
    expect(land.x + land.width).toBeLessThanOrEqual(CONFIG.width + 40);
  });

  it('leaves out a tiny island', () => {
    expect(ringsOf(outlines.regions.BB!)).toHaveLength(1);
  });

  it.each([0.04, 0.02])('keeps the largest ring of a country of %s degrees', (size) => {
    const built = single(country('XXX', square(3, 50, size), square(3.2, 50, size / 2)));
    expect(ringsOf(built.outlines.regions.XX!)).toHaveLength(1);
    expect(built.index.regions[2]!.box.width).toBeGreaterThan(0);
  });

  it('puts the anchor of a U-shaped country inside it', () => {
    const built = single(country('UUU', [[0, 46], [0, 54], [1, 54], [1, 47], [3, 47], [3, 54], [4, 54], [4, 46]]));
    const { anchor, box } = built.index.regions[2]!;
    const path = built.outlines.regions.XX!;
    expect(isInside(path, { x: box.x + box.width / 2, y: box.y + box.height / 2 })).toBe(false);
    expect(isInside(path, anchor)).toBe(true);
  });

  it('takes the anchor of the config when there is one', () => {
    const regions = [{ ...CONFIG.regions[0]!, anchor: CONFIG.centre }];
    const built = buildMap(COUNTRIES, { ...CONFIG, regions });
    const [x, y] = built.index.projection.translate;
    expect(built.index.regions[0]!.anchor.x).toBeCloseTo(x, 0);
    expect(built.index.regions[0]!.anchor.y).toBeCloseTo(y, 0);
  });

  it('gives the same result twice, with one hash in both files', () => {
    expect(buildMap(COUNTRIES, CONFIG)).toEqual({ index, outlines, fine });
    expect(index.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(outlines.hash).toBe(index.hash);
  });

  it('gives a fine level with the corner that is too flat for the coarse one', () => {
    expect([outlines.detail, fine.detail]).toEqual(['coarse', 'fine']);
    expect(index.fineHash).toBe(fine.hash);
    expect(fine.hash).not.toBe(outlines.hash);
    const corners = (path: string): number => ringsOf(path).flat().length;
    expect(corners(fine.regions.AA!)).toBe(corners(outlines.regions.AA!) + 1);
    expect(Object.keys(fine.regions)).toEqual(['AA', 'BB']);
  });

  it('names an unknown country and an empty main part', () => {
    const regions = (change: object) => [{ ...CONFIG.regions[0]!, ...change }];
    expect(() => buildMap(COUNTRIES, { ...CONFIG, regions: regions({ adm0: 'ZZZ' }) })).toThrow('"ZZZ"');
    expect(() => buildMap(COUNTRIES, { ...CONFIG, regions: regions({ mainPart: [100, 0, 110, 10] }) })).toThrow('AAA');
  });
});

describe('countryFeatures', () => {
  it('refuses data of another shape', () => {
    expect(() => countryFeatures({ type: 'Topology' })).toThrow('feature collection');
    expect(() => countryFeatures({ features: [WEST, { type: 'Feature', properties: {}, geometry: null }] })).toThrow('feature 1');
    expect(countryFeatures({ features: COUNTRIES })).toEqual(COUNTRIES);
  });
});
