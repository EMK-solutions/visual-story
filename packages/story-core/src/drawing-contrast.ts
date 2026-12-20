import { toneOfColour, type DrawingNode } from './drawing';
import { kindSpec } from './kinds';
import { resolveWorldStates } from './nesting';
import { DEFAULT_BACKGROUND, drawingToneColour, stageBackground, stageLook } from './theme';
import { contrastRatio } from './theme-presets';
import type { Element, Project } from './types';

/** Least WCAG contrast ratio of the words in a drawing against what they stand on. Below it they hardly show. */
export const DRAWING_CONTRAST = 3;

/** A shape that is at least this opaque is a sure ground; below `STAGE_BELOW` it is a tint, and the ground is the stage; in between the ground is uncertain. */
const OPAQUE = 0.95;
const STAGE_BELOW = 0.6;

/** SVG draws a shape or a text without a fill in black. */
const SVG_DEFAULT_FILL = '#000000';

/** The tones of the theme's meanings. A word in one of them is never a fault; it is a warning for the author. */
const MEANING_TONES: ReadonlySet<string> = new Set(['primary', 'accent', 'neutral', 'positive', 'warning', 'negative']);

/** One line about a drawing: its element id and the words for the model (a fault) or the author (a warning). */
export interface DrawingContrastLine {
  id: string;
  line: string;
}

export interface DrawingContrast {
  /** Words that hardly show where the ground is certain: sent back to the model. */
  faults: DrawingContrastLine[];
  /** Words in a tone of the theme's meanings that show less than the limit: for the author's review, never for the model. */
  warnings: DrawingContrastLine[];
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

type Point = readonly [number, number];

/** What a shape covers, to tell whether a point is on it. `exact`: the test is true to the shape; otherwise its box is only a superset. */
interface Cover {
  box: Box;
  contains: (x: number, y: number) => boolean;
  isExact: boolean;
}

interface Shape {
  cover: Cover;
  /** `#rrggbb`, or null when it cannot be judged (a gradient, a colour with alpha). */
  colour: string | null;
  /** Opacity of the shape times its fill's. */
  alpha: number;
  /** A transform on the shape or a group around it: where it lies cannot be told. */
  isMoved: boolean;
}

interface Word {
  text: string;
  /** The fill the word has (its own, else its group's, else SVG's black). */
  fill: string;
  x: number;
  y: number;
  /** The shapes of the drawing drawn before it. */
  shapes: readonly Shape[];
  isMoved: boolean;
}

/** `#rgb` or `#rrggbb` as `#rrggbb`; anything else is not judged. */
function hexOf(value: string): string | null {
  if (!HEX.test(value)) return null;
  return value.length === 4 ? `#${[...value.slice(1)].map((digit) => digit + digit).join('')}`.toLowerCase() : value.toLowerCase();
}

const numbers = (text: string): number[] => (text.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);

const boxOfPoints = (points: readonly Point[]): Box | null =>
  points.length === 0 ? null : { x0: Math.min(...points.map(([x]) => x)), y0: Math.min(...points.map(([, y]) => y)), x1: Math.max(...points.map(([x]) => x)), y1: Math.max(...points.map(([, y]) => y)) };

const inBox = ({ x0, y0, x1, y1 }: Box, x: number, y: number): boolean => x >= x0 && x <= x1 && y >= y0 && y <= y1;

/** Even-odd test of a point against closed outlines. */
function inOutlines(outlines: readonly (readonly Point[])[], x: number, y: number): boolean {
  let inside = false;
  for (const outline of outlines) {
    for (let at = 0, back = outline.length - 1; at < outline.length; back = at++) {
      const [ax, ay] = outline[at] as Point;
      const [bx, by] = outline[back] as Point;
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
  }
  return inside;
}

/** Numbers each path command takes. */
const ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

/**
 * A path as closed outlines when it has straight lines only (`M L H V Z`); otherwise as the box of every point it passes through
 * and its control points, and for an arc widened by its radii, so the box holds the path (the test is then not exact). Null when unreadable.
 */
function pathCover(data: string): Cover | null {
  const outlines: Point[][] = [];
  const spread: Point[] = [];
  let outline: Point[] = [];
  let isStraight = true;
  let [x, y, startX, startY] = [0, 0, 0, 0];
  const end = (): void => {
    if (outline.length > 0) outlines.push(outline);
    outline = [];
  };
  for (const [, command = '', args = ''] of data.matchAll(/([a-z])([^a-z]*)/gi)) {
    const kind = command.toLowerCase();
    const size = ARGS[kind];
    if (size === undefined) return null;
    const isRelative = command === kind;
    if (size === 0) {
      [x, y] = [startX, startY];
      end();
      continue;
    }
    if (kind !== 'm' && kind !== 'l' && kind !== 'h' && kind !== 'v') isStraight = false;
    const list = numbers(args);
    for (let at = 0; at + size <= list.length; at += size) {
      const group = list.slice(at, at + size);
      const [fromX, fromY] = isRelative ? [x, y] : [0, 0];
      if (kind === 'm' && at === 0) end();
      if (kind === 'h') x = (group[0] ?? 0) + fromX;
      else if (kind === 'v') y = (group[0] ?? 0) + fromY;
      else {
        for (let pair = 0; pair + 1 < size; pair += 2) {
          if (kind === 'a' && pair < 5) continue;
          spread.push([(group[pair] ?? 0) + fromX, (group[pair + 1] ?? 0) + fromY]);
        }
        if (kind === 'a') {
          const reach = Math.max(Math.abs(group[0] ?? 0), Math.abs(group[1] ?? 0));
          const endX = (group[5] ?? 0) + fromX;
          const endY = (group[6] ?? 0) + fromY;
          spread.push([endX - reach, endY - reach], [endX + reach, endY + reach], [x - reach, y - reach], [x + reach, y + reach]);
        }
        [x, y] = [(group[size - 2] ?? 0) + fromX, (group[size - 1] ?? 0) + fromY];
        if (kind === 'm' && at === 0) [startX, startY] = [x, y];
      }
      outline.push([x, y]);
      spread.push([x, y]);
    }
  }
  end();
  const box = boxOfPoints(spread);
  if (box === null) return null;
  return isStraight ? { box, contains: (px, py) => inOutlines(outlines, px, py), isExact: true } : { box, contains: (px, py) => inBox(box, px, py), isExact: false };
}

/** What a shape part covers; null for a part that is no shape, or one that cannot be read. */
function coverOf(part: DrawingNode): Cover | null {
  const a = part.attrs ?? {};
  switch (part.tag) {
    case 'rect': {
      if (a.width === undefined || a.height === undefined) return null;
      const box = { x0: a.x ?? 0, y0: a.y ?? 0, x1: (a.x ?? 0) + a.width, y1: (a.y ?? 0) + a.height };
      return { box, contains: (x, y) => inBox(box, x, y), isExact: true };
    }
    case 'circle':
    case 'ellipse': {
      const [rx, ry] = part.tag === 'circle' ? [a.r, a.r] : [a.rx, a.ry];
      if (rx === undefined || ry === undefined || rx <= 0 || ry <= 0) return null;
      const [cx, cy] = [a.cx ?? 0, a.cy ?? 0];
      return { box: { x0: cx - rx, y0: cy - ry, x1: cx + rx, y1: cy + ry }, contains: (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, isExact: true };
    }
    case 'polygon': {
      const list = a.points === undefined ? [] : numbers(a.points);
      if (list.length < 6 || list.length % 2 !== 0) return null;
      const outline: Point[] = list.flatMap((value, index): Point[] => (index % 2 === 0 ? [[value, list[index + 1] ?? 0]] : []));
      const box = boxOfPoints(outline);
      return box === null ? null : { box, contains: (x, y) => inBox(box, x, y) && inOutlines([outline], x, y), isExact: true };
    }
    case 'path':
      return a.d === undefined ? null : pathCover(a.d);
    default:
      return null;
  }
}

interface Inherited {
  fill: string | undefined;
  opacity: number;
  isMoved: boolean;
}

/** One walk through the parts in drawn order: the words, each with the shapes drawn before it. */
function walk(parts: readonly DrawingNode[], inherited: Inherited, colour: (fill: string) => string | null, shapes: Shape[], words: Word[]): void {
  for (const part of parts) {
    const a = part.attrs ?? {};
    const fill = a.fill ?? inherited.fill;
    const opacity = inherited.opacity * (a.opacity ?? 1);
    const isMoved = inherited.isMoved || a.transform !== undefined;
    if (part.tag === 'g') {
      walk(part.children ?? [], { fill, opacity, isMoved }, colour, shapes, words);
    } else if (part.tag === 'text') {
      words.push({ text: (part.text ?? '').trim(), fill: fill ?? SVG_DEFAULT_FILL, x: a.x ?? 0, y: a.y ?? 0, shapes: [...shapes], isMoved });
    } else {
      const cover = coverOf(part);
      const shapeFill = fill ?? SVG_DEFAULT_FILL;
      if (cover !== null && shapeFill !== 'none') shapes.push({ cover, colour: colour(shapeFill), alpha: opacity * (a.fillOpacity ?? 1), isMoved });
    }
  }
}

/** What stands behind a word, inside its drawing: a sure colour, the bare stage (no shape of the drawing there), or nothing sure. */
type Ground = { kind: 'colour'; colour: string } | { kind: 'bare' } | { kind: 'unsure' };

function groundInDrawing(word: Word): Ground {
  for (const shape of [...word.shapes].reverse()) {
    // A tint under 60% is a tint of what lies behind it.
    if (shape.alpha < STAGE_BELOW) continue;
    if (shape.isMoved) return { kind: 'unsure' };
    // A box that only holds the shape may hold the word without the shape doing so: not sure either way.
    if (!shape.cover.isExact) {
      if (inBox(shape.cover.box, word.x, word.y)) return { kind: 'unsure' };
      continue;
    }
    if (!shape.cover.contains(word.x, word.y)) continue;
    return shape.alpha >= OPAQUE && shape.colour !== null ? { kind: 'colour', colour: shape.colour } : { kind: 'unsure' };
  }
  return { kind: 'bare' };
}

interface Seen {
  id: string;
  box: Box;
  isDrawing: boolean;
  /** An element that is no ground of a word on it: words, strokes and tints of the stage. */
  isClear: boolean;
  opacity: number;
}

/** Kinds that draw no background of their own, so a `look.fill` on them paints nothing. */
const BARE_KINDS: ReadonlySet<string> = new Set(['text', 'icon', 'drawing', 'copy', 'legend']);

/** The share of a fill under which a box is a tint of the stage behind it, not a ground of its own. */
const TINT_BELOW = 0.6;

/** A box that only tints the stage: a lane (16%), a group (22% unless its look fills it), or any panel whose `look.fill` is under 60%. The ground of a word on it is still the stage. */
function isTint(element: Element): boolean {
  const { kind } = element.content;
  if (kind === 'lane') return true;
  if (BARE_KINDS.has(kind)) return false;
  const fill = element.look?.fill;
  return fill ? (fill.strength ?? 1) < TINT_BELOW : kind === 'group';
}

/** The elements of a key picture that are in it (not faded out), with their boxes on the frame. */
function seenIn(project: Project, states: Parameters<typeof resolveWorldStates>[1], camera: { x: number; y: number; width: number }): Seen[] {
  const scale = project.frame.designWidth / camera.width;
  const world = resolveWorldStates(project.story.elements, states);
  return project.story.elements.flatMap((element) => {
    const state = world[element.id];
    if (!state || state.opacity < 0.05) return [];
    const [x0, y0] = [(state.x - camera.x) * scale, (state.y - camera.y) * scale];
    const kind = element.content.kind;
    return [{ id: element.id, box: { x0, y0, x1: x0 + state.width * scale, y1: y0 + state.height * scale }, isDrawing: kind === 'drawing', isClear: kind === 'text' || kindSpec(kind).isStroke || isTint(element), opacity: state.opacity }];
  });
}

/** A contrast as two decimals, rounded down, so a ratio just under the limit never shows as the limit. */
const shown = (ratio: number): string => (Math.floor(ratio * 100) / 100).toFixed(2);

const quoted = (words: readonly string[]): string => words.map((text) => `"${text}"`).join(', ');

interface Found {
  /** Words that hardly show, by where, with the lowest contrast. */
  stage: Map<string, number>;
  shape: Map<string, number>;
}

const noted = (found: Map<string, number>, text: string, ratio: number): void => {
  found.set(text, Math.min(found.get(text) ?? Infinity, ratio));
};

/**
 * Words in a drawing that hardly show on what is behind them (a WCAG ratio under `DRAWING_CONTRAST`), judged only where the ground is sure.
 * Sure: a plain shape of the same drawing that contains the word's anchor (rect, circle, ellipse, polygon, path of straight lines; exact
 * containment; opaque, 95% or more; no transform; a plain hex or tone fill), or the bare stage: no shape of the drawing there, and no other element
 * of the key picture (a wider drawing, a plate, a card, the drawing's parent) under that point; a lane, a group or a panel whose fill is under 60% only tints the stage and does not count. A tint of a shape under 60% counts as the stage.
 * Everything else is not judged: transforms, shapes 60 to 95% opaque, gradients, colours with alpha, curves and arcs whose box holds the word,
 * another element beneath. Nothing is repainted: every colour is the one the model wrote.
 * A word in one of the theme's meaning tones (`primary` … `negative`) is a warning for the author, never a fault; every other colour is a fault.
 * One line for a drawing and where its words stand, listing its words once.
 */
export function drawingContrast(project: Project): DrawingContrast {
  const stage = hexOf(stageBackground(project)) ?? DEFAULT_BACKGROUND;
  const advice = stageLook(project) === 'dark' ? 'tone:light' : 'tone:dark';
  const colour = (fill: string): string | null => {
    const tone = toneOfColour(fill);
    return hexOf(tone ? drawingToneColour(tone, project.theme?.palette, stage) : fill);
  };
  const { frame, story } = project;
  const whole = { x: 0, y: 0, width: frame.designWidth };
  const found = new Map<string, { faults: Found; warnings: Map<string, Found> }>();
  for (const snapshot of story.snapshots.filter((still) => (still.kind ?? 'key') === 'key')) {
    const seen = seenIn(project, snapshot.states, snapshot.camera ?? whole);
    for (const drawing of seen) {
      const element = story.elements.find((item) => item.id === drawing.id);
      if (!drawing.isDrawing || element?.content.kind !== 'drawing' || drawing.opacity < 0.5) continue;
      const { content } = element;
      const [shapes, words]: [Shape[], Word[]] = [[], []];
      walk(content.parts, { fill: undefined, opacity: 1, isMoved: false }, colour, shapes, words);
      const width = drawing.box.x1 - drawing.box.x0;
      const height = drawing.box.y1 - drawing.box.y0;
      const scale = Math.min(width / content.width, height / content.height);
      const [offsetX, offsetY] = [drawing.box.x0 + (width - content.width * scale) / 2, drawing.box.y0 + (height - content.height * scale) / 2];
      for (const word of words) {
        const ink = word.isMoved || word.text === '' ? null : colour(word.fill);
        if (ink === null) continue;
        const inside = groundInDrawing(word);
        const [px, py] = [offsetX + word.x * scale, offsetY + word.y * scale];
        const isBeneath = seen.some((other) => other.id !== drawing.id && !other.isClear && inBox(other.box, px, py));
        const ground = inside.kind === 'colour' ? inside.colour : inside.kind === 'bare' && !isBeneath ? stage : null;
        if (ground === null) continue;
        const ratio = contrastRatio(ink, ground);
        if (ratio >= DRAWING_CONTRAST) continue;
        const entry = found.get(drawing.id) ?? { faults: { stage: new Map(), shape: new Map() }, warnings: new Map<string, Found>() };
        found.set(drawing.id, entry);
        const tone = toneOfColour(word.fill);
        const into = tone !== null && MEANING_TONES.has(tone) ? (entry.warnings.get(tone) ?? entry.warnings.set(tone, { stage: new Map(), shape: new Map() }).get(tone)) : entry.faults;
        noted(inside.kind === 'colour' ? (into as Found).shape : (into as Found).stage, word.text, ratio);
      }
    }
  }
  const lowest = (words: Map<string, number>): string => shown(Math.min(...words.values()));
  const result: DrawingContrast = { faults: [], warnings: [] };
  for (const [id, { faults, warnings }] of found) {
    const sentences = [
      ...(faults.stage.size > 0 ? [`the words ${quoted([...faults.stage.keys()])} hardly show on the stage (contrast ${lowest(faults.stage)}); use ${advice}, or another colour that shows on the stage`] : []),
      ...(faults.shape.size > 0 ? [`the words ${quoted([...faults.shape.keys()])} hardly show on the shape behind them (contrast ${lowest(faults.shape)}); use a colour that shows on the shape behind them`] : []),
    ];
    if (sentences.length > 0) result.faults.push({ id, line: `${id}: in the drawing, ${sentences.join('. ')}` });
    for (const [tone, where] of warnings) {
      for (const [place, words] of [['the stage', where.stage], ['the shape behind them', where.shape]] as const) {
        if (words.size > 0) result.warnings.push({ id, line: `${id}: the words ${quoted([...words.keys()])} in tone:${tone} show at contrast ${lowest(words)} on ${place}` });
      }
    }
  }
  return result;
}
