import { z } from 'zod';
import type { ContentOf } from '../kinds';
import { projectLonLat } from './projection';
import type { MapIndex, MapRegion } from './types';

/** ISO 3166-1 alpha-2, as the regions of a map of countries have. */
export const countryCode = z.string().regex(/^[A-Z]{2}$/, 'must be a country code of two capital letters, such as "CH"');

type Place = Pick<ContentOf<'marker'>, 'lon' | 'lat' | 'country'>;

function holds({ box }: MapRegion, map: MapIndex, { lon, lat }: Place): boolean {
  const { x, y } = projectLonLat(map, lon, lat);
  return x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;
}

/**
 * The code of the country a marker belongs to. Its own `country` wins. Else the smallest
 * region whose box holds it: boxes of neighbours overlap, and that of France, which reaches
 * to Corsica, holds Brussels and Zurich. An exact answer needs the outlines, which are not
 * here and take a request to load. Undefined for a place in none of the regions.
 */
export function markerCountry(map: MapIndex, place: Place): string | undefined {
  if (place.country !== undefined) return place.country;
  const around = map.regions.filter((region) => holds(region, map, place));
  const area = ({ box }: MapRegion): number => box.width * box.height;
  return around.reduce<MapRegion | undefined>((best, region) => (best && area(best) <= area(region) ? best : region), undefined)?.code;
}

/** What is wrong with the `country` of a marker: a region of the map that the place cannot be in, or a name readers use that is not the code. */
export function countryMistake(map: MapIndex, place: Place): string | undefined {
  const { country } = place;
  if (country === undefined) return undefined;
  const meant = map.regions.find(({ code, shownCode }) => shownCode === country && code !== country);
  if (meant) return `has the country "${country}"; the code of ${meant.name} is "${meant.code}"`;
  const region = map.regions.find(({ code }) => code === country);
  return region && !holds(region, map, place) ? `is not in ${region.name} ("${country}"): ${place.lon} degrees east, ${place.lat} degrees north` : undefined;
}
