import type { Frame, TiltPlane } from '@visual-flow/story-core';
import type { OutlineRing } from '@visual-flow/story-maps';
import { PATH_UNITS, closedParts, type DrawnMap } from './tilted-path';

/**
 * The shapes of countries that stand raised on a tilted map, as SVG path data on the frame.
 *
 * All are drawn from low to high and not from back to front, as neighbours may reach around each
 * other. The viewer looks down, so on every line of sight the higher point is the nearer one.
 */

/** Raised countries nearer in height than this are drawn as one level, in pixels. */
const LEVEL_GAP = 3;
/** The sides of a level begin this much below it, in pixels, or the edge of the level under it shows through as a thin line. */
const SEAM = 1.5;
/** Corners nearer to the last one than this are left out, in pixels, as on the flat map. */
const LEAST = 0.6;
/** Where the shadow on the map lies, per pixel of height. */
const SHADOW = { right: 0.5, down: 0.35 };

/** Corners in the world, per ring. Sides and top are made of the same ones, so no gap opens between them. */
export type RaisedOutline = readonly Float64Array[];

/** The levels from low to high, each as high as the highest country in it. Countries on the map are in none. */
export function heightLevels(heights: readonly number[], gap = LEVEL_GAP): number[] {
  const levels: Array<{ from: number; to: number }> = [];
  for (const height of heights.filter((each) => each > 0).sort((one, other) => one - other)) {
    const last = levels.at(-1);
    if (last && height - last.from <= gap) last.to = height;
    else levels.push({ from: height, to: height });
  }
  return levels.map(({ to }) => to);
}

/** The corners of a raised country that tell on the frame. They don't depend on its height, so it can rise without another look at its outline. `height`: the most it reaches. */
export function raisedOutline(rings: readonly OutlineRing[], place: DrawnMap, plane: TiltPlane, frame: Frame, height: number, least = LEAST): RaisedOutline {
  return closedParts(rings, place, plane, frame, height).map((points) => thinned(points, plane, least));
}

function thinned(points: Float64Array, plane: TiltPlane, least: number): Float64Array {
  if (points.length <= 6) return points;
  const kept: number[] = [];
  let [lastX, lastY] = [Infinity, Infinity];
  for (let index = 0; index < points.length; index += 2) {
    const { x, y } = plane.toFrame({ x: points[index]!, y: points[index + 1]! });
    if (Math.abs(x - lastX) < least && Math.abs(y - lastY) < least) continue;
    kept.push(points[index]!, points[index + 1]!);
    [lastX, lastY] = [x, y];
  }
  return Float64Array.from(kept);
}

/** The corners on the frame at a height, in path units. `shift`: in pixels. */
function seen(points: Float64Array, plane: TiltPlane, height: number, shift = { x: 0, y: 0 }): Int32Array {
  const at = new Int32Array(points.length);
  for (let index = 0; index < points.length; index += 2) {
    const { x, y } = plane.toFrame({ x: points[index]!, y: points[index + 1]! }, height);
    at[index] = Math.round((x + shift.x) * PATH_UNITS);
    at[index + 1] = Math.round((y + shift.y) * PATH_UNITS);
  }
  return at;
}

const ring = (at: Int32Array): string => {
  const corners: string[] = [];
  for (let index = 0; index < at.length; index += 2) corners.push(`${at[index]} ${at[index + 1]}`);
  return corners.length === 0 ? '' : `M${corners.join('L')}Z`;
};

/** The top of a country. */
export const topPath = (outline: RaisedOutline, plane: TiltPlane, height: number): string => outline.map((points) => ring(seen(points, plane, height))).join('');

/**
 * The sides of a country between two heights: one four-sided shape per piece of its outline. All
 * run in the same direction, so that with the fill rule `nonzero` none cuts a stripe into another.
 * Those at the back need no test, as the top covers them.
 */
export const wallPath = (outline: RaisedOutline, plane: TiltPlane, from: number, to: number): string => (to <= from ? '' : outline.map((points) => between(seen(points, plane, from), seen(points, plane, to))).join(''));

/** The shapes between two rings of as many corners. */
function between(low: Int32Array, high: Int32Array): string {
  const sides: string[] = [];
  for (let index = 0; index < low.length; index += 2) {
    const next = (index + 2) % low.length;
    const [x, y, nextX, nextY] = [low[index]!, low[index + 1]!, low[next]!, low[next + 1]!];
    const [topX, topY, nextTopX, nextTopY] = [high[index]!, high[index + 1]!, high[next]!, high[next + 1]!];
    const turn = (nextTopX - x) * (topY - nextY) - (nextTopY - y) * (topX - nextX);
    if (turn === 0) continue;
    sides.push(turn > 0 ? `M${x} ${y}L${nextX} ${nextY}L${nextTopX} ${nextTopY}L${topX} ${topY}Z` : `M${topX} ${topY}L${nextTopX} ${nextTopY}L${nextX} ${nextY}L${x} ${y}Z`);
  }
  return sides.join('');
}

/** The shadow on the map: the outline at its foot, to the lower right. Every ring runs in the same direction, so the shadows of several countries make one, with `nonzero`. */
export const shadowPath = (outline: RaisedOutline, plane: TiltPlane, height: number): string =>
  height <= 0 ? '' : outline.map((points) => ring(clockwise(seen(points, plane, 0, { x: SHADOW.right * height, y: SHADOW.down * height })))).join('');

function clockwise(at: Int32Array): Int32Array {
  let area = 0;
  for (let index = 0; index < at.length; index += 2) {
    const next = (index + 2) % at.length;
    area += at[index]! * at[next + 1]! - at[next]! * at[index + 1]!;
  }
  if (area >= 0) return at;
  return at.map((_, index) => at[at.length - 2 - (index - (index % 2)) + (index % 2)]!);
}

/** A country that stands raised, in the order of the story. */
export interface RaisedCountry {
  code: string;
  outline: RaisedOutline;
  /** Where its height is measured, in the world. */
  anchor: { x: number; y: number };
  /** As seen from the side, in pixels: what the story says. */
  raise: number;
}

/** One shape of the picture of raised countries. */
export interface RaisedPart {
  kind: 'side' | 'top';
  code: string;
  path: string;
  /** Height above the map, in pixels. */
  height: number;
}

/**
 * Sides and tops in the order in which they are drawn: level by level, first the sides of every
 * country that reaches it, from the far ones to the near ones, then the tops that end there.
 */
export function raisedParts(countries: readonly RaisedCountry[], plane: TiltPlane): RaisedPart[] {
  const levels = heightLevels(countries.map(({ raise }) => raise));
  const farFirst = [...countries].sort((one, other) => one.anchor.y - other.anchor.y);
  return levels.flatMap((level, index) => {
    const from = levels[index - 1] ?? 0;
    const reaching = farFirst.filter(({ raise }) => raise > from);
    const sides = reaching.map(({ code, outline, anchor, raise }): RaisedPart => {
      const [low, height] = [Math.max(0, from - SEAM), Math.min(raise, level)].map((each) => plane.heightFor(anchor, each)) as [number, number];
      return { kind: 'side', code, height, path: wallPath(outline, plane, low, height) };
    });
    const tops = reaching.filter(({ raise }) => raise <= level).sort((one, other) => one.raise - other.raise).map(({ code, outline, anchor, raise }): RaisedPart => {
      const height = plane.heightFor(anchor, raise);
      return { kind: 'top', code, height, path: topPath(outline, plane, height) };
    });
    return [...sides, ...tops];
  });
}

/** One shadow for all, so that shadows over each other are not darker. */
export const raisedShadow = (countries: readonly RaisedCountry[], plane: TiltPlane): string =>
  countries.map(({ outline, anchor, raise }) => shadowPath(outline, plane, plane.heightFor(anchor, raise))).join('');
