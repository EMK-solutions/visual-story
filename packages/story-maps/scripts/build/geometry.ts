/** Geographic side of the build: source features → main parts → plane. */
import { geoArea, geoAzimuthalEqualArea, geoEqualEarth, geoPath, type GeoContext, type GeoProjection } from 'd3-geo';
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson';
import type { MapProjection } from '@visual-flow/story-core';
import type { DegreeBox, MapConfig, RegionConfig } from './config';

export type CountryFeature = Feature<Polygon | MultiPolygon, { ADM0_A3: string }>;
/** Land of a source with the key its region is found by. */
export interface SourceShape {
  key: string;
  geometry: Polygon | MultiPolygon;
}
/** A closed ring in map units, without the repeated last point. */
export type Ring = Array<[number, number]>;

/** Land is drawn this far past the map's edge, so a border never runs along it. */
const CLIP_OVERHANG = 40;
const HEMISPHERE = 2 * Math.PI;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isCountryFeature(value: unknown): value is CountryFeature {
  if (!isRecord(value) || !isRecord(value.properties) || !isRecord(value.geometry)) return false;
  const { type, coordinates } = value.geometry;
  return typeof value.properties.ADM0_A3 === 'string' && (type === 'Polygon' || type === 'MultiPolygon') && Array.isArray(coordinates);
}

/** The countries of a parsed GeoJSON file, or an error when it has another shape. */
export function countryFeatures(value: unknown): CountryFeature[] {
  if (!isRecord(value) || !Array.isArray(value.features)) throw new Error('not a GeoJSON feature collection');
  return value.features.map((feature: unknown, index) => {
    if (!isCountryFeature(feature)) throw new Error(`feature ${index} is not a country with ADM0_A3 and polygons`);
    return feature;
  });
}

export const countryShapes = (countries: readonly CountryFeature[]): SourceShape[] => countries.map(({ properties, geometry }) => ({ key: properties.ADM0_A3, geometry }));

function signedArea(ring: readonly Position[]): number {
  return ring.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = ring[(index + 1) % ring.length]!;
    return sum + (x! * nextY! - nextX! * y!) / 2;
  }, 0);
}

/** d3 reads winding on the sphere: a ring the wrong way round is everything but the country. */
function wound(polygon: Position[][]): Position[][] {
  return polygon.map((ring, index) => {
    const isClockwise = signedArea(ring) < 0;
    return isClockwise === (index === 0) ? ring : [...ring].reverse();
  });
}

/** The centre of a ring's box lies in a box. */
export function isIn(ring: readonly Position[], [west, south, east, north]: DegreeBox): boolean {
  const lons = ring.map(([lon]) => lon!);
  const lats = ring.map(([, lat]) => lat!);
  const lon = (Math.min(...lons) + Math.max(...lons)) / 2;
  const lat = (Math.min(...lats) + Math.max(...lats)) / 2;
  return lon >= west && lon <= east && lat >= south && lat <= north;
}

export function polygonsOf({ geometry }: Pick<SourceShape, 'geometry'>): Position[][][] {
  return geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
}

/** The polygons to draw, wound for d3. Never empty. */
export function mainPolygons(shape: SourceShape, mainPart?: DegreeBox): MultiPolygon {
  const kept = polygonsOf(shape).filter((polygon) => mainPart === undefined || isIn(polygon[0]!, mainPart)).map(wound);
  const name = shape.key;
  if (kept.length === 0) throw new Error(`${name}: no polygon lies in the main part`);
  for (const polygon of kept) {
    if (geoArea({ type: 'Polygon', coordinates: polygon }) > HEMISPHERE) throw new Error(`${name}: a ring is wound the wrong way`);
  }
  return { type: 'MultiPolygon', coordinates: kept };
}

/** The shape of each region, in the config's order. */
export function regionShapes(shapes: readonly SourceShape[], regions: readonly RegionConfig[]): SourceShape[] {
  return regions.map(({ code, name, match }) => {
    const found = shapes.filter(({ key }) => key === match);
    if (found.length !== 1) throw new Error(`region ${code} (${name}): ${found.length} shapes with the key "${match}", expected one`);
    return found[0]!;
  });
}

const round3 = (value: number): number => Math.round(value * 1000) / 1000;

/** The projection that fits the main parts into the map. Rounded, so the index holds exactly what was drawn. */
export function fitProjection(config: MapConfig, parts: readonly MultiPolygon[]): MapProjection {
  const { projection: type, centre, width, height, margin } = config;
  const fitted = unfittedProjection({ type, centre }).fitExtent(
    [[margin, margin], [width - margin, height - margin]],
    { type: 'GeometryCollection', geometries: [...parts] },
  );
  const [x, y] = fitted.translate();
  return { type, centre, scale: round3(fitted.scale()), translate: [round3(x), round3(y)] };
}

function unfittedProjection({ type, centre: [lon, lat] }: Pick<MapProjection, 'type' | 'centre'>): GeoProjection {
  return type === 'equal-earth' ? geoEqualEarth().rotate([-lon, 0]).precision(0) : geoAzimuthalEqualArea().rotate([-lon, -lat]).precision(0);
}

/** The d3 projection of an index. */
export function d3Projection({ type, centre, scale, translate }: MapProjection): GeoProjection {
  return unfittedProjection({ type, centre }).scale(scale).translate(translate);
}

/** The projection, cut off a little outside the map. */
export function clippedProjection(projection: MapProjection, { width, height }: MapConfig): GeoProjection {
  return d3Projection(projection).clipExtent([[-CLIP_OVERHANG, -CLIP_OVERHANG], [width + CLIP_OVERHANG, height + CLIP_OVERHANG]]);
}

/** Every ring of a shape in map units. Empty when it lies outside the window. */
export function planarRings(shape: MultiPolygon, projection: GeoProjection): Ring[] {
  const rings: Ring[] = [];
  const add = (x: number, y: number): void => {
    rings[rings.length - 1]!.push([x, y]);
  };
  const collector: GeoContext = {
    beginPath: () => {},
    moveTo: (x, y) => {
      rings.push([]);
      add(x, y);
    },
    lineTo: add,
    arc: () => {
      throw new Error('a polygon has no arcs');
    },
    closePath: () => {},
  };
  geoPath(projection).context(collector)(shape);
  return rings.filter((ring) => ring.length >= 3);
}
