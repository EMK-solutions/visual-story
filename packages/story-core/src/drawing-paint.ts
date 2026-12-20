import type { DrawingNode } from './drawing';

/**
 * The parts of a drawing in drawn order, each with what it inherits, and where each may paint (a box that is
 * only ever too large). Used by the contrast check, which judges a word only when this is simple enough to be sure.
 */

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Anywhere: a part whose place cannot be told (a transform, an arc, an unreadable path). */
export const EVERYWHERE: Box = { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity };

export interface Item {
  node: DrawingNode;
  /** The fill it has: its own, its group's, else SVG's black. */
  fill: string;
  /** Its stroke colour when it has one that paints. */
  stroke: string | undefined;
  strokeWidth: number;
  /** Opacity times fill-opacity of the part itself. */
  alpha: number;
  /** A transform on the part or a group around it. */
  isMoved: boolean;
  /** A group around it has opacity or fill-opacity under `SOLID`. */
  isFaded: boolean;
}

/** A part at least this opaque is solid. */
export const SOLID = 0.98;

interface Inherited {
  fill: string | undefined;
  stroke: string | undefined;
  strokeWidth: number | undefined;
  isMoved: boolean;
  isFaded: boolean;
}

/** Every part but groups, in drawn order (document order). */
export function itemsOf(parts: readonly DrawingNode[], inherited: Inherited = { fill: undefined, stroke: undefined, strokeWidth: undefined, isMoved: false, isFaded: false }): Item[] {
  return parts.flatMap((node): Item[] => {
    const a = node.attrs ?? {};
    const stroke = a.stroke ?? inherited.stroke;
    const own = { fill: a.fill ?? inherited.fill, stroke, strokeWidth: a.strokeWidth ?? inherited.strokeWidth, isMoved: inherited.isMoved || a.transform !== undefined };
    if (node.tag === 'g') return itemsOf(node.children ?? [], { ...own, isFaded: inherited.isFaded || (a.opacity ?? 1) < SOLID || (a.fillOpacity ?? 1) < SOLID });
    return [{ node, fill: own.fill ?? '#000000', stroke: stroke === undefined || stroke === 'none' ? undefined : stroke, strokeWidth: own.strokeWidth ?? 1, alpha: (a.opacity ?? 1) * (a.fillOpacity ?? 1), isMoved: own.isMoved, isFaded: inherited.isFaded }];
  });
}

/** Whether a part paints at all: a fill or a stroke (text is not a ground). */
export const isPainted = ({ node, fill, stroke }: Item): boolean => node.tag !== 'text' && (fill !== 'none' || stroke !== undefined);

const numbers = (text: string): number[] => (text.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);

const around = (xs: readonly number[], ys: readonly number[], pad: number): Box => ({ x0: Math.min(...xs) - pad, y0: Math.min(...ys) - pad, x1: Math.max(...xs) + pad, y1: Math.max(...ys) + pad });

/** Numbers each path command takes; `S`, `T` and arcs are left out on purpose: their curves are not in the numbers. */
const ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, q: 4, z: 0 };

/** The box of every number of a path read as coordinates (relative ones accumulated); null when it cannot be read or has an arc or a smooth curve. */
function pathBox(data: string, pad: number): Box | null {
  const [xs, ys]: [number[], number[]] = [[], []];
  let [x, y, startX, startY] = [0, 0, 0, 0];
  for (const [, letter = '', args = ''] of data.matchAll(/([a-z])([^a-z]*)/gi)) {
    const kind = letter.toLowerCase();
    const size = ARGS[kind];
    const list = numbers(args);
    if (size === undefined || (size > 0 && (list.length === 0 || list.length % size !== 0))) return null;
    if (size === 0) [x, y] = [startX, startY];
    for (let at = 0; size > 0 && at < list.length; at += size) {
      const group = list.slice(at, at + size);
      const [fromX, fromY] = letter === kind ? [x, y] : [0, 0];
      if (kind === 'h') x = (group[0] ?? 0) + fromX;
      else if (kind === 'v') y = (group[0] ?? 0) + fromY;
      else {
        for (let pair = 0; pair + 1 < size; pair += 2) {
          xs.push((group[pair] ?? 0) + fromX);
          ys.push((group[pair + 1] ?? 0) + fromY);
        }
        [x, y] = [(group[size - 2] ?? 0) + fromX, (group[size - 1] ?? 0) + fromY];
        if (kind === 'm' && at === 0) [startX, startY] = [x, y];
      }
      xs.push(x);
      ys.push(y);
    }
  }
  return xs.length === 0 ? null : around(xs, ys, pad);
}

/** The place a part may paint, widened by its stroke and 2; everywhere when it cannot be told. */
export function boxOf(item: Item): Box {
  const { node, strokeWidth } = item;
  const a = node.attrs ?? {};
  const pad = (item.stroke === undefined ? 0 : strokeWidth) + 2;
  if (item.isMoved) return EVERYWHERE;
  switch (node.tag) {
    case 'rect':
      return a.width === undefined || a.height === undefined ? EVERYWHERE : around([a.x ?? 0, (a.x ?? 0) + a.width], [a.y ?? 0, (a.y ?? 0) + a.height], pad);
    case 'circle':
    case 'ellipse': {
      const [rx, ry] = node.tag === 'circle' ? [a.r, a.r] : [a.rx, a.ry];
      return rx === undefined || ry === undefined ? EVERYWHERE : around([(a.cx ?? 0) - rx, (a.cx ?? 0) + rx], [(a.cy ?? 0) - ry, (a.cy ?? 0) + ry], pad);
    }
    case 'line':
      return around([a.x1 ?? 0, a.x2 ?? 0], [a.y1 ?? 0, a.y2 ?? 0], pad);
    case 'polygon':
    case 'polyline': {
      const list = a.points === undefined ? [] : numbers(a.points);
      return list.length < 2 || list.length % 2 !== 0 ? EVERYWHERE : around(list.filter((_, index) => index % 2 === 0), list.filter((_, index) => index % 2 === 1), pad);
    }
    case 'path':
      return (a.d === undefined ? null : pathBox(a.d, pad)) ?? EVERYWHERE;
    default:
      return EVERYWHERE;
  }
}

export const hasPoint = ({ x0, y0, x1, y1 }: Box, x: number, y: number): boolean => x >= x0 && x <= x1 && y >= y0 && y <= y1;
