/** Reads the generated path data back, so tests need no browser. */
export type Point = [number, number];

const read = new Map<string, Point[][]>();

/** Each path is read once: tests ask for thousands of places on the same one. */
export function ringsOf(path: string): Point[][] {
  const rings = read.get(path) ?? parse(path);
  read.set(path, rings);
  return rings;
}

function parse(path: string): Point[][] {
  return path
    .split('Z')
    .filter((ring) => ring !== '')
    .map((ring) => ring.replace(/^M/, '').split('L').map((point): Point => {
      const [x, y] = point.split(' ').map(Number);
      return [x!, y!];
    }));
}

/** Fill rule `evenodd`, as the path is drawn. */
export function isInside(path: string, { x, y }: { x: number; y: number }): boolean {
  const crossings = ringsOf(path).flatMap((ring) =>
    ring.filter(([ax, ay], index) => {
      const [bx, by] = ring[(index + 1) % ring.length]!;
      return ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay);
    }),
  );
  return crossings.length % 2 === 1;
}

export function boxOfPath(path: string): { x: number; y: number; width: number; height: number } {
  const points = ringsOf(path).flat();
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
