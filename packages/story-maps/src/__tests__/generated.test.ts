/** The committed files against each other. Needs no source data, so it runs in CI. */
import { createHash } from 'node:crypto';
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { geoAzimuthalEqualArea, geoEqualEarth } from 'd3-geo';
import { describe, expect, it } from 'vitest';
import { MAP_IDS, getMap, projectLonLat } from '@visual-flow/story-core';
import { MAP_CONFIGS } from '../../scripts/build/config';
import { bordersOf, loadOutlines } from '../index';
import { boxOfPath, isInside, ringsOf } from './path-rings';

const CITIES: ReadonlyArray<[name: string, lon: number, lat: number]> = [
  ['Lisbon', -9.14, 38.72],
  ['Dublin', -6.26, 53.35],
  ['Paris', 2.35, 48.86],
  ['Copenhagen', 12.57, 55.68],
  ['Vienna', 16.37, 48.21],
  ['Palermo', 13.36, 38.12],
];

const bytesOf = (path: string): number => statSync(fileURLToPath(new URL(path, import.meta.url))).size;

it('has an index for every configured map', () => {
  expect(MAP_IDS).toEqual(MAP_CONFIGS.map(({ id }) => id));
});

/** Regions of which much of the height is no land: Oceania is mostly sea, and Bremen is two cities with Lower Saxony between them. */
/** How far the box of a region may differ between the levels, in map units. On a map of all Europe the coarse level leaves out islands as narrow as Sylt. */
const APART: Readonly<Record<string, number>> = { europe: 5 };
const SPREAD_OUT: readonly string[] = ['world/OC', 'de/laender/HB'];

describe.each(MAP_CONFIGS)('generated files of $id', ({ id, detail: wanted, maxBytes, place }) => {
  const index = getMap(id)!;
  const levels = wanted.fine === undefined ? (['coarse'] as const) : (['coarse', 'fine'] as const);

  it.each(levels)('have the same id, codes and order (%s)', async (detail) => {
    const outlines = await loadOutlines(id, detail);
    expect(outlines.detail).toBe(detail);
    expect(outlines.id).toBe(id);
    expect(Object.keys(outlines.regions)).toEqual(index.regions.map(({ code }) => code));
  });

  it.each(levels)('have the hash of their content (%s)', async (detail) => {
    const { regions, land, hash } = await loadOutlines(id, detail);
    const computed = createHash('sha256').update(JSON.stringify({ regions, land })).digest('hex').slice(0, 16);
    expect(hash).toBe(computed);
    expect(detail === 'fine' ? index.fineHash : index.hash).toBe(computed);
  });

  it('agree on every box, and every anchor is inside its region', async () => {
    const { regions } = await loadOutlines(id);
    for (const { code, box, anchor } of index.regions) {
      const drawn = boxOfPath(regions[code]!);
      for (const side of ['x', 'y', 'width', 'height'] as const) {
        expect(Math.abs(box[side] - drawn[side]), `${code} ${side}`).toBeLessThanOrEqual(0.1);
      }
      expect(isInside(regions[code]!, anchor), code).toBe(true);
    }
  });

  it.runIf(levels.length > 1)('draw a region with both levels in one place, the anchor inside', async () => {
    const { regions } = await loadOutlines(id, 'fine');
    for (const { code, box, anchor } of index.regions) {
      const drawn = boxOfPath(regions[code]!);
      for (const side of ['x', 'y', 'width', 'height'] as const) {
        expect(Math.abs(box[side] - drawn[side]), `${code} ${side}`).toBeLessThanOrEqual(APART[id] ?? 2);
      }
      expect(isInside(regions[code]!, anchor), code).toBe(true);
    }
  });

  it('say where the land of a region is, strip by strip', async () => {
    const { regions } = await loadOutlines(id);
    // A hole of up to 10 units across is a tiny exclave of a neighbour. A name may lie over it.
    const withoutTiny = (path: string): string => path.split('M').filter((ring) => ring !== '' && boxOfPath(ring).width > Math.min(10, boxOfPath(path).width / 2)).map((ring) => `M${ring}`).join('');
    for (const { code, box, land = [] } of index.regions) {
      const path = withoutTiny(regions[code]!);
      const height = box.height / land.length;
      expect(land.filter(([left, right]) => right > left).length, code).toBeGreaterThan(land.length * (SPREAD_OUT.includes(`${id}/${code}`) ? 0.3 : 0.6));
      land.forEach(([left, right], strip) => {
        if (left === right) return;
        for (const down of [0.1, 0.5, 0.9]) {
          for (const along of [0.02, 0.35, 0.65, 0.98]) {
            const place = { x: box.x + ((left + (right - left) * along) / 1000) * box.width, y: box.y + (strip + down) * height };
            expect(isInside(path, place), `${code} strip ${strip}`).toBe(true);
          }
        }
      });
    }
  });

  it('stay within the size budget', () => {
    for (const level of levels) expect(bytesOf(`../generated/${id}.${level}.json`), level).toBeLessThanOrEqual(maxBytes[level]!);
    expect(bytesOf(`../../../story-core/src/maps/generated/${id}.index.json`)).toBeLessThanOrEqual(maxBytes.index);
  });

  it('lie on the map and the region that the config says', () => {
    expect(index.place && { map: index.place.map, region: index.place.region }).toEqual(place);
  });
});

/** By continent. A place or two for each rule in `scripts/build/continents.ts`. */
const ON_CONTINENT: ReadonlyArray<[continent: string, places: ReadonlyArray<[name: string, lon: number, lat: number]>]> = [
  ['EU', [['Moscow', 37.62, 55.75], ['Kyiv', 30.52, 50.45], ['Simferopol', 34.1, 44.95], ['middle of Iceland', -18.5, 64.9], ['Nicosia', 33.36, 35.17], ['Kaliningrad', 21.2, 54.6], ['Perm', 56.25, 58.01], ['Novaya Zemlya', 56.5, 73.3], ['Madrid', -3.7, 40.42]]],
  ['AS', [['Yekaterinburg', 60.61, 56.84], ['Ankara', 32.85, 39.93], ['Edirne', 26.9, 41.5], ['Tbilisi', 44.79, 41.72], ['Yerevan', 44.51, 40.18], ['Atyrau', 53, 48], ['inland of Jakarta', 106.9, -6.6], ['Chukotka', 179.9, 67.5], ['Chukotka, east', -175, 66.8]]],
  ['AF', [['Cairo', 31.24, 30.04], ['Gran Canaria', -15.6, 27.95], ['Maseru', 27.9, -29.5], ['Réunion', 55.53, -21.12]]],
  ['SA', [['inland of Cayenne', -53, 4], ['Brasília', -47.9, -15.8]]],
  ['NA', [['inland of Nuuk', -48, 65], ['Anchorage', -149.5, 61.6], ['Panama', -80.5, 8.4]]],
  ['OC', [['Hilo', -155.4, 19.6], ['inland of Port Moresby', 147.6, -9], ['Alice Springs', 133.88, -23.7]]],
];

describe('world', () => {
  const world = getMap('world')!;

  it.each(ON_CONTINENT)('draws the places of %s there and on no other continent', async (continent, places) => {
    const { regions } = await loadOutlines('world');
    for (const [name, lon, lat] of places) {
      const place = projectLonLat(world, lon, lat);
      expect(Object.keys(regions).filter((code) => isInside(regions[code]!, place)), name).toEqual([continent]);
    }
  });

  it('draws no line inside a continent: no outline lies within another of the same continent', async () => {
    const { regions, land } = await loadOutlines('world');
    expect(land).toBe('');
    for (const [code, path] of Object.entries(regions)) {
      const rings = ringsOf(path).map((ring) => `M${ring.map((point) => point.join(' ')).join('L')}Z`);
      for (const ring of rings) {
        const [x, y] = ringsOf(ring)[0]![0]!;
        expect(rings.filter((other) => other !== ring && isInside(other, { x, y })), `${code} at ${x} ${y}`).toEqual([]);
      }
    }
  });

  it('ends above Antarctica and inside its margin', () => {
    const south = projectLonLat(world, 0, -60).y;
    for (const { code, box } of world.regions) {
      expect(box.y + box.height, code).toBeLessThan(south);
      expect(Math.min(box.x, 1920 - box.x - box.width), code).toBeGreaterThanOrEqual(23.9);
    }
  });

  it('gives Europe and Asia the same corners along the Urals', async () => {
    const { regions } = await loadOutlines('world');
    const asia = new Set(ringsOf(regions.AS!).flat().map(String));
    expect(ringsOf(regions.EU!).flat().filter((corner) => asia.has(String(corner))).length).toBeGreaterThan(8);
  });

  it('projects like d3-geo with the stored settings, also beyond 180°', () => {
    const { centre, scale, translate } = world.projection;
    const d3 = geoEqualEarth().rotate([-centre[0], 0]).scale(scale).translate(translate);
    for (const lon of [-180, -168, -75.5, 11, 120, 179.9]) {
      for (const lat of [-55, -12.5, 0, 48, 83]) {
        const { x, y } = projectLonLat(world, lon, lat);
        const [wantedX, wantedY] = d3([lon, lat])!;
        expect(Math.hypot(x - wantedX, y - wantedY), `${lon} ${lat}`).toBeLessThan(0.01);
      }
    }
  });
});

describe('western-europe', () => {
  const europe = getMap('western-europe')!;

  it('has the outlines it had before other maps came', () => {
    expect([europe.hash, europe.fineHash]).toEqual(['7f85398abdbaa47f', 'c7be9c56620d05c1']);
  });

  it.each(CITIES)('projects %s like d3-geo with the stored settings', (_name, lon, lat) => {
    const { centre, scale, translate } = europe.projection;
    const [x, y] = geoAzimuthalEqualArea().rotate([-centre[0], -centre[1]]).scale(scale).translate(translate)([lon, lat])!;
    const projected = projectLonLat(europe, lon, lat);
    expect(Math.abs(projected.x - x)).toBeLessThan(0.05);
    expect(Math.abs(projected.y - y)).toBeLessThan(0.05);
  });

  it('draws cities in their country', async () => {
    const { regions } = await loadOutlines('western-europe');
    expect(isInside(regions.FR!, projectLonLat(europe, 2.35, 48.86))).toBe(true);
    expect(isInside(regions.AT!, projectLonLat(europe, 16.37, 48.21))).toBe(true);
    expect(isInside(regions.AT!, projectLonLat(europe, 2.35, 48.86))).toBe(false);
  });

  it.each([['CH', 'AT', 3], ['FR', 'BE', 20], ['DE', 'land', 20], ['AT', 'land', 20]])('gives %s and %s the same corners on their fine border', async (one, other, least) => {
    const { regions, land } = await loadOutlines('western-europe', 'fine');
    const cornersOf = (key: string): string[] => ringsOf(key === 'land' ? land : regions[key]!).flat().map(String);
    const others = new Set(cornersOf(other));
    expect(cornersOf(one).filter((corner) => others.has(corner)).length).toBeGreaterThanOrEqual(least);
  });

  it('leaves no gap around Switzerland: every fine line of it is a border with a neighbour', async () => {
    const fine = await loadOutlines('western-europe', 'fine');
    const lines = bordersOf(fine, 'CH').match(/L/g)!.length;
    expect(lines).toBe(ringsOf(fine.regions.CH!).flat().length);
    expect(lines).toBeGreaterThan(2 * ringsOf((await loadOutlines('western-europe')).regions.CH!).flat().length);
  });

  it('draws Crimea as part of Ukraine, with no border at the isthmus', async () => {
    const rings = ringsOf((await loadOutlines('western-europe')).land);
    const pathAround = (lon: number, lat: number): string => {
      const around = rings.map((ring) => `M${ring.map((point) => point.join(' ')).join('L')}Z`).filter((path) => isInside(path, projectLonLat(europe, lon, lat)));
      expect(around, `${lon} ${lat}`).toHaveLength(1);
      return around[0]!;
    };
    const ukraine = pathAround(31, 49);
    expect(pathAround(34.1, 45.3)).toBe(ukraine);
    expect(pathAround(38, 52)).not.toBe(ukraine);
    // From the middle of Crimea over the isthmus to the mainland, every step is inside the one ring and crosses nothing.
    for (let lat = 45.3; lat < 46.7; lat += 0.02) {
      const { x, y } = projectLonLat(europe, 33.75, lat);
      expect(isInside(ukraine, { x, y }), `${lat}`).toBe(true);
    }
  });

  it('gives France a box with Brittany, the Riviera and Corsica, but no overseas part', () => {
    const { box } = europe.regions.find(({ code }) => code === 'FR')!;
    expect(box.width).toBeLessThan(450);
    for (const [lon, lat] of [[-4.49, 48.39], [7.27, 43.7], [9.45, 42.7]] as const) {
      const { x, y } = projectLonLat(europe, lon, lat);
      expect(x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height, `${lon} ${lat}`).toBe(true);
    }
  });
});
