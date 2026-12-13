import { pathPoints, type Point } from './path-points';
import type { MapOutlines } from './types';

/** A line from one corner to the next, and the first shape it belongs to. */
interface Edge {
  from: Point;
  to: Point;
  key: string;
  /** The shape whose path holds it: a region code or `LAND`. */
  owner: string;
}

const LAND = '';
/** Corners have at most two decimals, in the fine outlines. */
const GRID = 100;

const keyOf = ([x, y]: Point): string => `${Math.round(x * GRID)},${Math.round(y * GRID)}`;

/** The key is the same in both directions: neighbours run along their border in opposite ones. */
function edgesOf(owner: string, path: string): Edge[][] {
  return pathPoints(path).map((points) =>
    points.map((from, index): Edge => {
      const to = points[(index + 1) % points.length] ?? from;
      const [one, other] = [keyOf(from), keyOf(to)];
      return { from, to, key: one < other ? `${one} ${other}` : `${other} ${one}`, owner };
    }),
  );
}

/** All edges of a map, ring by ring, and how many shapes use each. */
interface Net {
  rings: Edge[][];
  uses: ReadonlyMap<string, number>;
  /** Paths found so far, by what was asked. */
  paths: Map<string, string>;
}

/** Kept with the outlines, so a stage may ask in every frame. */
const nets = new WeakMap<MapOutlines, Net>();

function netOf(outlines: MapOutlines): Net {
  const known = nets.get(outlines);
  if (known) return known;
  const rings = [...Object.entries(outlines.regions), [LAND, outlines.land] as const].flatMap(([owner, path]) => edgesOf(owner, path));
  const uses = new Map<string, number>();
  for (const { key } of rings.flat()) uses.set(key, (uses.get(key) ?? 0) + 1);
  const net: Net = { rings, uses, paths: new Map() };
  nets.set(outlines, net);
  return net;
}

function kept({ paths }: Net, name: string, find: () => string): string {
  const path = paths.get(name) ?? find();
  paths.set(name, path);
  return path;
}

/**
 * The borders between two countries, each one once, as one path without a fill. Coasts are
 * not in it: a line in the colour of the sea does not show there, and drawing thousands of
 * corners of them in every frame of a zoom is what makes it slow.
 * `leaveOut`: regions drawn as elements of their own, which draw their borders themselves.
 */
export function sharedBorders(outlines: MapOutlines, leaveOut: ReadonlySet<string>): string {
  const net = netOf(outlines);
  return kept(net, `without ${[...leaveOut].sort().join(' ')}`, () => {
    const left = new Set(net.rings.flat().flatMap(({ key, owner }) => (leaveOut.has(owner) ? [key] : [])));
    return borderPath(net, net.rings, left);
  });
}

/** The borders of one region with its neighbours, without its coast, as one path without a fill. */
export function bordersOf(outlines: MapOutlines, code: string): string {
  const net = netOf(outlines);
  return kept(net, `of ${code}`, () => borderPath(net, net.rings.filter((ring) => ring[0]?.owner === code), new Set()));
}

/** The edges of some rings that two shapes share, each once, joined where one follows the other. */
function borderPath({ uses }: Net, rings: readonly Edge[][], left: ReadonlySet<string>): string {
  const done = new Set<string>();
  const pieces: string[] = [];
  for (const ring of rings) {
    let isOpen = false;
    for (const { from, to, key } of ring) {
      const isBorder = (uses.get(key) ?? 0) > 1 && !left.has(key) && !done.has(key);
      if (isBorder) {
        pieces.push(isOpen ? `L${to.join(' ')}` : `M${from.join(' ')}L${to.join(' ')}`);
        done.add(key);
      }
      isOpen = isBorder;
    }
  }
  return pieces.join('');
}
