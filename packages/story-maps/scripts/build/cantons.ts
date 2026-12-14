/** The cantons of Switzerland, from the file with the regions of all countries. */
import type { MultiPolygon, Polygon } from 'geojson';
import { isRecord, type SourceShape } from './geometry';

const SWITZERLAND = 'CHE';

const isLand = (geometry: unknown): geometry is Polygon | MultiPolygon => isRecord(geometry) && (geometry.type === 'Polygon' || geometry.type === 'MultiPolygon') && Array.isArray(geometry.coordinates);

/** One shape per canton, with its code of ISO 3166-2 (`CH-ZH`) as the key. Other countries are passed over. */
export function cantonShapes(value: unknown): SourceShape[] {
  if (!isRecord(value) || !Array.isArray(value.features)) throw new Error('not a GeoJSON feature collection');
  return value.features.flatMap((feature: unknown, index) => {
    if (!isRecord(feature) || !isRecord(feature.properties)) throw new Error(`feature ${index} has no properties`);
    const { adm0_a3: country, iso_3166_2: code } = feature.properties;
    if (country !== SWITZERLAND) return [];
    if (typeof code !== 'string' || !isLand(feature.geometry)) throw new Error(`feature ${index} is not a canton with iso_3166_2 and polygons`);
    return [{ key: code, geometry: feature.geometry }];
  });
}
