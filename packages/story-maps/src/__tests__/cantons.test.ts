/** The map of the cantons, and how it lies on Switzerland of `western-europe`. Reads the committed files only. */
import { getDataSet, getMap, projectLonLat } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { isOnRegion, loadOutlines } from '../index';
import { distancesFromBorder } from './country-border';
import { ringsOf } from './path-rings';

const cantons = getMap('ch/cantons')!;

const TOWNS: ReadonlyArray<[name: string, code: string, lon: number, lat: number]> = [
  ['Zurich', 'ZH', 8.5417, 47.3769],
  ['Bern', 'BE', 7.4474, 46.948],
  ['Lausanne', 'VD', 6.6323, 46.5197],
  ['Geneva', 'GE', 6.1432, 46.2044],
  ['Basel', 'BS', 7.5886, 47.5596],
  ['Chur', 'GR', 9.532, 46.8499],
  ['Appenzell', 'AI', 9.4096, 47.3306],
  ['Herisau', 'AR', 9.2793, 47.3861],
  ['Bellinzona', 'TI', 9.0244, 46.1946],
];

describe('ch/cantons', () => {
  it('has the 26 cantons of the data set, with the same names and codes', () => {
    const { rows } = getDataSet('customers-by-canton')!;
    expect(rows).toHaveLength(26);
    expect(cantons.regions.map(({ code, name }) => ({ code, name }))).toEqual(rows.map(({ code, canton }) => ({ code, name: canton })));
  });

  it.each(TOWNS)('draws %s in its canton and in no other', async (_name, code, lon, lat) => {
    const outlines = await loadOutlines('ch/cantons');
    const place = projectLonLat(cantons, lon, lat);
    expect(cantons.regions.filter((region) => isOnRegion(outlines, region.code, place)).map((region) => region.code)).toEqual([code]);
  });

  it('draws no land around the country, which the map below does', async () => {
    expect((await loadOutlines('ch/cantons')).land).toBe('');
    expect((await loadOutlines('ch/cantons', 'fine')).land).toBe('');
  });

  it('fills most of the frame and lies on Switzerland with the same projection', () => {
    const { box, isExact } = cantons.place!;
    expect(isExact).toBe(true);
    const country = getMap('western-europe')!.regions.find(({ code }) => code === 'CH')!.box;
    expect(country.height / box.height).toBeGreaterThan(0.85);
    for (const [inner, outer] of [[country.x - box.x, country.width], [country.y - box.y, country.height]] as const) {
      expect(inner).toBeGreaterThan(0);
      expect(inner + outer).toBeLessThan(outer === country.width ? box.width : box.height);
    }
  });

  it('ends where Switzerland ends on every side, within 3 px of a frame that it fills', async () => {
    const { box } = cantons.place!;
    const scale = box.width / cantons.width;
    const sides = (paths: string[]): number[] => {
      const points = paths.flatMap((path) => ringsOf(path).flat());
      const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    };
    const country = sides([(await loadOutlines('western-europe', 'fine')).regions.CH!]);
    const parts = sides(Object.values((await loadOutlines('ch/cantons')).regions)).map((each, index) => (index % 2 === 0 ? box.x : box.y) + each * scale);
    // The cantons are as wide as the frame there, so one unit of their map is one px.
    for (const [index, side] of parts.entries()) expect(Math.abs(side - country[index]!) / scale).toBeLessThan(3);
  });

  // Countries and cantons are two files of the source. 0.17 units are 2 px when the cantons fill the view.
  it.each(['coarse', 'fine'] as const)('has the outline of Switzerland (%s)', async (detail) => {
    const off = await distancesFromBorder('ch/cantons', detail);
    expect(off.length).toBeGreaterThan(400);
    expect(Math.max(...off)).toBeLessThan(0.35);
    expect(off.filter((each) => each <= 0.17).length / off.length).toBeGreaterThanOrEqual(0.99);
  });
});
