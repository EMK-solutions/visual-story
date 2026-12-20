import { toneOfColour, type DrawingNode } from './drawing';
import { coverOf, type Cover } from './drawing-cover';
import { kindSpec } from './kinds';
import { resolveWorldStates } from './nesting';
import { DEFAULT_BACKGROUND, drawingToneColour, stageBackground, stageLook } from './theme';
import { COLOUR_TONES, contrastRatio } from './theme-presets';
import type { Element, ElementState, Project } from './types';

/** Least WCAG contrast ratio of the words in a drawing against what they stand on. Below it they hardly show. */
export const DRAWING_CONTRAST = 3;

/** A shape at least this opaque hides what is under it, and one under `INVISIBLE` hides nothing. */
const OPAQUE = 0.98;
const INVISIBLE = 0.02;

/** SVG draws a shape or a text without a fill in black. */
const SVG_DEFAULT_FILL = '#000000';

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

/** `top` laid over `below` at `alpha`, as the screen does it (per channel, in sRGB: SVG `fill-opacity` and CSS `color-mix(… transparent)` both). */
function blend(top: string, below: string, alpha: number): string {
  const channel = (hex: string, at: number): number => parseInt(hex.slice(1 + at * 2, 3 + at * 2), 16);
  return `#${[0, 1, 2].map((at) => Math.round(alpha * channel(top, at) + (1 - alpha) * channel(below, at)).toString(16).padStart(2, '0')).join('')}`;
}

// ---------------------------------------------------------------- inside the drawing

interface Shape {
  cover: Cover;
  /** `#rrggbb`, or null when it cannot be judged (a gradient, a colour with alpha). */
  colour: string | null;
  /** Opacity of the shape times its fill's, with its groups'. */
  alpha: number;
  /** A transform on the shape or a group around it: where it lies cannot be told. */
  isMoved: boolean;
}

interface Word {
  text: string;
  fill: string;
  alpha: number;
  x: number;
  y: number;
  /** The shapes of the drawing drawn before it. */
  shapes: readonly Shape[];
}

interface Inherited {
  fill: string | undefined;
  fillOpacity: number;
  opacity: number;
  isMoved: boolean;
}

/** One walk through the parts in drawn order: the words, each with the shapes drawn before it. A word that is moved or has a stroke is not judged and not listed. */
function walk(parts: readonly DrawingNode[], inherited: Inherited, colour: (fill: string) => string | null, shapes: Shape[], words: Word[]): void {
  for (const part of parts) {
    const a = part.attrs ?? {};
    const own: Inherited = { fill: a.fill ?? inherited.fill, fillOpacity: a.fillOpacity ?? inherited.fillOpacity, opacity: inherited.opacity * (a.opacity ?? 1), isMoved: inherited.isMoved || a.transform !== undefined };
    const alpha = own.opacity * own.fillOpacity;
    if (part.tag === 'g') walk(part.children ?? [], own, colour, shapes, words);
    else if (part.tag === 'text') {
      const isStroked = a.stroke !== undefined && a.stroke !== 'none';
      if (!own.isMoved && !isStroked) words.push({ text: (part.text ?? '').trim(), fill: own.fill ?? SVG_DEFAULT_FILL, alpha, x: a.x ?? 0, y: a.y ?? 0, shapes: [...shapes] });
    } else {
      const cover = coverOf(part);
      const fill = own.fill ?? SVG_DEFAULT_FILL;
      if (cover !== null && fill !== 'none') shapes.push({ cover, colour: colour(fill), alpha, isMoved: own.isMoved });
    }
  }
}

/**
 * The colour behind a word once the shapes of its drawing are laid over `start` (what is behind the drawing), in drawn order.
 * Null when it is not sure: a shape that may or may not lie there, a moved one, one whose colour is not plain, or a tint over a ground that is not known.
 */
function groundOf(word: Word, start: string | null): string | null {
  let ground = start;
  for (const shape of word.shapes) {
    if (shape.alpha < INVISIBLE) continue;
    if (shape.isMoved) return null;
    const hit = shape.cover(word.x, word.y);
    if (hit === 'out') continue;
    if (hit === 'maybe' || shape.colour === null) return null;
    if (shape.alpha >= OPAQUE) ground = shape.colour;
    else if (ground === null) return null;
    else ground = blend(shape.colour, ground, shape.alpha);
  }
  return ground;
}

// ---------------------------------------------------------------- behind the drawing

type Role = 'clear' | 'tint' | 'beneath';

/** An element of a key picture seen from the drawing: its box on the frame and what it does to the ground behind a drawing. */
interface Seen {
  id: string;
  box: { x0: number; y0: number; x1: number; y1: number };
  opacity: number;
  /** `clear`: words and strokes, no ground. `tint`: a flat colour at a share over the stage, `tint` null when that colour is not known. `beneath`: anything else (paper, a drawing, an icon, a chip): the ground is not sure. */
  role: Role;
  tint: { colour: string; alpha: number } | null;
}

const inBox = (box: Seen['box'], x: number, y: number): boolean => x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1;

/** The share of a lane's fill (Stage draws `rgba(148, 163, 184, 0.16)`) and of a group's tinted box without a look of its own. */
const LANE_TINT = { colour: '#94a3b8', alpha: 0.16 };
const GROUP_TINT = 0.22;

/** Whether the element draws no paper (Stage: `isSurfaceless`). */
const isSurfaceless = ({ content, look }: Element): boolean => look?.surface === 'none' || ((content.kind === 'card' || content.kind === 'list') && content.surface === 'none');

/** What an element does to the ground, as Stage draws it (`paperLook`: a group and a plate always take their `look.fill`; a lane and a chip never; texts, icons and copy have no paper). */
function roleOf(element: Element, project: Project, opacity: number): Pick<Seen, 'role' | 'tint'> {
  const { kind } = element.content;
  const palette = project.theme?.palette;
  const stage = stageBackground(project);
  if (kind === 'text' || kindSpec(kind).isStroke) return { role: 'clear', tint: null };
  if (opacity < 0.95) return { role: 'beneath', tint: null };
  if (kind === 'lane') return { role: 'tint', tint: LANE_TINT };
  const takesFill = kind === 'group' || kind === 'plate' || !(['icon', 'copy', 'legend', 'drawing', 'chip', 'map', 'map-region', 'marker'].includes(kind) || isSurfaceless(element));
  const fill = takesFill ? element.look?.fill : undefined;
  const tone = fill ? (fill.tone ?? element.tone) : kind === 'group' ? element.tone : undefined;
  if (!fill && kind !== 'group') return { role: 'beneath', tint: null };
  return { role: 'tint', tint: tone ? { colour: hexOf(drawingToneColour(tone, palette, stage)) ?? stage, alpha: fill ? Math.round((fill.strength ?? 1) * 100) / 100 : GROUP_TINT } : null };
}

/** The elements of a key picture that are in it (not faded out), with their boxes on the frame. */
function seenIn(project: Project, states: Readonly<Record<string, ElementState>>, camera: { x: number; y: number; width: number }): Seen[] {
  const scale = project.frame.designWidth / camera.width;
  const world = resolveWorldStates(project.story.elements, states);
  return project.story.elements.flatMap((element) => {
    const state = world[element.id];
    if (!state || state.opacity < 0.05) return [];
    const [x0, y0] = [(state.x - camera.x) * scale, (state.y - camera.y) * scale];
    return [{ id: element.id, box: { x0, y0, x1: x0 + state.width * scale, y1: y0 + state.height * scale }, opacity: state.opacity, ...roleOf(element, project, state.opacity) }];
  });
}

/** What is behind the drawing at a point of the frame: the stage, a tint of it, or null (paper, another drawing, an icon, two tints: not sure). */
function pictureGround(others: readonly Seen[], x: number, y: number, stage: string): string | null {
  const here = others.filter((other) => other.role !== 'clear' && inBox(other.box, x, y));
  if (here.length === 0) return stage;
  const [tint] = here;
  return here.length === 1 && tint?.role === 'tint' && tint.tint ? blend(tint.tint.colour, stage, tint.tint.alpha) : null;
}

// ---------------------------------------------------------------- the faults

/** Where a word stands, with its lowest contrast per word. */
type Found = Map<string, number>;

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
  const stage = hexOf(stageBackground(project)) ?? DEFAULT_BACKGROUND;
  const [shapes, words]: [Shape[], Word[]] = [[], []];
  walk(content.parts, { fill: undefined, fillOpacity: 1, opacity: 1, isMoved: false }, colour, shapes, words);
  const [width, height] = [seen.box.x1 - seen.box.x0, seen.box.y1 - seen.box.y0];
  const scale = Math.min(width / content.width, height / content.height);
  const [offsetX, offsetY] = [seen.box.x0 + (width - content.width * scale) / 2, seen.box.y0 + (height - content.height * scale) / 2];
  return words.flatMap((word): Judged[] => {
    const [x, y] = [offsetX + word.x * scale, offsetY + word.y * scale];
    const ink = word.text === '' ? null : colour(word.fill);
    // Words outside the camera's frame are not seen.
    if (ink === null || x < 0 || y < 0 || x > project.frame.designWidth || y > project.frame.designHeight) return [];
    const ground = groundOf(word, pictureGround(others, x, y, stage));
    if (ground === null) return [];
    const ratio = contrastRatio(blend(ink, ground, word.alpha), ground);
    return ratio >= DRAWING_CONTRAST ? [] : [{ tone: toneOfColour(word.fill), isOnShape: word.shapes.some((shape) => shape.cover(word.x, word.y) === 'in' && shape.alpha >= INVISIBLE), text: word.text, ratio }];
  });
}

const shown = (ratio: number): string => (Math.floor(ratio * 100) / 100).toFixed(2);
const quoted = (words: readonly string[]): string => words.map((text) => `"${text}"`).join(', ');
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
 * Words in a drawing that hardly show on what is behind them (a WCAG ratio under `DRAWING_CONTRAST`), judged only where the ground is sure, in every key picture that shows the drawing.
 * The ground is computed, not guessed: what lies behind the drawing (the bare stage, or one flat tint of it as Stage draws it: a lane, a group or a panel with a `look.fill`),
 * then the shapes of the drawing under the word laid over it in drawn order, each blended at its opacity. A word is not judged, and nothing is faulted, when the ground is not sure:
 * paper, another drawing, an icon or two tints behind the drawing; a transform; a gradient or a colour with alpha; a curve, an arc, a rounded corner or a path that cannot be read
 * that may lie under the word; a word with a stroke; a word outside the frame.
 * Nothing is repainted: every colour is the one the model wrote. A word in one of the theme's meaning tones is a warning for the author, never a fault; every other colour is a fault.
 */
export function drawingContrast(project: Project): DrawingContrast {
  const advice = stageLook(project) === 'dark' ? 'tone:light' : 'tone:dark';
  const stage = hexOf(stageBackground(project)) ?? DEFAULT_BACKGROUND;
  const colour = (fill: string): string | null => {
    const tone = toneOfColour(fill);
    return hexOf(tone ? drawingToneColour(tone, project.theme?.palette, stage) : fill);
  };
  const collected = new Map<string, Collected>();
  for (const snapshot of project.story.snapshots.filter((still) => (still.kind ?? 'key') === 'key')) {
    const seen = seenIn(project, snapshot.states, snapshot.camera ?? { x: 0, y: 0, width: project.frame.designWidth });
    for (const drawing of seen.filter((item) => item.opacity >= 0.95)) {
      const element = project.story.elements.find((item) => item.id === drawing.id);
      if (element?.content.kind !== 'drawing') continue;
      const into = collected.get(element.id) ?? { faults: emptyFound(), warnings: new Map() };
      collected.set(element.id, into);
      collect(into, judgeDrawing(project, element, drawing, seen.filter((other) => other.id !== drawing.id), colour));
    }
  }
  const result: DrawingContrast = { faults: [], warnings: [] };
  for (const [id, found] of collected) {
    const lines = linesOf(id, found, advice);
    result.faults.push(...lines.faults);
    result.warnings.push(...lines.warnings);
  }
  return result;
}
