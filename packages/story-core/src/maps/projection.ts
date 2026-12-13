import type { MapIndex } from './types';

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

/**
 * Where a place lies on a map, in map units. Lambert azimuthal equal-area on a
 * sphere, the same formula the outlines were projected with. The point exactly
 * opposite the map's centre has no place on it.
 */
export function projectLonLat({ projection }: Pick<MapIndex, 'projection'>, lon: number, lat: number): { x: number; y: number } {
  const { centre, scale, translate } = projection;
  const phi = toRadians(lat);
  const phi0 = toRadians(centre[1]);
  const lambda = toRadians(lon - centre[0]);
  const cosDistance = Math.sin(phi0) * Math.sin(phi) + Math.cos(phi0) * Math.cos(phi) * Math.cos(lambda);
  const k = scale * Math.sqrt(2 / (1 + cosDistance));
  return {
    x: translate[0] + k * Math.cos(phi) * Math.sin(lambda),
    y: translate[1] - k * (Math.cos(phi0) * Math.sin(phi) - Math.sin(phi0) * Math.cos(phi) * Math.cos(lambda)),
  };
}

/** True when a place lies inside the edges of a map. */
export function isOnMap(map: Pick<MapIndex, 'projection' | 'width' | 'height'>, lon: number, lat: number): boolean {
  const { x, y } = projectLonLat(map, lon, lat);
  return x >= 0 && x <= map.width && y >= 0 && y <= map.height;
}
