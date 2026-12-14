import type { Ring } from './geometry';
import { crossings } from './label-anchor';
import { largestRing, ringArea } from './outlines';

/** How many strips a country is cut into, from top to bottom. At half the view a strip is at most 17 px high, a third of a line of letters. */
const STRIPS = 32;
/** Heights looked at in a strip, besides those of the corners in it. */
const SAMPLES = 8;
/** Left and right are given in this many parts of the width of the box, rounded to the inside. */
const PARTS = 1000;

/** Square map units. A hole this large is another region that a name must keep off, such as both Appenzells in St. Gallen; a smaller one may lie under a name, such as San Marino. */
const HOLE_FROM = 50;

interface Piece {
  left: number;
  right: number;
}

const widthOf = ({ left, right }: Piece): number => right - left;

/** The largest piece of land of a region, and the large holes in it. */
export function landWithHoles(rings: readonly Ring[]): Ring[] {
  const land = largestRing(rings);
  const isInLand = ([[x, y] = [0, 0]]: Ring): boolean => crossings(land, y).filter((each) => each > x).length % 2 === 1;
  return [land, ...rings.filter((ring) => ring !== land && ringArea(ring) >= HOLE_FROM && isInLand(ring))];
}

function piecesAt(rings: readonly Ring[], height: number): Piece[] {
  const line = rings.flatMap((ring) => crossings(ring, height)).sort((a, b) => a - b);
  return line.flatMap((left, index) => (index % 2 === 0 ? [{ left, right: line[index + 1]! }] : []));
}

/** What is land at every one of these heights. */
function landThrough(rings: readonly Ring[], heights: readonly number[]): Piece[] {
  const [first = [], ...rest] = heights.map((height) => piecesAt(rings, height));
  return rest.reduce<Piece[]>(
    (pieces, others) =>
      pieces.flatMap((piece) => others.map((other) => ({ left: Math.max(piece.left, other.left), right: Math.min(piece.right, other.right) })).filter((shared) => widthOf(shared) > 0)),
    first,
  );
}

/**
 * The land of a country in strips from top to bottom: of each the left and right end of the
 * widest piece that is land over its whole height, in thousandths of the width of the box.
 * `[0, 0]` for a strip without one. With it a name finds another place on its country
 * without the outlines.
 */
export function landStrips(rings: readonly Ring[], box: { x: number; y: number; width: number; height: number }): Array<[number, number]> {
  const height = box.height / STRIPS;
  return Array.from({ length: STRIPS }, (_, index): [number, number] => {
    const top = box.y + index * height;
    const inside = rings.flat().flatMap(([, y]) => (y > top && y < top + height ? [y - 1e-6, y + 1e-6] : []));
    const heights = [...Array.from({ length: SAMPLES }, (_each, step) => top + ((step + 0.5) / SAMPLES) * height), ...inside];
    const widest = landThrough(rings, heights).reduce<Piece | undefined>((best, piece) => (best && widthOf(best) >= widthOf(piece) ? best : piece), undefined);
    if (!widest) return [0, 0];
    const share = (x: number): number => ((x - box.x) / box.width) * PARTS;
    const [left, right] = [Math.max(0, Math.ceil(share(widest.left))), Math.min(PARTS, Math.floor(share(widest.right)))];
    return right > left ? [left, right] : [0, 0];
  });
}
