import { pathPoints, type Point } from './path-points';
import type { MapOutlines } from './types';

const rings = new WeakMap<MapOutlines, Map<string, Point[][]>>();

/** The rings of a region's path, read once. */
function ringsOf(outlines: MapOutlines, code: string): Point[][] {
  const known = rings.get(outlines) ?? new Map<string, Point[][]>();
  rings.set(outlines, known);
  const read = known.get(code) ?? pathPoints(outlines.regions[code] ?? '');
  known.set(code, read);
  return read;
}

/** Whether a place on the map, in its units, lies on the land of a region. Fill rule `evenodd`, as it is drawn. */
export function isOnRegion(outlines: MapOutlines, code: string, { x, y }: { x: number; y: number }): boolean {
  let isInside = false;
  for (const ring of ringsOf(outlines, code)) {
    ring.forEach((corner, index) => {
      const [ax, ay] = corner;
      const [bx, by] = ring[(index + 1) % ring.length] ?? corner;
      if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) isInside = !isInside;
    });
  }
  return isInside;
}
