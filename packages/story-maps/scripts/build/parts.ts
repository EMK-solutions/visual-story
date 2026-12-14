/** The parts of one country (cantons, states), from the file with the regions of all countries. */
import type { MultiPolygon, Polygon } from 'geojson';
import { isRecord, type SourceShape } from './geometry';

const isLand = (geometry: unknown): geometry is Polygon | MultiPolygon => isRecord(geometry) && (geometry.type === 'Polygon' || geometry.type === 'MultiPolygon') && Array.isArray(geometry.coordinates);

/** One shape per part, with its code of ISO 3166-2 (`CH-ZH`) as the key. Other countries are passed over. `country`: as the file names it (`adm0_a3`), for example `CHE`. */
export function partShapes(value: unknown, country: string): SourceShape[] {
  if (!isRecord(value) || !Array.isArray(value.features)) throw new Error('not a GeoJSON feature collection');
  return value.features.flatMap((feature: unknown, index) => {
    if (!isRecord(feature) || !isRecord(feature.properties)) throw new Error(`feature ${index} has no properties`);
    const { adm0_a3: owner, iso_3166_2: code } = feature.properties;
    if (owner !== country) return [];
    if (typeof code !== 'string' || !isLand(feature.geometry)) throw new Error(`feature ${index} is not a part of ${country} with iso_3166_2 and polygons`);
    return [{ key: code, geometry: feature.geometry }];
  });
}
