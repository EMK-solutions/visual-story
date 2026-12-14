/** The map of the states of Germany, and how it lies on Germany of `western-europe`. Reads the committed files only. */
import { regionNameFit, getMap, projectLonLat } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { isOnRegion, loadOutlines } from '../index';
import { distancesFromBorder } from './country-border';

const laender = getMap('de/laender')!;

const TOWNS: ReadonlyArray<[name: string, code: string, lon: number, lat: number]> = [
  ['Munich', 'BY', 11.5755, 48.1372],
  ['Stuttgart', 'BW', 9.1829, 48.7758],
  ['Berlin', 'BE', 13.405, 52.52],
  ['Potsdam', 'BB', 13.0645, 52.3906],
  ['Bremen', 'HB', 8.8017, 53.0793],
  ['Bremerhaven', 'HB', 8.5865, 53.5505],
  ['Hamburg', 'HH', 9.9937, 53.5511],
  ['Wiesbaden', 'HE', 8.2398, 50.0782],
  ['Schwerin', 'MV', 11.4012, 53.6355],
  ['Hanover', 'NI', 9.732, 52.3759],
  ['Düsseldorf', 'NW', 6.7735, 51.2277],
  ['Mainz', 'RP', 8.2473, 49.9929],
  ['Saarbrücken', 'SL', 6.9969, 49.2402],
  ['Dresden', 'SN', 13.7373, 51.0504],
  ['Magdeburg', 'ST', 11.6276, 52.1205],
  ['Kiel', 'SH', 10.1228, 54.3233],
  ['Erfurt', 'TH', 11.0299, 50.9848],
];

const regionsAt = async (place: { x: number; y: number }): Promise<string[]> => {
  const outlines = await loadOutlines('de/laender');
  return laender.regions.filter(({ code }) => isOnRegion(outlines, code, place)).map(({ code }) => code);
};

describe('de/laender', () => {
  it('has the 16 states', () => {
    expect(laender.regions.map(({ code }) => code).sort()).toEqual(['BB', 'BE', 'BW', 'BY', 'HB', 'HE', 'HH', 'MV', 'NI', 'NW', 'RP', 'SH', 'SL', 'SN', 'ST', 'TH']);
  });

  it.each(TOWNS)('draws %s in its state and in no other', async (_name, code, lon, lat) => {
    expect(await regionsAt(projectLonLat(laender, lon, lat))).toEqual([code]);
  });

  it('draws no land around the country, which the map below does', async () => {
    expect((await loadOutlines('de/laender')).land).toBe('');
    expect((await loadOutlines('de/laender', 'fine')).land).toBe('');
  });

  it('lies on Germany with the same projection, so far in that it opens from the whole map', () => {
    const { box, isExact, region } = laender.place!;
    expect([isExact, region]).toEqual([true, 'DE']);
    const country = getMap('western-europe')!.regions.find(({ code }) => code === 'DE')!.box;
    expect(country.height / box.height).toBeGreaterThan(0.85);
    expect(country.height / box.height).toBeLessThan(0.95);
    expect(Math.abs(country.x + country.width / 2 - box.x - box.width / 2)).toBeLessThan(1);
  });

  it('keeps the name of Brandenburg off Berlin', async () => {
    const [brandenburg, berlin] = ['BB', 'BE'].map((code) => laender.regions.find((region) => region.code === code)!);
    expect(await regionsAt(brandenburg!.anchor)).toEqual(['BB']);
    const { font, lines } = regionNameFit(brandenburg!.name, brandenburg!);
    expect(lines).toBeUndefined();
    expect(brandenburg!.anchor.y + font / 2).toBeLessThan(berlin!.box.y);
  });

  // Two files of the source. Islands under 4 square units are on this map only, see SOURCES.md. One unit is 3 px when Germany fills the view.
  it.each(['coarse', 'fine'] as const)('has the outline of Germany (%s)', async (detail) => {
    const off = await distancesFromBorder('de/laender', detail, 4);
    expect(off.length).toBeGreaterThan(400);
    expect(Math.max(...off)).toBeLessThan(1);
    expect(off.filter((each) => each <= 0.17).length / off.length).toBeGreaterThanOrEqual(0.99);
  });
});
