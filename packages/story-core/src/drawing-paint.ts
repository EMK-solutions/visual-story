import type { DrawingContent, DrawingNode } from './drawing';
import { DEFAULT_FONT_ID } from './fonts';
import { estimateMeasurer, measureStyle } from './measure';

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
  /** The font size and anchor of a word: its own, else its group's. */
  fontSize: number | undefined;
  textAnchor: 'start' | 'middle' | 'end';
}

/** A part at least this opaque is solid. */
export const SOLID = 0.98;

interface Inherited {
  fill: string | undefined;
  stroke: string | undefined;
  strokeWidth: number | undefined;
  isMoved: boolean;
  isFaded: boolean;
  fontSize: number | undefined;
  textAnchor: 'start' | 'middle' | 'end';
}

/** Every part but groups, in drawn order (document order). */
export function itemsOf(parts: readonly DrawingNode[], inherited: Inherited = { fill: undefined, stroke: undefined, strokeWidth: undefined, isMoved: false, isFaded: false, fontSize: undefined, textAnchor: 'start' }): Item[] {
  return parts.flatMap((node): Item[] => {
    const a = node.attrs ?? {};
    const stroke = a.stroke ?? inherited.stroke;
    const own = { fill: a.fill ?? inherited.fill, stroke, strokeWidth: a.strokeWidth ?? inherited.strokeWidth, isMoved: inherited.isMoved || a.transform !== undefined, fontSize: a.fontSize ?? inherited.fontSize, textAnchor: a.textAnchor ?? inherited.textAnchor };
    if (node.tag === 'g') return itemsOf(node.children ?? [], { ...own, isFaded: inherited.isFaded || (a.opacity ?? 1) < SOLID || (a.fillOpacity ?? 1) < SOLID });
    return [{ node, fill: own.fill ?? '#000000', stroke: stroke === undefined || stroke === 'none' ? undefined : stroke, strokeWidth: own.strokeWidth ?? 1, alpha: (a.opacity ?? 1) * (a.fillOpacity ?? 1), isMoved: own.isMoved, isFaded: inherited.isFaded, fontSize: own.fontSize, textAnchor: own.textAnchor }];
  });
}

/** Whether a part paints at all: a fill or a stroke. Words count: letters are paint too. */
export const isPainted = ({ fill, stroke }: Item): boolean => fill !== 'none' || stroke !== undefined;

const numbers = (text: string): number[] => (text.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);

const around = (xs: readonly number[], ys: readonly number[], pad: number): Box => ({ x0: Math.min(...xs) - pad, y0: Math.min(...ys) - pad, x1: Math.max(...xs) + pad, y1: Math.max(...ys) + pad });

/** Numbers each path command takes (arcs are read apart: their flags may touch the next number). */
const ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, q: 4, s: 4, t: 2, z: 0 };

const NUMBER = '(-?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[-+]?\\d+)?)';
const SEP = '[\\s,]*';
const ARC = new RegExp(`${SEP}${NUMBER}${SEP}${NUMBER}${SEP}${NUMBER}${SEP}([01])${SEP}([01])${SEP}${NUMBER}${SEP}${NUMBER}`, 'iy');

/** Arcs of a path: radii, rotation, the two flags and end point of each, or null when the text is not a whole list of arcs. */
function arcsOf(args: string): number[][] | null {
  const out: number[][] = [];
  let end = 0;
  ARC.lastIndex = 0;
  for (let match = ARC.exec(args); match; match = ARC.exec(args)) {
    out.push([match[1], match[2], match[3], match[4], match[5], match[6], match[7]].map(Number));
    end = ARC.lastIndex;
  }
  return out.length > 0 && args.slice(end).trim() === '' ? out : null;
}

/** The angle from (ux,uy) to (vx,vy), signed. */
const turnBetween = (ux: number, uy: number, vx: number, vy: number): number => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);

/**
 * The points that bound an arc from (x0,y0): its two ends and each point where the ellipse is widest or tallest that the
 * arc passes. Centre and sweep as SVG (F.6.5) gives them, radii scaled up as F.6.6 says. Empty radii: a straight line.
 */
function arcPoints([rx0, ry0, turn, large, sweep, x, y]: number[], x0: number, y0: number): number[][] {
  const ends = [[x0, y0], [x ?? 0, y ?? 0]];
  let [rx, ry] = [Math.abs(rx0 ?? 0), Math.abs(ry0 ?? 0)];
  if (rx === 0 || ry === 0 || (x0 === x && y0 === y)) return ends;
  const phi = ((turn ?? 0) * Math.PI) / 180;
  const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
  const [hx, hy] = [(x0 - (x ?? 0)) / 2, (y0 - (y ?? 0)) / 2];
  const [px, py] = [cos * hx + sin * hy, -sin * hx + cos * hy];
  const grow = Math.sqrt((px / rx) ** 2 + (py / ry) ** 2);
  if (grow > 1) [rx, ry] = [rx * grow, ry * grow];
  const top = rx * rx * ry * ry - rx * rx * py * py - ry * ry * px * px;
  const bottom = rx * rx * py * py + ry * ry * px * px;
  const coef = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, top / bottom));
  const [cxp, cyp] = [(coef * rx * py) / ry, (-coef * ry * px) / rx];
  const [cx, cy] = [cos * cxp - sin * cyp + (x0 + (x ?? 0)) / 2, sin * cxp + cos * cyp + (y0 + (y ?? 0)) / 2];
  const start = turnBetween(1, 0, (px - cxp) / rx, (py - cyp) / ry);
  let span = turnBetween((px - cxp) / rx, (py - cyp) / ry, (-px - cxp) / rx, (-py - cyp) / ry);
  if (sweep === 0 && span > 0) span -= 2 * Math.PI;
  if (sweep === 1 && span < 0) span += 2 * Math.PI;
  const at = (theta: number): number[] => [cx + rx * cos * Math.cos(theta) - ry * sin * Math.sin(theta), cy + rx * sin * Math.cos(theta) + ry * cos * Math.sin(theta)];
  const wide = Math.atan2(-ry * sin, rx * cos);
  const tall = Math.atan2(ry * cos, rx * sin);
  const passed = (theta: number): boolean => {
    const along = (((theta - start) * Math.sign(span)) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    return along <= Math.abs(span);
  };
  const extremes = [wide, wide + Math.PI, tall, tall + Math.PI].filter(passed).map(at);
  return [...ends, ...extremes];
}

interface Walk {
  xs: number[];
  ys: number[];
  x: number;
  y: number;
  startX: number;
  startY: number;
  /** The last control point of a cubic or a quadratic, for `S` and `T` to reflect. */
  control: { kind: 'c' | 'q'; x: number; y: number } | null;
}

/** One command of a path laid into the walk; false when it cannot be read. */
function step(walk: Walk, letter: string, args: string): boolean {
  const kind = letter.toLowerCase();
  const relative = letter === kind;
  if (kind === 'a') {
    const arcs = arcsOf(args);
    if (!arcs) return false;
    for (const arc of arcs) {
      const [x, y] = [(arc[5] ?? 0) + (relative ? walk.x : 0), (arc[6] ?? 0) + (relative ? walk.y : 0)];
      for (const [px, py] of arcPoints([arc[0] ?? 0, arc[1] ?? 0, arc[2] ?? 0, arc[3] ?? 0, arc[4] ?? 0, x, y], walk.x, walk.y)) {
        walk.xs.push(px ?? 0);
        walk.ys.push(py ?? 0);
      }
      [walk.x, walk.y, walk.control] = [x, y, null];
    }
    return true;
  }
  const size = ARGS[kind];
  const list = numbers(args);
  if (size === undefined || (size > 0 && (list.length === 0 || list.length % size !== 0))) return false;
  if (size === 0) [walk.x, walk.y, walk.control] = [walk.startX, walk.startY, null];
  for (let at = 0; size > 0 && at < list.length; at += size) {
    const group = list.slice(at, at + size);
    const [fromX, fromY] = relative ? [walk.x, walk.y] : [0, 0];
    const points: number[][] = [];
    for (let pair = 0; pair + 1 < size; pair += 2) points.push([(group[pair] ?? 0) + fromX, (group[pair + 1] ?? 0) + fromY]);
    if (kind === 'h') points.push([(group[0] ?? 0) + fromX, walk.y]);
    if (kind === 'v') points.push([walk.x, (group[0] ?? 0) + fromY]);
    const previous = walk.control;
    const smooth = kind === 's' || kind === 't' ? [previous?.kind === (kind === 's' ? 'c' : 'q') ? 2 * walk.x - previous.x : walk.x, previous?.kind === (kind === 's' ? 'c' : 'q') ? 2 * walk.y - previous.y : walk.y] : null;
    if (smooth) points.push(smooth);
    const last = points[kind === 'h' || kind === 'v' ? 0 : points.length - (smooth ? 2 : 1)] ?? [walk.x, walk.y];
    const handle = kind === 'c' ? points[1] : kind === 's' ? points[0] : kind === 'q' ? points[0] : kind === 't' ? smooth : null;
    for (const [px, py] of points) {
      walk.xs.push(px ?? 0);
      walk.ys.push(py ?? 0);
    }
    [walk.x, walk.y] = [last[0] ?? 0, last[1] ?? 0];
    walk.control = handle ? { kind: kind === 'c' || kind === 's' ? 'c' : 'q', x: handle[0] ?? 0, y: handle[1] ?? 0 } : null;
    if (kind === 'm' && at === 0) [walk.startX, walk.startY] = [walk.x, walk.y];
  }
  return true;
}

/** The box a path stays inside: every control point, explicit and implied, and the bounds of each arc; null when it cannot be read. */
function pathBox(data: string, pad: number): Box | null {
  const walk: Walk = { xs: [], ys: [], x: 0, y: 0, startX: 0, startY: 0, control: null };
  for (const [, letter = '', args = ''] of data.matchAll(/([a-z])([^a-z]*)/gi)) if (!step(walk, letter, args)) return null;
  return walk.xs.length === 0 ? null : around(walk.xs, walk.ys, pad);
}

/** Safety on the measured width. */
const WIDTH_SAFETY = 1.1;

/** The width of a word at a size as the engine's measurer (the estimate the layout uses) gives it. */
function wordWidth(text: string, size: number): number {
  return estimateMeasurer.lineWidth(text, { ...measureStyle('body', DEFAULT_FONT_ID, {}, { slack: 1 }), size });
}

/** The room a word may take: its measured width with a tenth more, from one size above the baseline to 0.3 below, and a tenth of the size around. */
export function lettersBox({ node, fontSize, textAnchor }: Item): Box {
  if (fontSize === undefined) return EVERYWHERE;
  const [x, y] = [node.attrs?.x ?? 0, node.attrs?.y ?? 0];
  const width = wordWidth(node.text ?? '', fontSize) * WIDTH_SAFETY;
  const left = textAnchor === 'middle' ? x - width / 2 : textAnchor === 'end' ? x - width : x;
  const margin = 0.1 * fontSize;
  return { x0: left - margin, x1: left + width + margin, y0: y - fontSize - margin, y1: y + 0.3 * fontSize + margin };
}

export const overlaps = (a: Box, b: Box): boolean => a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;

/** The place a part may paint, widened by its stroke and 2; everywhere when it cannot be told. */
export function boxOf(item: Item, room?: number): Box {
  const { node, strokeWidth } = item;
  const a = node.attrs ?? {};
  // A mitred corner reaches twice the stroke width.
  const pad = room ?? (item.stroke === undefined ? 0 : 2 * strokeWidth) + 2;
  if (item.isMoved) return EVERYWHERE;
  switch (node.tag) {
    case 'text':
      return lettersBox(item);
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

/** How far words may reach out of their drawing, as a share of its sides. */
const WORDS_OUT = 0.1;
/** How far the middle of another part's outline may lie outside, in the drawing's units: numbers a model rounded. */
const OTHERS_OUT = 1;
const reachingOut = new WeakMap<DrawingContent, boolean>();

/**
 * Whether only words reach out of a drawing, and only a little: a label set too close to its edge. The stage then shows
 * them whole. With another part outside, or one whose place cannot be told, the edge cuts as it always did.
 */
export function wordsReachOut(content: DrawingContent): boolean {
  const known = reachingOut.get(content);
  if (known !== undefined) return known;
  const isWithin = ({ x0, y0, x1, y1 }: Box, [across, down]: readonly [number, number]): boolean => Math.max(-x0, x1 - content.width) <= across && Math.max(-y0, y1 - content.height) <= down;
  const wordsOut = [WORDS_OUT * content.width, WORDS_OUT * content.height] as const;
  const items = itemsOf(content.parts);
  const words = items.filter(({ node, isMoved }) => node.tag === 'text' && !isMoved).map(lettersBox);
  const others = items.filter(({ node, isMoved }) => node.tag !== 'text' || isMoved).map((item) => boxOf(item, 0));
  const result = words.some((box) => !isWithin(box, [0, 0])) && words.every((box) => isWithin(box, wordsOut)) && others.every((box) => isWithin(box, [OTHERS_OUT, OTHERS_OUT]));
  reachingOut.set(content, result);
  return result;
}
