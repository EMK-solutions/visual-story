import { toneOfColour } from './drawing';
import { boxOf, hasPoint, isPainted, itemsOf, SOLID, type Item } from './drawing-paint';
import { kindSpec } from './kinds';
import { resolveWorldStates } from './nesting';
import { drawingToneColour, stageBackground, stageLook } from './theme';
import { COLOUR_TONES, contrastRatio } from './theme-presets';
import type { Element, ElementState, Project } from './types';

/** Least WCAG contrast ratio of the words in a drawing against what they stand on. Below it they hardly show. */
export const DRAWING_CONTRAST = 3;

/** One line about a drawing: its element id and the words for the model (a fault) or the author (a warning). */
export interface DrawingContrastLine {
  id: string;
  line: string;
}

export interface DrawingContrast {
  /** Words that hardly show where the ground is sure: sent back to the model. */
  faults: DrawingContrastLine[];
  /** Words in a tone of the theme's meanings that show less than the limit: for the author's review, never for the model. */
  warnings: DrawingContrastLine[];
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** `#rgb` or `#rrggbb` as `#rrggbb`; anything else is not judged. */
function hexOf(value: string): string | null {
  if (!HEX.test(value)) return null;
  return value.length === 4 ? `#${[...value.slice(1)].map((digit) => digit + digit).join('')}`.toLowerCase() : value.toLowerCase();
}

/** `top` laid over `below` at `alpha`, as the screen does it (per channel, in sRGB: CSS `color-mix(… transparent)`). */
function blend(top: string, below: string, alpha: number): string {
  const channel = (hex: string, at: number): number => parseInt(hex.slice(1 + at * 2, 3 + at * 2), 16);
  return `#${[0, 1, 2].map((at) => Math.round(alpha * channel(top, at) + (1 - alpha) * channel(below, at)).toString(16).padStart(2, '0')).join('')}`;
}

// ---------------------------------------------------------------- behind the drawing

type Role = 'clear' | 'tint' | 'beneath';

/** An element of a key picture seen from the drawing: its box on the frame and what it does to the ground behind a drawing. */
interface Seen {
  id: string;
  box: { x0: number; y0: number; x1: number; y1: number };
  opacity: number;
  /** Fully drawn: its `draw` is 1 or absent. */
  isDrawn: boolean;
  /** `clear`: words, strokes, a group without paper: no ground. `tint`: a flat colour at a share over the stage (null when that colour is not a plain hex). `beneath`: anything else (paper, a drawing, an icon, a chip): the ground is not sure. */
  role: Role;
  tint: { colour: string; alpha: number } | null;
}

/** What Stage draws for a lane (`rgba(148, 163, 184, 0.16)`) and for a group with paper and no look of its own (its tone at 22%). */
const LANE_TINT = { colour: '#94a3b8', alpha: 0.16 };
const GROUP_TINT = 0.22;

/** Kinds that draw no background of their own, or one that is not a flat tint. */
const NO_TINT: readonly string[] = ['icon', 'copy', 'legend', 'drawing', 'chip', 'map', 'map-region', 'marker'];

/** Whether the element draws no paper (Stage: `isSurfaceless`). */
const isSurfaceless = ({ content, look }: Element): boolean => look?.surface === 'none' || ((content.kind === 'card' || content.kind === 'list') && content.surface === 'none');

/** What an element does to the ground, as Stage draws it (`paperLook`: a group and a plate always take their `look.fill`; a lane and a chip never; a group without paper and without a fill is transparent). */
function roleOf(element: Element, project: Project, opacity: number): Pick<Seen, 'role' | 'tint'> {
  const { kind } = element.content;
  const [palette, stage] = [project.theme?.palette, stageBackground(project)];
  const toned = (tone: string | undefined, alpha: number): Pick<Seen, 'role' | 'tint'> => {
    const colour = tone === undefined ? null : hexOf(drawingToneColour(tone as Parameters<typeof drawingToneColour>[0], palette, stage));
    return { role: 'tint', tint: colour === null ? null : { colour, alpha } };
  };
  if (kind === 'text' || kindSpec(kind).isStroke) return { role: 'clear', tint: null };
  if (opacity < SOLID) return { role: 'beneath', tint: null };
  if (kind === 'lane') return { role: 'tint', tint: LANE_TINT };
  const fill = kind === 'group' || kind === 'plate' || !(NO_TINT.includes(kind) || isSurfaceless(element)) ? element.look?.fill : undefined;
  if (fill) return toned(fill.tone ?? element.tone, Math.round((fill.strength ?? 1) * 100) / 100);
  if (kind !== 'group') return { role: 'beneath', tint: null };
  return isSurfaceless(element) ? { role: 'clear', tint: null } : toned(element.tone, GROUP_TINT);
}

/** The elements of a key picture that are in it (not faded out), with their boxes on the frame. */
function seenIn(project: Project, states: Readonly<Record<string, ElementState>>, camera: { x: number; y: number; width: number }): Seen[] {
  const scale = project.frame.designWidth / camera.width;
  const world = resolveWorldStates(project.story.elements, states);
  return project.story.elements.flatMap((element) => {
    const state = world[element.id];
    if (!state || state.opacity < 0.05) return [];
    const [x0, y0] = [(state.x - camera.x) * scale, (state.y - camera.y) * scale];
    const box = { x0, y0, x1: x0 + state.width * scale, y1: y0 + state.height * scale };
    return [{ id: element.id, box, opacity: state.opacity, isDrawn: (state.draw ?? 1) >= 1, ...roleOf(element, project, state.opacity) }];
  });
}

/** What is behind the drawing at a point of the frame: the stage, one tint of it, or null (paper, another drawing, an icon, two tints, a colour that is not plain: not sure). */
function pictureGround(others: readonly Seen[], x: number, y: number, stage: string): string | null {
  const here = others.filter(({ role, box }) => role !== 'clear' && hasPoint(box, x, y));
  if (here.length === 0) return stage;
  const [only] = here;
  return here.length === 1 && only?.role === 'tint' && only.tint ? blend(only.tint.colour, stage, only.tint.alpha) : null;
}

// ---------------------------------------------------------------- inside the drawing

/**
 * The colour a word stands on inside its drawing, from the parts drawn: `shape` when the last part drawn under its anchor is a plain solid rect, circle or ellipse
 * (the anchor well inside it, its stroke width and rounded corners kept off), `bare` when no part paints there, null when anything else may: a curve, an arc, a transform, a stroke,
 * a fade, a gradient, a part drawn over the word. Every box is only ever too large, so what is not sure is skipped.
 */
function insideGround(items: readonly Item[], at: number, colour: (fill: string) => string | null): { kind: 'shape'; colour: string } | { kind: 'bare' } | null {
  const word = items[at];
  const [x, y] = [word?.node.attrs?.x ?? 0, word?.node.attrs?.y ?? 0];
  const covering = items.flatMap((item, index) => (isPainted(item) && hasPoint(boxOf(item), x, y) ? [index] : []));
  if (covering.length === 0) return { kind: 'bare' };
  const last = covering[covering.length - 1];
  const shape = last === undefined || last > at ? undefined : items[last];
  const solid = shape?.node.tag === 'rect' || shape?.node.tag === 'circle' || shape?.node.tag === 'ellipse';
  if (!shape || !solid || shape.isMoved || shape.isFaded || shape.alpha < SOLID || shape.fill === 'none') return null;
  const ground = colour(shape.fill);
  return ground !== null && isWellInside(shape, x, y) ? { kind: 'shape', colour: ground } : null;
}

/** Whether an anchor lies inside a rect, circle or ellipse by more than its stroke, and further from its corners than its rounding. */
function isWellInside({ node, stroke, strokeWidth }: Item, x: number, y: number): boolean {
  const a = node.attrs ?? {};
  const margin = stroke === undefined ? 0 : strokeWidth;
  if (node.tag === 'rect') {
    const round = Math.max(a.rx ?? 0, a.ry ?? 0) + margin;
    return a.width !== undefined && a.height !== undefined && x >= (a.x ?? 0) + round && x <= (a.x ?? 0) + a.width - round && y >= (a.y ?? 0) + round && y <= (a.y ?? 0) + a.height - round;
  }
  const [rx, ry] = node.tag === 'circle' ? [a.r, a.r] : [a.rx, a.ry];
  if (rx === undefined || ry === undefined || rx - margin <= 0 || ry - margin <= 0) return false;
  return ((x - (a.cx ?? 0)) / (rx - margin)) ** 2 + ((y - (a.cy ?? 0)) / (ry - margin)) ** 2 <= 1;
}

/** Whether a text part may be judged at all: plain fill, no stroke, not moved, no fade of its own or its groups. */
const isJudgeable = (item: Item): boolean => item.node.tag === 'text' && item.stroke === undefined && !item.isMoved && !item.isFaded && item.alpha >= SOLID && (item.node.text ?? '').trim() !== '';

// ---------------------------------------------------------------- the faults

interface Judged {
  /** `tone:<role>` of the word's fill, or null for a hex colour. */
  tone: string | null;
  isOnShape: boolean;
  text: string;
  ratio: number;
}

/** The words of one drawing in one picture that hardly show, where the ground is sure. */
function judgeDrawing(project: Project, element: Element, seen: Seen, others: readonly Seen[], colour: (fill: string) => string | null): Judged[] {
  if (element.content.kind !== 'drawing') return [];
  const { content } = element;
  const stage = hexOf(stageBackground(project));
  const items = itemsOf(content.parts);
  const [width, height] = [seen.box.x1 - seen.box.x0, seen.box.y1 - seen.box.y0];
  const scale = Math.min(width / content.width, height / content.height);
  const [offsetX, offsetY] = [seen.box.x0 + (width - content.width * scale) / 2, seen.box.y0 + (height - content.height * scale) / 2];
  return items.flatMap((word, at): Judged[] => {
    const ink = isJudgeable(word) ? colour(word.fill) : null;
    const [x, y] = [offsetX + (word.node.attrs?.x ?? 0) * scale, offsetY + (word.node.attrs?.y ?? 0) * scale];
    // Words outside the camera's frame are not seen.
    if (ink === null || stage === null || x < 0 || y < 0 || x > project.frame.designWidth || y > project.frame.designHeight) return [];
    const inside = insideGround(items, at, colour);
    const ground = inside?.kind === 'shape' ? inside.colour : inside?.kind === 'bare' ? pictureGround(others, x, y, stage) : null;
    if (ground === null) return [];
    const ratio = contrastRatio(ink, ground);
    return ratio >= DRAWING_CONTRAST ? [] : [{ tone: toneOfColour(word.fill), isOnShape: inside?.kind === 'shape', text: (word.node.text ?? '').trim(), ratio }];
  });
}

const shown = (ratio: number): string => (Math.floor(ratio * 100) / 100).toFixed(2);
const quoted = (words: readonly string[]): string => words.map((text) => `"${text}"`).join(', ');

/** Where a word stands, with its lowest contrast per word. */
type Found = Map<string, number>;

const lowest = (words: Found): string => shown(Math.min(...words.values()));

interface Collected {
  faults: Record<'stage' | 'shape', Found>;
  warnings: Map<string, Record<'stage' | 'shape', Found>>;
}

const emptyFound = (): Record<'stage' | 'shape', Found> => ({ stage: new Map(), shape: new Map() });

function collect(into: Collected, judged: Judged[]): void {
  for (const { tone, isOnShape, text, ratio } of judged) {
    const isMeaning = tone !== null && (COLOUR_TONES as readonly string[]).includes(tone);
    const where = isMeaning ? (into.warnings.get(tone) ?? into.warnings.set(tone, emptyFound()).get(tone)) : into.faults;
    const found = where?.[isOnShape ? 'shape' : 'stage'];
    found?.set(text, Math.min(found.get(text) ?? Infinity, ratio));
  }
}

/** The lines of one drawing: one fault line listing its words once, and one warning line per tone and place. */
function linesOf(id: string, { faults, warnings }: Collected, advice: string): DrawingContrast {
  const sentences = [
    ...(faults.stage.size > 0 ? [`the words ${quoted([...faults.stage.keys()])} hardly show on the stage (contrast ${lowest(faults.stage)}); use ${advice}, or another colour that shows on the stage`] : []),
    ...(faults.shape.size > 0 ? [`the words ${quoted([...faults.shape.keys()])} hardly show on the shape behind them (contrast ${lowest(faults.shape)}); use a colour that shows on the shape behind them`] : []),
  ];
  const result: DrawingContrast = { faults: sentences.length > 0 ? [{ id, line: `${id}: in the drawing, ${sentences.join('. ')}` }] : [], warnings: [] };
  for (const [tone, where] of warnings) {
    for (const [place, words] of [['the stage', where.stage], ['the shape behind them', where.shape]] as const) {
      if (words.size > 0) result.warnings.push({ id, line: `${id}: the words ${quoted([...words.keys()])} in tone:${tone} show at contrast ${lowest(words)} on ${place}` });
    }
  }
  return result;
}

/**
 * Words in a drawing that hardly show on what is behind them (a WCAG ratio under `DRAWING_CONTRAST`). A whitelist of sure grounds: a word is judged only when
 * the word is plain (a hex or tone fill, no stroke, no transform, no fade, inside the frame, the drawing fully drawn and opaque), and its ground is one of
 * (shape) the last part of the drawing under its anchor, if that is a plain solid rect, circle or ellipse that holds the anchor well inside; or
 * (bare) no part of the drawing may paint there (every box is widened and anything that cannot be placed is everywhere), and what is behind the drawing is the stage or one flat tint of it as Stage draws it.
 * Everything else is skipped: curves and arcs, strokes, translucent groups, gradients, transforms, paper, another drawing or an icon behind, two tints, a colour that is not plain hex.
 * Nothing is repainted. A word in one of the theme's meaning tones is a warning for the author, never a fault; every other colour is a fault.
 */
export function drawingContrast(project: Project): DrawingContrast {
  const stage = hexOf(stageBackground(project)) ?? '';
  const colour = (fill: string): string | null => {
    const tone = toneOfColour(fill);
    return hexOf(tone ? drawingToneColour(tone, project.theme?.palette, stage) : fill);
  };
  const collected = new Map<string, Collected>();
  for (const snapshot of project.story.snapshots.filter((still) => (still.kind ?? 'key') === 'key')) {
    const seen = seenIn(project, snapshot.states, snapshot.camera ?? { x: 0, y: 0, width: project.frame.designWidth });
    for (const drawing of seen.filter((item) => item.opacity >= SOLID && item.isDrawn)) {
      const element = project.story.elements.find((item) => item.id === drawing.id);
      if (element?.content.kind !== 'drawing') continue;
      const into = collected.get(element.id) ?? { faults: emptyFound(), warnings: new Map() };
      collected.set(element.id, into);
      collect(into, judgeDrawing(project, element, drawing, seen.filter((other) => other.id !== drawing.id), colour));
    }
  }
  const result: DrawingContrast = { faults: [], warnings: [] };
  const advice = stageLook(project) === 'dark' ? 'tone:light' : 'tone:dark';
  for (const [id, found] of collected) {
    const lines = linesOf(id, found, advice);
    result.faults.push(...lines.faults);
    result.warnings.push(...lines.warnings);
  }
  return result;
}
