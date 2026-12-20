import { toneOfColour, type DrawingNode } from './drawing';
import { DEFAULT_BACKGROUND, drawingToneColour, stageBackground } from './theme';
import { contrastRatio } from './theme-presets';
import type { Element, Project } from './types';

/** Least WCAG contrast ratio of the words in a drawing against what they stand on. Below it they hardly show. */
export const DRAWING_CONTRAST = 3;

/** A shape counts as the ground of a word when it is at least this opaque. */
const SOLID = 0.6;

/** SVG draws a shape or a text without a fill in black. */
const SVG_DEFAULT_FILL = '#000000';

/** A drawing whose words hardly show: its element id and one line for the model. */
export interface DrawingContrastFault {
  id: string;
  line: string;
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface Shape {
  box: Box;
  /** `#rrggbb`, or null when it cannot be judged (a gradient, a colour with alpha). */
  colour: string | null;
}

interface Word {
  text: string;
  /** The fill the word has (its own, else its group's, else SVG's black). */
  fill: string;
  /** The filled shape under it: the last one drawn before it that contains its anchor. */
  under: Shape | undefined;
  /** A transform on the word or a group around it: where it lies cannot be told. */
  isMoved: boolean;
}

/** `#rgb` or `#rrggbb` as `#rrggbb`; anything else is not judged. */
function hexOf(value: string): string | null {
  if (!HEX.test(value)) return null;
  return value.length === 4 ? `#${[...value.slice(1)].map((digit) => digit + digit).join('')}`.toLowerCase() : value.toLowerCase();
}

const numbers = (text: string): number[] => (text.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);

const boxOfPoints = (xs: readonly number[], ys: readonly number[]): Box | null => (xs.length === 0 ? null : { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });

/** The bounding box of a polygon's points; null when they are not pairs. */
function pointsBox(points: string): Box | null {
  const list = numbers(points);
  if (list.length < 4 || list.length % 2 !== 0) return null;
  return boxOfPoints(list.filter((_, index) => index % 2 === 0), list.filter((_, index) => index % 2 === 1));
}

/** Numbers each path command takes. */
const ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

/** The bounding box of the points a path passes through (end points and control points, so never smaller than the path); null when the data cannot be read. */
function pathBox(data: string): Box | null {
  const xs: number[] = [];
  const ys: number[] = [];
  let [x, y, startX, startY] = [0, 0, 0, 0];
  for (const [, command = '', args = ''] of data.matchAll(/([a-z])([^a-z]*)/gi)) {
    const kind = command.toLowerCase();
    const size = ARGS[kind];
    if (size === undefined) return null;
    const isRelative = command === kind;
    if (size === 0) {
      [x, y] = [startX, startY];
      continue;
    }
    const list = numbers(args);
    for (let at = 0; at + size <= list.length; at += size) {
      const group = list.slice(at, at + size);
      const [fromX, fromY] = isRelative ? [x, y] : [0, 0];
      if (kind === 'h') x = (group[0] ?? 0) + fromX;
      else if (kind === 'v') y = (group[0] ?? 0) + fromY;
      else {
        for (let pair = kind === 'a' ? 5 : 0; pair + 1 < size; pair += 2) {
          xs.push((group[pair] ?? 0) + fromX);
          ys.push((group[pair + 1] ?? 0) + fromY);
        }
        x = xs[xs.length - 1] ?? x;
        y = ys[ys.length - 1] ?? y;
        if (kind === 'm' && at === 0) [startX, startY] = [x, y];
      }
      xs.push(x);
      ys.push(y);
    }
  }
  return boxOfPoints(xs, ys);
}

/** The bounding box of a shape part; null for a part that is no filled shape, or one that cannot be read. */
function boxOf(part: DrawingNode): Box | null {
  const a = part.attrs ?? {};
  switch (part.tag) {
    case 'rect':
      return a.width === undefined || a.height === undefined ? null : { x0: a.x ?? 0, y0: a.y ?? 0, x1: (a.x ?? 0) + a.width, y1: (a.y ?? 0) + a.height };
    case 'circle':
      return a.r === undefined ? null : { x0: (a.cx ?? 0) - a.r, y0: (a.cy ?? 0) - a.r, x1: (a.cx ?? 0) + a.r, y1: (a.cy ?? 0) + a.r };
    case 'ellipse':
      return a.rx === undefined || a.ry === undefined ? null : { x0: (a.cx ?? 0) - a.rx, y0: (a.cy ?? 0) - a.ry, x1: (a.cx ?? 0) + a.rx, y1: (a.cy ?? 0) + a.ry };
    case 'polygon':
      return a.points === undefined ? null : pointsBox(a.points);
    case 'path':
      return a.d === undefined ? null : pathBox(a.d);
    default:
      return null;
  }
}

const contains = ({ x0, y0, x1, y1 }: Box, x: number, y: number): boolean => x >= x0 && x <= x1 && y >= y0 && y <= y1;

interface Inherited {
  fill: string | undefined;
  opacity: number;
  isMoved: boolean;
}

/** One walk through the parts in drawn order: the filled shapes so far, and the words, each with the shape under it at that point. */
function walk(parts: readonly DrawingNode[], inherited: Inherited, colour: (fill: string) => string | null, shapes: Shape[], words: Word[]): void {
  for (const part of parts) {
    const a = part.attrs ?? {};
    const fill = a.fill ?? inherited.fill;
    const opacity = inherited.opacity * (a.opacity ?? 1);
    const isMoved = inherited.isMoved || a.transform !== undefined;
    if (part.tag === 'g') {
      walk(part.children ?? [], { fill, opacity, isMoved }, colour, shapes, words);
    } else if (part.tag === 'text') {
      const [x, y] = [a.x ?? 0, a.y ?? 0];
      words.push({ text: part.text ?? '', fill: fill ?? SVG_DEFAULT_FILL, under: [...shapes].reverse().find(({ box }) => contains(box, x, y)), isMoved });
    } else {
      const box = boxOf(part);
      const shapeFill = fill ?? SVG_DEFAULT_FILL;
      // A moved shape lies where its numbers do not say, so it is no ground of any word.
      if (box !== null && shapeFill !== 'none' && opacity * (a.fillOpacity ?? 1) >= SOLID && !isMoved) shapes.push({ box, colour: colour(shapeFill) });
    }
  }
}

/** Whether a drawing stands on the stage: no parent, a group (a tinted box over the stage) or a panel without paper. A panel's paper colour is not known here. */
function standsOnStage(element: Element, elements: readonly Element[]): boolean {
  if (element.parentId === undefined) return true;
  const parent = elements.find((item) => item.id === element.parentId);
  if (!parent || parent.content.kind === 'group') return true;
  const { content, look } = parent;
  return look?.surface === 'none' || ((content.kind === 'card' || content.kind === 'list') && content.surface === 'none');
}

/** A contrast as two decimals, rounded down, so a ratio just under the limit never shows as the limit. */
const shown = (ratio: number): string => (Math.floor(ratio * 100) / 100).toFixed(2);

const quoted = (words: readonly string[]): string => words.map((text) => `"${text}"`).join(', ');

type Case = 'stage' | 'shape';

/**
 * Words in a drawing that hardly show on what is behind them: a WCAG contrast ratio under `DRAWING_CONTRAST`.
 * The ground of a word is the last filled shape of the same drawing drawn before it that contains its anchor `(x, y)`
 * (rect, circle, ellipse, polygon, path by their boxes; fill not `none`, at least 60% opaque); with none under it, the stage.
 * Nothing is repainted: every colour is the one the model wrote, `tone:<role>` (`tone:ink` too) as the project's theme has it.
 * Not judged: a word on a shape whose fill is a gradient, a word moved by a `transform`, a fill that is no plain hex colour or tone,
 * and a word with no shape under it in a drawing on a panel's paper (that colour is not known here).
 * One fault for a drawing, listing its words.
 */
export function drawingContrastFaults(project: Project): DrawingContrastFault[] {
  const stage = hexOf(stageBackground(project)) ?? DEFAULT_BACKGROUND;
  const { elements } = project.story;
  const colour = (fill: string): string | null => {
    const tone = toneOfColour(fill);
    return hexOf(tone ? drawingToneColour(tone, project.theme?.palette, stage) : fill);
  };
  return elements.flatMap((element) => {
    if (element.content.kind !== 'drawing') return [];
    const onStage = standsOnStage(element, elements);
    const [shapes, words]: [Shape[], Word[]] = [[], []];
    walk(element.content.parts, { fill: undefined, opacity: 1, isMoved: false }, colour, shapes, words);
    const bad: Record<Case, string[]> = { stage: [], shape: [] };
    const lowest: Record<Case, number> = { stage: Infinity, shape: Infinity };
    for (const word of words) {
      const ink = word.isMoved ? null : colour(word.fill);
      const ground = word.under ? word.under.colour : onStage ? stage : null;
      if (ink === null || ground === null) continue;
      const ratio = contrastRatio(ink, ground);
      if (ratio >= DRAWING_CONTRAST) continue;
      const where: Case = word.under ? 'shape' : 'stage';
      bad[where].push(word.text);
      lowest[where] = Math.min(lowest[where], ratio);
    }
    const sentences = [
      ...(bad.stage.length > 0 ? [`the words ${quoted(bad.stage)} hardly show on the stage (contrast ${shown(lowest.stage)}); use tone:light or tone:dark, a colour that shows on the stage`] : []),
      ...(bad.shape.length > 0 ? [`the words ${quoted(bad.shape)} hardly show on the shape behind them (contrast ${shown(lowest.shape)}); use a colour that shows on the shape behind them`] : []),
    ];
    return sentences.length === 0 ? [] : [{ id: element.id, line: `${element.id}: in the drawing, ${sentences.join('. ')}` }];
  });
}
