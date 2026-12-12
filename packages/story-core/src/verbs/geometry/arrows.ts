import { boxEdgePoint } from '../../stroke';
import type { ElementState } from '../../types';
import type { Box } from '../arrange';

/** What a layout needs to know of the straight arrows it draws: where they run, and what they run over. */

interface Point {
  x: number;
  y: number;
}

const EPSILON = 1e-6;

const centreOf = (box: Box): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

/** The visible part of the arrow from one box to another: from edge to edge, on the line through their centres. */
export const arrowBetween = (from: Box, to: Box): [Point, Point] => [boxEdgePoint(from as ElementState, centreOf(to)), boxEdgePoint(to as ElementState, centreOf(from))];

/** Whether the segment touches the box (Liang-Barsky). */
export function crosses([from, to]: readonly [Point, Point], box: Box): boolean {
  let [low, high] = [0, 1];
  for (const [delta, start, min, max] of [[to.x - from.x, from.x, box.x, box.x + box.width], [to.y - from.y, from.y, box.y, box.y + box.height]] as const) {
    if (Math.abs(delta) < EPSILON) {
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
