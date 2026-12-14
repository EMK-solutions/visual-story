import { pathPoints } from './path-points';

/** One ring of an outline, or one line of borders, ready to be projected. */
export interface OutlineRing {
  /** x and y of each corner in turn, in map units. The first corner of a closed ring is not repeated. */
  points: Float64Array;
  box: { x: number; y: number; width: number; height: number };
}

const read = new Map<string, readonly OutlineRing[]>();

/** The rings of a path as numbers. Kept per path, so a stage may ask in every frame. */
export function ringsOf(path: string): readonly OutlineRing[] {
  const known = read.get(path) ?? pathPoints(path).map(ringFrom);
  read.set(path, known);
  return known;
}

function ringFrom(corners: ReadonlyArray<readonly [number, number]>): OutlineRing {
  const points = new Float64Array(corners.length * 2);
  const [from, to] = [[Infinity, Infinity], [-Infinity, -Infinity]] as [[number, number], [number, number]];
  corners.forEach((corner, index) => {
    for (const side of [0, 1] as const) {
      points[index * 2 + side] = corner[side];
      from[side] = Math.min(from[side], corner[side]);
      to[side] = Math.max(to[side], corner[side]);
    }
  });
  return { points, box: { x: from[0], y: from[1], width: to[0] - from[0], height: to[1] - from[1] } };
}
