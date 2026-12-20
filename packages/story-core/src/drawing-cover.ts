import type { DrawingNode } from './drawing';

/**
 * What a drawing's shape covers, for the contrast check: whether a point is on it. A shape whose outline cannot be known exactly
 * (a curve or an arc, the rounded corners of a rect, a path that cannot be read) answers `maybe` around where it may lie, and the word there is not judged.
 */
export type Hit = 'in' | 'out' | 'maybe';

export type Cover = (x: number, y: number) => Hit;

type Point = readonly [number, number];

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const inBox = ({ x0, y0, x1, y1 }: Box, x: number, y: number): boolean => x >= x0 && x <= x1 && y >= y0 && y <= y1;

const numbers = (text: string): number[] => (text.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);

const boxOf = (points: readonly Point[]): Box | null =>
  points.length === 0 ? null : { x0: Math.min(...points.map(([x]) => x)), y0: Math.min(...points.map(([, y]) => y)), x1: Math.max(...points.map(([x]) => x)), y1: Math.max(...points.map(([, y]) => y)) };

const MAYBE: Cover = () => 'maybe';

/** Nonzero winding of closed outlines around a point (the SVG default fill rule): whether the point is filled. */
function isFilled(outlines: readonly (readonly Point[])[], x: number, y: number): boolean {
  let winding = 0;
  for (const outline of outlines) {
    for (let at = 0; at < outline.length; at++) {
      const [ax, ay] = outline[at] as Point;
      const [bx, by] = outline[(at + 1) % outline.length] as Point;
      const side = (bx - ax) * (y - ay) - (x - ax) * (by - ay);
      if (ay <= y && by > y && side > 0) winding++;
      else if (ay > y && by <= y && side < 0) winding--;
    }
  }
  return winding !== 0;
}

const outlineCover = (outlines: readonly (readonly Point[])[]): Cover | null => {
  const box = boxOf(outlines.flat());
  return box === null ? null : (x, y) => (inBox(box, x, y) && isFilled(outlines, x, y) ? 'in' : 'out');
};

/** Numbers each path command takes. */
const ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

interface PathRead {
  outlines: Point[][];
  /** Every point and control point passed through. */
  spread: Point[];
  /** Whether it has any curve or arc. */
  isCurved: boolean;
  /** The largest radius an arc can have (radii the author wrote, or half the chord when those are too small). */
  reach: number;
}

/** A path read command by command; null when it cannot be read. */
function readPath(data: string): PathRead | null {
  const read: PathRead = { outlines: [], spread: [], isCurved: false, reach: 0 };
  let outline: Point[] = [];
  let [x, y, startX, startY] = [0, 0, 0, 0];
  const close = (): void => {
    if (outline.length > 0) read.outlines.push(outline);
    outline = [];
  };
  for (const [, command = '', args = ''] of data.matchAll(/([a-z])([^a-z]*)/gi)) {
    const kind = command.toLowerCase();
    const size = ARGS[kind];
    if (size === undefined) return null;
    const [fromX, fromY] = command === kind ? [x, y] : [0, 0];
    if (size === 0) {
      [x, y] = [startX, startY];
      close();
      continue;
    }
    if (!'mlhv'.includes(kind)) read.isCurved = true;
    const list = numbers(args);
    if (list.length === 0 || list.length % size !== 0) return null;
    for (let at = 0; at < list.length; at += size) {
      const group = list.slice(at, at + size);
      if (kind === 'm' && at === 0) close();
      if (kind === 'h') x = (group[0] ?? 0) + fromX;
      else if (kind === 'v') y = (group[0] ?? 0) + fromY;
      else {
        for (let pair = 0; pair + 1 < size; pair += 2) read.spread.push([(group[pair] ?? 0) + fromX, (group[pair + 1] ?? 0) + fromY]);
        const [endX, endY] = [(group[size - 2] ?? 0) + fromX, (group[size - 1] ?? 0) + fromY];
        if (kind === 'a') read.reach = Math.max(read.reach, Math.abs(group[0] ?? 0), Math.abs(group[1] ?? 0), Math.hypot(endX - x, endY - y) / 2);
        [x, y] = [endX, endY];
        if (kind === 'm' && at === 0) [startX, startY] = [x, y];
      }
      outline.push([x, y]);
      read.spread.push([x, y]);
    }
  }
  close();
  return read;
}

/**
 * A path: straight lines only (`M L H V Z`) are an exact outline. Any curve or arc makes the cover uncertain: `maybe` inside the box of every point and control point,
 * widened by its own size (for the reflected control points of `S` and `T`) and by twice the largest arc radius (an arc reaches that far, and radii too small for the chord are scaled up).
 */
function pathCover(data: string): Cover {
  const read = readPath(data);
  const box = read === null ? null : boxOf(read.spread);
  if (read === null || box === null) return MAYBE;
  if (!read.isCurved) return outlineCover(read.outlines) ?? MAYBE;
  const [reachX, reachY] = [box.x1 - box.x0 + 2 * read.reach, box.y1 - box.y0 + 2 * read.reach];
  const wide = { x0: box.x0 - reachX, y0: box.y0 - reachY, x1: box.x1 + reachX, y1: box.y1 + reachY };
  return (x, y) => (inBox(wide, x, y) ? 'maybe' : 'out');
}

function rectCover(a: NonNullable<DrawingNode['attrs']>): Cover | null {
  if (a.width === undefined || a.height === undefined) return null;
  const box = { x0: a.x ?? 0, y0: a.y ?? 0, x1: (a.x ?? 0) + a.width, y1: (a.y ?? 0) + a.height };
  const [rx, ry] = [a.rx ?? a.ry ?? 0, a.ry ?? a.rx ?? 0];
  return (x, y) => {
    if (!inBox(box, x, y)) return 'out';
    // The rounded corners: a square the size of the radii at each corner is not sure.
    return rx > 0 && ry > 0 && (x < box.x0 + rx || x > box.x1 - rx) && (y < box.y0 + ry || y > box.y1 - ry) ? 'maybe' : 'in';
  };
}

function ovalCover(a: NonNullable<DrawingNode['attrs']>, isCircle: boolean): Cover | null {
  const [rx, ry] = isCircle ? [a.r, a.r] : [a.rx, a.ry];
  if (rx === undefined || ry === undefined || rx <= 0 || ry <= 0) return null;
  const [cx, cy] = [a.cx ?? 0, a.cy ?? 0];
  return (x, y) => (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 ? 'in' : 'out');
}

function pointsCover(points: string | undefined): Cover | null {
  const list = points === undefined ? [] : numbers(points);
  if (list.length < 6 || list.length % 2 !== 0) return null;
  return outlineCover([list.flatMap((value, index): Point[] => (index % 2 === 0 ? [[value, list[index + 1] ?? 0]] : []))]);
}

/** What a part covers when it is filled; null for a part that fills nothing (no tag of a shape, or the numbers it needs are missing: SVG draws nothing). */
export function coverOf(part: DrawingNode): Cover | null {
  const a = part.attrs ?? {};
  switch (part.tag) {
    case 'rect':
      return rectCover(a);
    case 'circle':
    case 'ellipse':
      return ovalCover(a, part.tag === 'circle');
    case 'polygon':
    case 'polyline':
      return pointsCover(a.points);
    case 'path':
      return a.d === undefined ? null : pathCover(a.d);
    default:
      return null;
  }
}
