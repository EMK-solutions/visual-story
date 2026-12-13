/** Planar side of the build: rings → shared borders → fewer points → SVG paths. */
import { createHash } from 'node:crypto';
import { feature } from 'topojson-client';
import { topology } from 'topojson-server';
import { presimplify, simplify } from 'topojson-simplify';
import type { GeometryObject, MultiPolygon as TopoMultiPolygon, Topology } from 'topojson-specification';
import type { MultiPolygon } from 'geojson';
import type { MapOutlines } from '../../src/types';
import type { Ring } from './geometry';

/** Square map units. A corner whose triangle is smaller than this is left out. 0.8 is what the size budget allows. */
const MIN_TRIANGLE_AREA = 0.8;
/** Square map units. Smaller islands and lakes are left out. */
const MIN_RING_AREA = 4;
const HASH_DIGITS = 16;

/** Rounding to this grid first lets edges that were cut at the window match again. */
const snap = (value: number): number => Math.round(value * 1e6) / 1e6;
const round1 = (value: number): number => Math.round(value * 10) / 10;

export function ringArea(ring: Ring): number {
  const sum = ring.reduce((total, [x, y], index) => {
    const [nextX, nextY] = ring[(index + 1) % ring.length]!;
    return total + x * nextY - nextX * y;
  }, 0);
  return Math.abs(sum) / 2;
}

/** The ring that stands for a region: never left out, and the label stands in it. */
export function largestRing(rings: readonly Ring[]): Ring {
  const first = rings[0];
  if (!first) throw new Error('no rings');
  return rings.reduce((best, ring) => (ringArea(ring) > ringArea(best) ? ring : best), first);
}

function toShape(rings: readonly Ring[]): MultiPolygon {
  // Each ring is a polygon of its own: the fill rule is evenodd, so holes need no marking.
  const closed = rings.map((ring) => [...ring, ring[0]!].map(([x, y]) => [snap(x), snap(y)]));
  return { type: 'MultiPolygon', coordinates: closed.map((ring) => [ring]) };
}

/** Closed and without neighbours that became equal. */
function rounded(points: readonly number[][]): Ring {
  const all = points.map(([x, y]): [number, number] => [round1(x!), round1(y!)]);
  return all.filter(([x, y], index) => {
    const [beforeX, beforeY] = all[(index + all.length - 1) % all.length]!;
    return x !== beforeX || y !== beforeY;
  });
}

/**
 * Simplifies all shapes together, so neighbours keep one common border.
 * A shape keeps its largest ring, however small.
 */
export function simplifyTogether(shapes: Readonly<Record<string, readonly Ring[]>>): Record<string, Ring[]> {
  const objects = Object.fromEntries(Object.entries(shapes).map(([key, rings]) => [key, toShape(rings)]));
  const shared = topology(objects) as Topology<Record<string, GeometryObject>>;
  const simple = simplify(presimplify(shared), MIN_TRIANGLE_AREA);
  return Object.fromEntries(
    Object.keys(shapes).map((key) => {
      const shape = feature(simple, simple.objects[key] as TopoMultiPolygon).geometry as MultiPolygon;
      const rings = shape.coordinates.map(([ring]) => rounded(ring!)).filter((ring) => ring.length >= 3);
      // Nothing left of the whole shape: draw its largest ring as it was.
      if (rings.length === 0) return [key, shapes[key]!.length === 0 ? [] : [rounded(largestRing(shapes[key]!))]];
      const largest = largestRing(rings);
      return [key, rings.filter((ring) => ring === largest || ringArea(ring) >= MIN_RING_AREA)];
    }),
  );
}

export function toPath(rings: readonly Ring[]): string {
  return rings.map((ring) => `M${ring.map(([x, y]) => `${x} ${y}`).join('L')}Z`).join('');
}

/** Taken from the content, so line endings of the file don't matter. */
export function outlinesHash({ regions, land }: Pick<MapOutlines, 'regions' | 'land'>): string {
  return createHash('sha256').update(JSON.stringify({ regions, land })).digest('hex').slice(0, HASH_DIGITS);
}
