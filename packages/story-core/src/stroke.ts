import type { ElementState } from './types';

/** One trip of the dashes along a flowing connector. */
export const FLOW_PERIOD_SECONDS = 1.2;

const FLOW_DASH = 16;
const FLOW_GAP = 12;
const FLOW_CYCLE = FLOW_DASH + FLOW_GAP;

export interface StrokePoint {
  x: number;
  y: number;
}

export function flowPhase(timeSeconds: number, period = FLOW_PERIOD_SECONDS): number {
  if (!Number.isFinite(timeSeconds)) return 0;
  const span = period > 0 ? period : FLOW_PERIOD_SECONDS;
  const wrapped = ((timeSeconds % span) + span) % span;
  return wrapped / span;
}

export function boxCenter(box: ElementState): StrokePoint {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** The stroke runs from the center of `fromId` to the center of `toId` on this sample. */
export function connectorPoints(
  elements: readonly (ElementState & { elementId: string })[],
  fromId: string,
  toId: string,
): [StrokePoint, StrokePoint] | null {
  const from = elements.find((element) => element.elementId === fromId);
  const to = elements.find((element) => element.elementId === toId);
  if (!from || !to) return null;
  return [boxCenter(from), boxCenter(to)];
}

export function polylineLength(points: readonly StrokePoint[]): number {
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const point = points[index];
    if (!previous || !point) continue;
    length += Math.hypot(point.x - previous.x, point.y - previous.y);
  }
  return length;
}

export function pointsToPath(points: readonly StrokePoint[]): string {
  return points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
    .join(' ');
}

export interface StrokePaint {
  dasharray: string;
  dashoffset: number;
  /** When set, only this length of the stroke is visible. Dashes still travel inside it. */
  clipLength?: number;
}

/**
 * `draw` reveals the stroke from its start. A phase, when set, runs dashes along
 * the revealed part. The phase is 0 at the source and 1 after one period.
 */
export function strokePaint(length: number, draw: number, phase?: number): StrokePaint {
  const safe = Math.max(length, 0.001);
  const shown = Math.max(0, Math.min(1, draw)) * safe;
  if (phase == null) {
    return { dasharray: `${shown} ${safe}`, dashoffset: 0 };
  }
  const travel = Math.max(0, Math.min(1, phase)) * FLOW_CYCLE;
  return {
    dasharray: `${FLOW_DASH} ${FLOW_GAP}`,
    dashoffset: -travel,
    ...(shown < safe - 0.001 ? { clipLength: shown } : {}),
  };
}
