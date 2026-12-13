import type { Ring } from './geometry';

/** Height of a ring's centre of area. It lies between the top and the bottom of the ring, also when the centre itself is outside. */
function centreHeight(ring: Ring): number {
  const sums = ring.reduce(
    (sum, [x, y], index) => {
      const [nextX, nextY] = ring[(index + 1) % ring.length]!;
      const cross = x * nextY - nextX * y;
      return { area: sum.area + cross, moment: sum.moment + (y + nextY) * cross };
    },
    { area: 0, moment: 0 },
  );
  return sums.moment / (3 * sums.area);
}

/** Where a horizontal line at `height` crosses a ring, from left to right. */
function crossings(ring: Ring, height: number): number[] {
  return ring
    .flatMap(([x, y], index) => {
      const [nextX, nextY] = ring[(index + 1) % ring.length]!;
      return y > height !== nextY > height ? [x + ((nextX - x) * (height - y)) / (nextY - y)] : [];
    })
    .sort((a, b) => a - b);
}

/**
 * The middle of a country's name: at the height of the country's centre of area, halfway
 * between its left and right borders there. Where bays or a hollow cut that line, it is the
 * middle of the longest piece, so the place is always inside.
 */
export function labelAnchor(ring: Ring): [number, number] {
  const y = centreHeight(ring);
  const line = crossings(ring, y);
  const pieces = line.flatMap((left, index) => (index % 2 === 0 ? [{ left, right: line[index + 1]! }] : []));
  const longest = pieces.reduce((best, piece) => (piece.right - piece.left > best.right - best.left ? piece : best));
  return [(longest.left + longest.right) / 2, y];
}

/** Map units above and below the anchor that a line of letters takes, and the lines measured in it. */
const LETTERS = { half: 10, step: 2 };

/**
 * Width of the land around an anchor, for words centred on it: twice the shorter side,
 * averaged over the height of the letters, so one inlet does not decide.
 */
export function labelRoom(ring: Ring, { x, y }: { x: number; y: number }): number {
  const heights = Array.from({ length: (2 * LETTERS.half) / LETTERS.step + 1 }, (_, index) => y - LETTERS.half + index * LETTERS.step);
  const sides = heights.map((height) => {
    const line = crossings(ring, height);
    const index = line.findIndex((each) => each > x);
    // An odd place in the line: the anchor's column is on land at this height.
    return index % 2 === 1 ? { left: x - line[index - 1]!, right: line[index]! - x } : { left: 0, right: 0 };
  });
  const mean = (side: 'left' | 'right'): number => sides.reduce((sum, each) => sum + each[side], 0) / sides.length;
  return 2 * Math.min(mean('left'), mean('right'));
}
