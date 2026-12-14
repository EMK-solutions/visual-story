import type { OutlineRing } from '@visual-flow/story-maps';

/** Which side of a ring is land decides which of its sides the viewer can see. */

/** Kept per outline, so it is found once for a country. */
const turned = new WeakMap<readonly OutlineRing[], readonly OutlineRing[]>();

/** The same rings with the land always on the same hand: coasts run clockwise, the edges of holes the other way. */
export function outwardRings(rings: readonly OutlineRing[]): readonly OutlineRing[] {
  const known = turned.get(rings) ?? rings.map((ring) => (signedArea(ring.points) > 0 === isHole(ring, rings) ? { ...ring, points: reversed(ring.points) } : ring));
  turned.set(rings, known);
  return known;
}

/** Above 0 for a ring that runs clockwise on the screen. */
function signedArea(points: Float64Array): number {
  let area = 0;
  for (let index = 0; index < points.length; index += 2) {
    const next = (index + 2) % points.length;
    area += points[index]! * points[next + 1]! - points[next]! * points[index + 1]!;
  }
  return area / 2;
}

/** A ring inside another one is a hole, and one inside a hole is land again. */
const isHole = (ring: OutlineRing, rings: readonly OutlineRing[]): boolean => rings.filter((other) => other !== ring && holds(other, ring)).length % 2 === 1;

function holds({ points, box }: OutlineRing, inner: OutlineRing): boolean {
  const isInBox = inner.box.x >= box.x && inner.box.y >= box.y && inner.box.x + inner.box.width <= box.x + box.width && inner.box.y + inner.box.height <= box.y + box.height;
  if (!isInBox) return false;
  const [x, y] = [inner.points[0]!, inner.points[1]!];
  let isInside = false;
  for (let index = 0; index < points.length; index += 2) {
    const next = (index + 2) % points.length;
    const [fromY, toY] = [points[index + 1]!, points[next + 1]!];
    if (fromY > y === toY > y) continue;
    if (x < points[index]! + ((points[next]! - points[index]!) * (y - fromY)) / (toY - fromY)) isInside = !isInside;
  }
  return isInside;
}

function reversed(points: Float64Array): Float64Array {
  const last = points.length - 2;
  return points.map((_, index) => points[last - (index - (index % 2)) + (index % 2)]!);
}
