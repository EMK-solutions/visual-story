import type { Frame, TiltPlane } from '@visual-flow/story-core';
import type { OutlineRing } from '@visual-flow/story-maps';
import { outwardRings } from './outward-rings';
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
/** Corners nearer to the last one than this are left out, in pixels. More than on the flat map, as each corner is drawn once per level. */
export const RAISED_LEAST = 1;
/** Where the shadow on the map lies, per pixel of height. */
const SHADOW = { right: 0.5, down: 0.35 };

/** Corners in the world, per ring, with the land always on the same hand. Sides and top are made of the same ones, so no gap opens between them. */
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
export function raisedOutline(rings: readonly OutlineRing[], place: DrawnMap, plane: TiltPlane, frame: Frame, height: number, least = RAISED_LEAST): RaisedOutline {
  return closedParts(outwardRings(rings), place, plane, frame, height).map((points) => thinned(points, plane, least));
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

const cornersOf = (at: Int32Array): string[] => Array.from({ length: at.length / 2 }, (_, corner) => `${at[corner * 2]} ${at[corner * 2 + 1]}`);

const ring = (at: Int32Array): string => (at.length === 0 ? '' : `M${cornersOf(at).join('L')}Z`);

/** The top of a country. */
export const topPath = (outline: RaisedOutline, plane: TiltPlane, height: number): string => outline.map((points) => ring(seen(points, plane, height))).join('');

/**
 * The sides of a country between two heights that face the viewer. Those at the back are always
 * hidden, by the top or by sides in front of them, and leaving them out halves the work. Sides
 * next to each other make one shape. All shapes run in the same direction, so that with the fill
 * rule `nonzero` none cuts a stripe into another.
 */
export const wallPath = (outline: RaisedOutline, plane: TiltPlane, from: number, to: number): string => (to <= from ? '' : outline.map((points) => sidesOf(seen(points, plane, from), seen(points, plane, to))).join(''));

/** The shapes between two rings of as many corners. */
function sidesOf(low: Int32Array, high: Int32Array): string {
  const [count, highs] = [low.length / 2, cornersOf(high)];
  const lows = cornersOf(low);
  const isSeen = (corner: number): boolean => isInFront(low, high, corner % count, (corner + 1) % count);
  let start = 0;
  while (start < count && isSeen(start)) start += 1;
  let path = '';
  for (let step = start + 1; step <= start + count; step += 1) {
    if (!isSeen(step)) continue;
    const first = step;
    while (step < first + count && isSeen(step)) step += 1;
    path += `M${lows[first % count]}`;
    for (let corner = first + 1; corner <= step; corner += 1) path += `L${lows[corner % count]}`;
    for (let corner = step; corner >= first; corner -= 1) path += `L${highs[corner % count]}`;
    path += 'Z';
  }
  return path;
}

/** Whether the side between two corners faces the viewer: then it runs clockwise, as the land does. */
function isInFront(low: Int32Array, high: Int32Array, corner: number, next: number): boolean {
  const [one, other] = [corner * 2, next * 2];
  return (high[other]! - low[one]!) * (high[one + 1]! - low[other + 1]!) - (high[other + 1]! - low[one + 1]!) * (high[one]! - low[other]!) > 0;
}

/** The shadow on the map: the outline at its foot, to the lower right. With `nonzero`, the shadows of several countries make one. */
export const shadowPath = (outline: RaisedOutline, plane: TiltPlane, height: number): string =>
  height <= 0 ? '' : outline.map((points) => ring(seen(points, plane, 0, { x: SHADOW.right * height, y: SHADOW.down * height }))).join('');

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
  /** Which level it belongs to, from the lowest. Unlike its height, this stays while countries rise. */
  level: number;
}

/**
 * Sides and tops in the order in which they are drawn: level by level, first the sides of every
 * country that reaches it, from the far ones to the near ones, then the tops that end there.
 */
export function raisedParts(countries: readonly RaisedCountry[], plane: TiltPlane): RaisedPart[] {
  const levels = heightLevels(countries.map(({ raise }) => raise));
  const farFirst = [...countries].sort((one, other) => one.anchor.y - other.anchor.y);
  return levels.flatMap((top, index) => {
    const from = levels[index - 1] ?? 0;
    const reaching = farFirst.filter(({ raise }) => raise > from);
    const sides = reaching.map(({ code, outline, anchor, raise }): RaisedPart => {
      const [low, height] = [Math.max(0, from - SEAM), Math.min(raise, top)].map((each) => plane.heightFor(anchor, each)) as [number, number];
      return { kind: 'side', code, height, level: index, path: wallPath(outline, plane, low, height) };
    });
    const tops = reaching.filter(({ raise }) => raise <= top).sort((one, other) => one.raise - other.raise).map(({ code, outline, anchor, raise }): RaisedPart => {
      const height = plane.heightFor(anchor, raise);
      return { kind: 'top', code, height, level: index, path: topPath(outline, plane, height) };
    });
    return [...sides, ...tops];
  });
}

/** One shadow for all, so that shadows over each other are not darker. */
export const raisedShadow = (countries: readonly RaisedCountry[], plane: TiltPlane): string =>
  countries.map(({ outline, anchor, raise }) => shadowPath(outline, plane, plane.heightFor(anchor, raise))).join('');
