export type Point = readonly [x: number, y: number];

/** The rings of an outline's path, which has only the commands M, L and Z. */
export function pathPoints(path: string): Point[][] {
  return path
    .split('M')
    .slice(1)
    .map((ring) => ring.replace('Z', '').split('L').map((pair): Point => {
      const [x, y] = pair.split(' ').map(Number);
      return [x ?? 0, y ?? 0];
    }));
}
