/** Changes to the source data, made before any map is built, so every map has them. */
import type { MultiPolygon, Position } from 'geojson';
import { merge } from 'topojson-client';
import { topology } from 'topojson-server';
import type { MultiPolygon as TopoMultiPolygon, Topology } from 'topojson-specification';
import type { DegreeBox } from './config';
import { isIn, polygonsOf, type CountryFeature } from './geometry';

/** Land that belongs to another country than the source says. Both countries by `ADM0_A3`. */
export interface LandCorrection {
  /** What the land is called, for error messages. */
  name: string;
  from: string;
  to: string;
  /** The polygons of `from` whose box centre lies in here move to `to`. */
  part: DegreeBox;
}

/** Every entry is a decision of the product owner and is listed in `SOURCES.md`. */
export const CORRECTIONS: readonly LandCorrection[] = [
  // Crimea is part of Ukraine (product owner, 2026-12-13). Natural Earth draws it as a polygon of Russia.
  { name: 'Crimea', from: 'RUS', to: 'UKR', part: [32, 44, 37, 46.5] },
];

/** One shape without borders inside it. Neighbours must share their border point by point, as they do in the source. */
function dissolved(polygons: readonly Position[][][]): Position[][][] {
  const land: MultiPolygon = { type: 'MultiPolygon', coordinates: [...polygons] };
  const shared = topology({ land }) as Topology<{ land: TopoMultiPolygon }>;
  return merge(shared, [shared.objects.land]).coordinates;
}

const withPolygons = (feature: CountryFeature, coordinates: Position[][][]): CountryFeature => ({ ...feature, geometry: { type: 'MultiPolygon', coordinates } });

function withCorrection(features: readonly CountryFeature[], { name, from, to, part }: LandCorrection): CountryFeature[] {
  const only = (adm0: string): CountryFeature => {
    const found = features.filter(({ properties }) => properties.ADM0_A3 === adm0);
    if (found.length !== 1) throw new Error(`correction "${name}": ${found.length} features with ADM0_A3 "${adm0}", expected one`);
    return found[0]!;
  };
  const [giver, taker] = [only(from), only(to)];
  const moved = polygonsOf(giver).filter(([outer]) => isIn(outer!, part));
  if (moved.length === 0) throw new Error(`correction "${name}": no polygon of ${from} lies in [${part.join(', ')}]; the source has changed`);
  const own = polygonsOf(taker);
  const joined = dissolved([...own, ...moved]);
  if (joined.length > own.length) throw new Error(`correction "${name}": it shares no border with ${to}, so a line would stay between them`);
  const kept = polygonsOf(giver).filter((polygon) => !moved.includes(polygon));
  return features.map((feature) => {
    if (feature === giver) return withPolygons(giver, kept);
    return feature === taker ? withPolygons(taker, joined) : feature;
  });
}

export function applyCorrections(features: readonly CountryFeature[], corrections: readonly LandCorrection[]): CountryFeature[] {
  return corrections.reduce<CountryFeature[]>(withCorrection, [...features]);
}
