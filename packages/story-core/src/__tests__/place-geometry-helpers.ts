import { expect } from 'vitest';
import { connectorRoute } from '../stroke';
import type { ElementState } from '../types';
import type { PlacedBody } from '../verbs/geometry/types';

type Point = { x: number; y: number };

/** Whether a segment touches a box, a little inside its edges (Liang-Barsky). */
function touches(from: Point, to: Point, box: ElementState, margin = 1): boolean {
  let low = 0;
  let high = 1;
  for (const [delta, start, min, max] of [
    [to.x - from.x, from.x, box.x + margin, box.x + box.width - margin],
    [to.y - from.y, from.y, box.y + margin, box.y + box.height - margin],
  ] as const) {
    if (Math.abs(delta) < 1e-9) {
      if (start < min || start > max) return false;
      continue;
    }
    const [near, far] = [(min - start) / delta, (max - start) / delta].sort((a, b) => a - b) as [number, number];
    low = Math.max(low, near);
    high = Math.min(high, far);
    if (low > high) return false;
  }
  return true;
}

/** The points each line of a placed body runs through, as the player draws it. */
export function routesOf({ boxes, links }: PlacedBody): Array<{ from: string; to: string; points: Point[] }> {
  const all = Object.entries(boxes).map(([elementId, box]) => ({ ...box, elementId }));
  return links.map(({ from, to, route }) => ({ from, to, points: connectorRoute(all, from, to, route ?? 'straight') ?? [] }));
}

/** No line runs over a box other than the two it joins. */
export function expectNoLineOverBox(placed: PlacedBody): void {
  for (const { from, to, points } of routesOf(placed)) {
    for (const [id, box] of Object.entries(placed.boxes)) {
      if (id === from || id === to) continue;
      points.slice(1).forEach((point, index) => expect(touches(points[index] as Point, point, box), `${from} to ${to} runs over ${id}`).toBe(false));
    }
  }
}
