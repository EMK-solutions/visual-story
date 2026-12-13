/** The committed files against each other. Needs no source data, so it runs in CI. */
import { createHash } from 'node:crypto';
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { geoAzimuthalEqualArea } from 'd3-geo';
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
        expect(Math.abs(box[side] - drawn[side]), `${code} ${side}`).toBeLessThanOrEqual(2);
      }
      expect(isInside(regions[code]!, anchor), code).toBe(true);
    }
  });

  it('say where the land of a region is, strip by strip', async () => {
    const { regions } = await loadOutlines(id);
    // A hole of up to 10 units across is a tiny exclave of a neighbour. A name may lie over it.
    const withoutTiny = (path: string): string => path.split('M').filter((ring) => ring !== '' && boxOfPath(ring).width > 10).map((ring) => `M${ring}`).join('');
    for (const { code, box, land = [] } of index.regions) {
      const path = withoutTiny(regions[code]!);
      const height = box.height / land.length;
      expect(land.filter(([left, right]) => right > left).length, code).toBeGreaterThan(land.length * 0.6);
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
