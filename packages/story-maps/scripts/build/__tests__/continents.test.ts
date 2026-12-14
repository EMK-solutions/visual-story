import type { Position } from 'geojson';
import { describe, expect, it } from 'vitest';
import { continentOf, continentShapes, splitByLine, URAL_LINE } from '../continents';
import type { LonLat } from '../config';
import type { CountryFeature } from '../geometry';
import { dissolvedRings, ringArea } from '../outlines';

/** A square around a place. */
const around = (lon: number, lat: number, half = 0.5): Position[][] => [[[lon - half, lat - half], [lon - half, lat + half], [lon + half, lat + half], [lon + half, lat - half], [lon - half, lat - half]]];
const areaOf = ([ring]: Position[][]): number => ringArea(ring!.slice(0, -1) as Array<[number, number]>);
const country = (code: string, continent: string | undefined, ...polygons: Position[][][]): CountryFeature => ({ type: 'Feature', properties: { ADM0_A3: code, ...(continent === undefined ? {} : { CONTINENT: continent }) }, geometry: { type: 'MultiPolygon', coordinates: polygons } });

describe('the continent of a piece of land', () => {
  it.each([
    ['what the source says', 'TUR', 'Asia', [33, 39], 'AS'],
    ['Georgia', 'GEO', 'Asia', [44, 42], 'AS'],
    ['Cyprus', 'CYP', 'Asia', [33, 35], 'EU'],
    ['Northern Cyprus', 'CYN', 'Asia', [33.5, 35.3], 'EU'],
    ['France', 'FRA', 'Europe', [2, 47], 'EU'],
    ['Corsica', 'FRA', 'Europe', [9, 42], 'EU'],
    ['French Guiana', 'FRA', 'Europe', [-53, 4], 'SA'],
    ['Guadeloupe', 'FRA', 'Europe', [-61.5, 16.2], 'NA'],
    ['Réunion', 'FRA', 'Europe', [55.5, -21.1], 'AF'],
    ['Mallorca', 'ESP', 'Europe', [3, 39.6], 'EU'],
    ['the Canary Islands', 'ESP', 'Europe', [-15.6, 28], 'AF'],
    ['Ceuta', 'ESP', 'Europe', [-5.35, 35.89], 'AF'],
    ['Alaska', 'USA', 'North America', [-150, 65], 'NA'],
    ['Hawaii', 'USA', 'North America', [-155.5, 19.6], 'OC'],
    ['St. Lawrence Island', 'USA', 'North America', [-170.3, 63.4], null],
    ['Attu', 'USA', 'North America', [172.9, 52.9], null],
    ['Mauritius', 'MUS', 'Seven seas (open ocean)', [57.5, -20.3], 'AF'],
    ['the Maldives', 'MDV', 'Seven seas (open ocean)', [73, 4], 'AS'],
    ['South Georgia', 'SGS', 'Seven seas (open ocean)', [-37, -54], null],
    ['Antarctica', 'ATA', 'Antarctica', [0, -80], null],
  ] as Array<[string, string, string, LonLat, string | null]>)('%s', (_, code, continent, [lon, lat], wanted) => {
    expect(continentOf(around(lon, lat, 0.01), { code, continent })).toBe(wanted);
  });

  it('stops at a name it does not know', () => {
    expect(() => continentOf(around(0, 0), { code: 'ATL', continent: 'Atlantis' })).toThrow('ATL: unknown continent "Atlantis"');
  });
});

describe('a polygon cut along a line', () => {
  const square = around(5, 5, 5);
  const reversed = square.map((ring) => [...ring].reverse());
  const line: LonLat[] = [[4, -1], [6, 4], [5, 11]];

  it.each([['one way round', square, line], ['the other', reversed, line], ['with the line from the other end', square, [...line].reverse()]])('gives two closed parts with the whole area and the same cut, %s', (_, polygon, cut) => {
    const parts = splitByLine(polygon, cut);
    for (const [ring] of parts) expect(ring![0]).toEqual(ring!.at(-1));
    const areas = parts.map(areaOf).sort((a, b) => a - b);
    expect(areas[0]! + areas[1]!).toBeCloseTo(100, 9);
    expect(areas[0]).toBeGreaterThan(40);
    for (const part of parts) expect(part[0]).toContainEqual([6, 4]);
    expect(dissolvedRings(parts.map(([ring]) => ring!.slice(0, -1) as Array<[number, number]>))).toHaveLength(1);
  });

  it.each([['beside it', [[20, 0], [20, 10]], 0], ['that ends in it', [[5, -1], [5, 5]], 1], ['that comes back', [[2, -1], [3, 5], [4, -1], [8, 11]], 4]] as Array<[string, LonLat[], number]>)('stops at a line %s', (_, cut, times) => {
    expect(() => splitByLine(square, cut)).toThrow(`crosses the polygon ${times} times, expected 2`);
  });

  it('stops at a polygon with a hole', () => {
    expect(() => splitByLine([...square, ...around(5, 5, 1)], line)).toThrow('without holes');
  });
});

describe('the shapes of the continents', () => {
  const mainland: Position[][] = [[[30, 49], [30, 60], [30, 68.5], [90, 68.5], [150, 68.5], [150, 50.5], [30, 50.5], [30, 49]].slice(1) as Position[]].map((ring) => [...ring, ring[0]!]);
  const russia = country('RUS', 'Europe', mainland, around(21, 54.8), around(57, 73), around(143, 50));

  it('split Russia at the Urals, its islands by their place', () => {
    const shapes = continentShapes([russia]);
    expect(shapes.map(({ key }) => key)).toEqual(['AS', 'EU']);
    const [asia, europe] = shapes.map(({ geometry }) => geometry.coordinates as Position[][][]);
    expect(europe).toHaveLength(3);
    expect(asia).toHaveLength(2);
    expect(areaOf(europe![0]!) + areaOf(asia![0]!)).toBeCloseTo(areaOf(mainland), 6);
    const inner = URAL_LINE.filter(([, lat]) => lat > 51 && lat < 68);
    for (const half of [europe![0]!, asia![0]!]) for (const corner of inner) expect(half[0]).toContainEqual(corner);
  });

  it('put countries together in the order of the source, without what is not drawn', () => {
    const shapes = continentShapes([country('AAA', 'Africa', around(10, 0)), country('ATA', 'Antarctica', around(0, -80)), country('BBB', 'Africa', around(11, 0)), country('FRA', 'Europe', around(2, 47), around(-53, 4))]);
    expect(shapes.map(({ key, geometry }) => [key, geometry.coordinates.length])).toEqual([['AF', 2], ['EU', 1], ['SA', 1]]);
  });

  it('stop at a country without a continent', () => {
    expect(() => continentShapes([country('AAA', undefined, around(0, 0))])).toThrow('AAA has no CONTINENT');
  });
});

describe('dissolved rings', () => {
  it('lose the lines between them, also where the corners are a little apart, and keep a lake', () => {
    const ring = (x: number, y: number, size: number): Array<[number, number]> => [[x, y], [x + size, y], [x + size, y + size], [x, y + size]];
    const joined = dissolvedRings([ring(0, 0, 10), ring(10.0002, 0, 10)]);
    expect(joined).toHaveLength(1);
    expect(ringArea(joined[0]!)).toBeCloseTo(200, 1);
    expect(dissolvedRings([ring(0, 0, 10), ring(4, 4, 2)])).toHaveLength(2);
    // A hole that another country fills.
    expect(dissolvedRings([ring(0, 0, 10), ring(4, 4, 2), ring(4, 4, 2)])).toHaveLength(1);
  });
});
