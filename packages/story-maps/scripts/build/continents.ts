/** The six continents, from the file with the countries. Which land belongs where is decided here, and listed in `SOURCES.md`. */
import type { Position } from 'geojson';
import type { DegreeBox, LonLat } from './config';
import { isIn, isRecord, polygonsOf, type CountryFeature, type SourceShape } from './geometry';

export type Continent = 'AF' | 'AS' | 'EU' | 'NA' | 'OC' | 'SA';

/** The names of the source's field `CONTINENT`. Null: not drawn, or drawn by `EXCEPTIONS` only. */
const BY_FIELD: Readonly<Record<string, Continent | null>> = {
  Africa: 'AF',
  Asia: 'AS',
  Europe: 'EU',
  'North America': 'NA',
  Oceania: 'OC',
  'South America': 'SA',
  Antarctica: null,
  // Islands that the source gives to no continent.
  'Seven seas (open ocean)': null,
};

interface Exception {
  /** By `ADM0_A3`. */
  countries: readonly string[];
  /** Only the polygons whose box centre lies in one of these. Omitted: all. */
  parts?: readonly DegreeBox[];
  /** Null: not drawn. */
  continent: Continent | null;
}

/** Land that is on another continent than the source says. */
const EXCEPTIONS: readonly Exception[] = [
  // Cyprus, Northern Cyprus, the zone between them and the two British bases: Europe (product owner, 2026-12-13).
  { countries: ['CYP', 'CYN', 'CNM', 'WSB', 'ESB'], continent: 'EU' },
  // Parts of France: French Guiana; Guadeloupe and Martinique; Réunion and Mayotte.
  { countries: ['FRA'], parts: [[-55, 2, -51, 6]], continent: 'SA' },
  { countries: ['FRA'], parts: [[-62, 14, -60.5, 17]], continent: 'NA' },
  { countries: ['FRA'], parts: [[45, -22, 56, -12]], continent: 'AF' },
  // Parts of Spain: the Canary Islands; Ceuta and Melilla.
  { countries: ['ESP'], parts: [[-19, 27, -13, 30], [-6, 35, -2.5, 35.94]], continent: 'AF' },
  // Hawaii.
  { countries: ['USA'], parts: [[-161, 18, -154, 23]], continent: 'OC' },
  // St. Lawrence Island and the far Aleutians lie beyond 169° W, where the map ends: they would stand at its other edge.
  { countries: ['USA'], parts: [[-180, 50, -169, 66], [170, 50, 180, 55]], continent: null },
  // Mauritius, the Seychelles and Saint Helena; the Maldives and the British Indian Ocean Territory.
  { countries: ['MUS', 'SYC', 'SHN'], continent: 'AF' },
  { countries: ['MDV', 'IOT'], continent: 'AS' },
];

/** The continent of one polygon of a country, or null when it isn't drawn. `country.continent`: the source's field. */
export function continentOf(polygon: Position[][], { code, continent }: { code: string; continent: string }): Continent | null {
  const exception = EXCEPTIONS.find(({ countries, parts }) => countries.includes(code) && (parts === undefined || parts.some((part) => isIn(polygon[0]!, part))));
  if (exception) return exception.continent;
  const found = BY_FIELD[continent];
  if (found === undefined) throw new Error(`${code}: unknown continent "${continent}"`);
  return found;
}

/**
 * Where Europe ends in Russia: along the Urals and the river Ural (product owner, 2026-12-13).
 * From the Kara Sea to a place in Kazakhstan, so it crosses the mainland of Russia from edge to edge.
 */
export const URAL_LINE: readonly LonLat[] = [
  [68.3, 68.9], [66.5, 67.9], [65.4, 66.9], [62.8, 65.8], [60, 64.6], [59.4, 62.5], [59.2, 60.5],
  [59.4, 58.6], [59.9, 57], [59.4, 55.5], [59.2, 54], [58.6, 52.6], [58.8, 51.3], [58.8, 50],
];
/** Islands of Russia with the middle of their box in here are European: from Kaliningrad to Novaya Zemlya and Franz Josef Land. */
const RUSSIA_IN_EUROPE: DegreeBox = [19, 40, 65, 90];
const RUSSIA = 'RUS';

interface Crossing {
  /** The place in the ring: its edge, and how far along it. */
  ring: number;
  /** The same on the line. */
  line: number;
  at: Position;
}

/** Where a line crosses a ring, in the order of the ring. */
function crossingsOf(ring: readonly Position[], line: readonly LonLat[]): Crossing[] {
  return ring.slice(0, -1).flatMap((from, edge) => {
    const [fromX, fromY] = from as LonLat;
    const [toX, toY] = ring[edge + 1] as LonLat;
    return line.slice(0, -1).flatMap(([startX, startY], piece): Crossing[] => {
      const [endX, endY] = line[piece + 1]!;
      const across = (toX - fromX) * (endY - startY) - (toY - fromY) * (endX - startX);
      if (across === 0) return [];
      const alongRing = ((startX - fromX) * (endY - startY) - (startY - fromY) * (endX - startX)) / across;
      const alongLine = ((startX - fromX) * (toY - fromY) - (startY - fromY) * (toX - fromX)) / across;
      if (alongRing < 0 || alongRing >= 1 || alongLine < 0 || alongLine >= 1) return [];
      return [{ ring: edge + alongRing, line: piece + alongLine, at: [fromX + alongRing * (toX - fromX), fromY + alongRing * (toY - fromY)] }];
    });
  });
}

/** Cuts a polygon without holes in two along a line. Both parts have the same corners on the cut. An error when the line does not cross it exactly twice. */
export function splitByLine(polygon: Position[][], line: readonly LonLat[]): [Position[][], Position[][]] {
  const [ring, ...holes] = polygon;
  if (!ring || holes.length > 0) throw new Error('only a polygon without holes can be split');
  const crossings = crossingsOf(ring, line);
  if (crossings.length !== 2) throw new Error(`the line crosses the polygon ${crossings.length} times, expected 2`);
  const [first, second] = crossings as [Crossing, Crossing];
  const [start, end] = [first, second].map(({ line: at }) => at).sort((a, b) => a - b) as [number, number];
  const inside = line.filter((_, index) => index > start && index < end);
  // The way over the cut from the second crossing back to the first.
  const back = second.line < first.line ? inside : [...inside].reverse();
  const between = ring.slice(Math.floor(first.ring) + 1, Math.floor(second.ring) + 1);
  const around = [...ring.slice(Math.floor(second.ring) + 1, -1), ...ring.slice(0, Math.floor(first.ring) + 1)];
  return [
    [[first.at, ...between, second.at, ...back, first.at]],
    [[second.at, ...around, first.at, ...[...back].reverse(), second.at]],
  ];
}

const westEnd = (polygon: Position[][]): number => polygon[0]!.reduce((least, [lon]) => Math.min(least, lon!), Infinity);

/** Russia's polygons, each with its continent. The mainland, the one with the most corners, is split. */
function russia(polygons: readonly Position[][][]): Array<{ polygon: Position[][]; continent: Continent }> {
  const mainland = polygons.reduce((best, polygon) => (polygon[0]!.length > best[0]!.length ? polygon : best));
  const [west, east] = splitByLine(mainland, URAL_LINE).sort((a, b) => westEnd(a) - westEnd(b)) as [Position[][], Position[][]];
  const islands = polygons.filter((polygon) => polygon !== mainland);
  return [
    { polygon: west, continent: 'EU' },
    { polygon: east, continent: 'AS' },
    ...islands.map((polygon) => ({ polygon, continent: isIn(polygon[0]!, RUSSIA_IN_EUROPE) ? ('EU' as const) : ('AS' as const) })),
  ];
}

/** One shape per continent, with its code as the key. The countries are still in it as polygons of their own: `isDissolved` takes the lines between them away. */
export function continentShapes(countries: readonly CountryFeature[]): SourceShape[] {
  const placed = countries.flatMap((country) => {
    const properties: unknown = country.properties;
    const { ADM0_A3: code } = country.properties;
    const continent = isRecord(properties) ? properties.CONTINENT : undefined;
    if (typeof continent !== 'string') throw new Error(`${code} has no CONTINENT`);
    if (code === RUSSIA) return russia(polygonsOf(country));
    return polygonsOf(country).flatMap((polygon) => {
      const found = continentOf(polygon, { code, continent });
      return found === null ? [] : [{ polygon, continent: found }];
    });
  });
  const codes = [...new Set(placed.map(({ continent }) => continent))].sort();
  return codes.map((key) => ({ key, geometry: { type: 'MultiPolygon', coordinates: placed.filter(({ continent }) => continent === key).map(({ polygon }) => polygon) } }));
}
