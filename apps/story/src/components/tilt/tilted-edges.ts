import type { Camera, Frame, TiltPlane } from '@visual-flow/story-core';
import { edgeFade } from '../map-view';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Point {
  x: number;
  y: number;
}

/** A side of the map on the frame, and the direction into the map. */
interface Side {
  from: Point;
  to: Point;
  inward: Point;
  /** How far it lies inside the frame at most, in pixels. */
  gap: number;
  /** Lengths of the map and of the frame across this side. */
  length: number;
  view: number;
}

/**
 * The mask for a picture as large as the frame, on which a tilted map fades at its sides that lie
 * inside the frame, as a flat one does (`edgeFades`): one gradient per side, square to the side
 * as it is seen. None when no side does.
 */
export function tiltedEdgeMask(map: Box, plane: TiltPlane, camera: Camera, frame: Frame, isOpening: boolean): { maskImage: string; maskComposite: 'intersect' } | undefined {
  const gradients = sidesOf(map, plane, camera, frame).flatMap((side) => {
    const width = edgeFade(side.gap, side.length, side.view, isOpening);
    return width > 0.01 ? [gradient(side, width, frame)] : [];
  });
  return gradients.length === 0 ? undefined : { maskImage: gradients.join(', '), maskComposite: 'intersect' };
}

function sidesOf(map: Box, plane: TiltPlane, camera: Camera, frame: Frame): Side[] {
  const [top, bottom] = [map.y, Math.min(map.y + map.height, plane.nearEdge)];
  if (top >= bottom) return [];
  const [topLeft, topRight, bottomLeft, bottomRight] = [top, bottom].flatMap((y) => [map.x, map.x + map.width].map((x): Point => plane.toFrame({ x, y }))) as [Point, Point, Point, Point];
  const { designWidth: wide, designHeight: high } = frame;
  const across = { length: (map.width * wide) / camera.width, view: wide };
  const down = { length: bottomLeft.y - topLeft.y, view: high };
  /** Where a slanted side leaves the frame at the top and at the bottom. */
  const ends = (from: Point, to: Point): number[] => [topLeft.y, bottomLeft.y].map((y) => from.x + ((to.x - from.x) * (Math.min(high, Math.max(0, y)) - from.y)) / (to.y - from.y));
  return [
    { from: topLeft, to: bottomLeft, inward: square(topLeft, bottomLeft, 1), gap: Math.max(...ends(topLeft, bottomLeft)), ...across },
    { from: topRight, to: bottomRight, inward: square(topRight, bottomRight, -1), gap: wide - Math.min(...ends(topRight, bottomRight)), ...across },
    { from: topLeft, to: topRight, inward: { x: 0, y: 1 }, gap: topLeft.y, ...down },
    { from: bottomLeft, to: bottomRight, inward: { x: 0, y: -1 }, gap: high - bottomLeft.y, ...down },
  ];
}

/** The direction square to a side that runs down, of length 1. `towards`: 1 to the right, -1 to the left. */
function square(from: Point, to: Point, towards: 1 | -1): Point {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  return { x: (towards * (to.y - from.y)) / length, y: (-towards * (to.x - from.x)) / length };
}

/** A CSS gradient counts its length from where a line square to it meets the corner of the frame. */
function gradient({ from, inward }: Side, width: number, { designWidth, designHeight }: Frame): string {
  const angle = (Math.atan2(inward.x, -inward.y) * 180) / Math.PI;
  const half = (Math.abs(inward.x) * designWidth + Math.abs(inward.y) * designHeight) / 2;
  const start = (from.x - designWidth / 2) * inward.x + (from.y - designHeight / 2) * inward.y + half;
  return `linear-gradient(${angle.toFixed(4)}deg, transparent ${start.toFixed(2)}px, #000 ${(start + width).toFixed(2)}px)`;
}
