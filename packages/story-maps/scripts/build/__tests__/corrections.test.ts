import type { Position } from 'geojson';
import { describe, expect, it } from 'vitest';
import { applyCorrections, type LandCorrection } from '../corrections';
import { polygonsOf, type CountryFeature } from '../geometry';

const country = (adm0: string, ...rings: Position[][]): CountryFeature => ({
  type: 'Feature',
  properties: { ADM0_A3: adm0 },
  geometry: { type: 'MultiPolygon', coordinates: rings.map((ring) => [[...ring, ring[0]!]]) },
});

/** The border between the peninsula and the mainland, west to east. */
const ISTHMUS: Position[] = [[4, 10], [5, 9.5], [6, 10]];
const MAINLAND: Position[] = [[0, 10], ...ISTHMUS, [10, 10], [10, 20], [0, 20]];
const PENINSULA: Position[] = [...[...ISTHMUS].reverse(), [3, 6], [7, 6]];
const ISLAND: Position[] = [[12, 12], [12, 13], [13, 13]];
const EXCLAVE: Position[] = [[-20, 10], [-20, 12], [-18, 12]];
const FAR_LAND: Position[] = [[30, 10], [30, 40], [60, 40], [60, 10]];

const TAKER = country('TTT', MAINLAND, ISLAND);
const GIVER = country('GGG', FAR_LAND, PENINSULA, EXCLAVE);
const OTHER = country('OOO', [[70, 0], [70, 5], [75, 5]]);
const FEATURES = [OTHER, GIVER, TAKER];
const CORRECTION: LandCorrection = { name: 'Peninsula', from: 'GGG', to: 'TTT', part: [2, 5, 8, 11] };

const pointsOf = (feature: CountryFeature): string[] => polygonsOf(feature).flat(2).map(String);

describe('applyCorrections', () => {
  const [other, giver, taker] = applyCorrections(FEATURES, [CORRECTION]);

  it('joins the land to the other country, with no border left between them', () => {
    const [joined, island, ...rest] = polygonsOf(taker!);
    expect(rest).toEqual([]);
    expect(island![0]).toHaveLength(ISLAND.length + 1);
    // One ring around both. Only the ends of the old border are left, as corners of the coast.
    expect(joined).toHaveLength(1);
    expect(joined![0]!.map(String)).toEqual(expect.arrayContaining([...MAINLAND, ...PENINSULA].map(String).filter((point) => point !== '5,9.5')));
    expect(pointsOf(taker!)).not.toContain('5,9.5');
  });

  it('moves nothing else, and leaves the source data as it was', () => {
    expect(polygonsOf(giver!)).toEqual([polygonsOf(GIVER)[0], polygonsOf(GIVER)[2]]);
    expect(other).toBe(OTHER);
    expect(polygonsOf(GIVER)).toHaveLength(3);
    expect(polygonsOf(TAKER)).toHaveLength(2);
  });

  it('fails when the land is not there', () => {
    expect(() => applyCorrections(FEATURES, [{ ...CORRECTION, part: [100, 0, 110, 10] }])).toThrow('correction "Peninsula": no polygon of GGG');
    expect(() => applyCorrections([OTHER, TAKER], [CORRECTION])).toThrow('0 features with ADM0_A3 "GGG"');
  });

  it('fails when the land does not touch the other country', () => {
    expect(() => applyCorrections(FEATURES, [{ ...CORRECTION, part: [-21, 9, -17, 13] }])).toThrow('shares no border with TTT');
  });
});
