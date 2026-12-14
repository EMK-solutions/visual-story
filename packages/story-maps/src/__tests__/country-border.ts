/** How well a map of the parts of a country (cantons, states) fits the country on `western-europe`. */
import { getMap, type OutlineDetail } from '@visual-flow/story-core';
import { loadOutlines } from '../index';
import { ringsOf, type Point } from './path-rings';

type Line = readonly [Point, Point];
const linesOf = (rings: readonly Point[][]): Line[] => rings.flatMap((ring) => ring.map((from, index): Line => [from, ring[(index + 1) % ring.length]!]));

function distance([x, y]: Point, [[ax, ay], [bx, by]]: Line): number {
  const [dx, dy] = [bx - ax, by - ay];
  const along = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - along * dx, y - ay - along * dy);
}

/** Corners on lines that belong to one part only: the border of the country. */
function outerCorners(regions: Readonly<Record<string, string>>): Point[] {
  const lines = Object.values(regions).flatMap((path) => linesOf(ringsOf(path)));
  const keyOf = (line: Line): string => line.map(String).sort().join(' ');
  const uses = new Map<string, number>();
  for (const line of lines) uses.set(keyOf(line), (uses.get(keyOf(line)) ?? 0) + 1);
  return lines.filter((line) => uses.get(keyOf(line)) === 1).map(([from]) => from);
}

/**
 * How far each corner on the border of the country lies from that of `western-europe` (fine), in its units.
 * `leastArea`: smaller islands are left out, in the same square units, where `western-europe` has none.
 */
export async function distancesFromBorder(mapId: string, detail: OutlineDetail, leastArea = 0): Promise<number[]> {
  const map = getMap(mapId)!;
  const { box, region } = map.place!;
  const scale = box.width / map.width;
  const border = linesOf(ringsOf((await loadOutlines('western-europe', 'fine')).regions[region]!));
  const regions = Object.entries((await loadOutlines(mapId, detail)).regions).map(([code, path]) => [code, withoutSmall(path, leastArea / scale ** 2)]);
  return outerCorners(Object.fromEntries(regions)).map(([x, y]) => Math.min(...border.map((line) => distance([box.x + x * scale, box.y + y * scale], line))));
}

const areaOf = (ring: readonly Point[]): number => Math.abs(linesOf([[...ring]]).reduce((sum, [[ax, ay], [bx, by]]) => sum + ax * by - bx * ay, 0)) / 2;
const withoutSmall = (path: string, least: number): string => ringsOf(path).filter((ring) => areaOf(ring) >= least).map((ring) => `M${ring.map((point) => point.join(' ')).join('L')}Z`).join('');
