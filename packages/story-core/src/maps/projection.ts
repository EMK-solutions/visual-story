import type { MapIndex, MapProjection } from './types';

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

/**
 * Where a place lies on a map, in map units, by the same formula the outlines were
 * projected with. With Lambert, the point exactly opposite the map's centre has no place on it.
 */
export function projectLonLat({ projection }: Pick<MapIndex, 'projection'>, lon: number, lat: number): { x: number; y: number } {
  return projection.type === 'equal-earth' ? onEqualEarth(projection, lon, lat) : onLambert(projection, lon, lat);
}

/** The constants of the published formula (Šavrič, Patterson, Jenny 2018). */
const EQUAL_EARTH = { a1: 1.340264, a2: -0.081106, a3: 0.000893, a4: 0.003796 };
const HALF_ROOT_3 = Math.sqrt(3) / 2;

function onEqualEarth({ centre, scale, translate }: MapProjection, lon: number, lat: number): { x: number; y: number } {
  const { a1, a2, a3, a4 } = EQUAL_EARTH;
  // East and west of the middle by the shorter way: the map ends opposite its centre.
  const lambda = toRadians(((((lon - centre[0] + 180) % 360) + 360) % 360) - 180);
  const theta = Math.asin(HALF_ROOT_3 * Math.sin(toRadians(lat)));
  const square = theta * theta;
  const sixth = square ** 3;
  return {
    x: translate[0] + (scale * lambda * Math.cos(theta)) / (HALF_ROOT_3 * (a1 + 3 * a2 * square + sixth * (7 * a3 + 9 * a4 * square))),
    y: translate[1] - scale * theta * (a1 + a2 * square + sixth * (a3 + a4 * square)),
  };
}

function onLambert({ centre, scale, translate }: MapProjection, lon: number, lat: number): { x: number; y: number } {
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
