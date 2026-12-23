import { toneOfColour } from './drawing';
import { boxOf, isPainted, itemsOf, lettersBox, overlaps, SOLID, type Item } from './drawing-paint';
import { resolveWorldStates } from './nesting';
import { drawingToneColour, stageBackground, stageLook } from './theme';
import { COLOUR_TONES, contrastRatio } from './theme-presets';
import { isSpeakerOnly } from './staging/types';
import { viewOf } from './staging/viewport';
import type { Element, ElementState, Project, ViewBox } from './types';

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

// ---------------------------------------------------------------- where the words are

type Rect = { x0: number; y0: number; x1: number; y1: number };

/** Room around every other element that its shadow or glow may take. */
const SHADOW = 40;

/** Where a drawing stands in a picture and where it rests: Stage lays it out in the resting box (meet), then stretches that to the picture's box. */
interface Placement {
  /** The size of the picture's viewport. */
  viewport: ViewBox;
  /** A point of the drawing in the viewport. */
  at: (x: number, y: number) => [number, number];
  /** Boxes of the other elements, grown by `SHADOW`, in the viewport. */
  others: Rect[];
}

/** The state a drawing first rests in: the first picture where it shows. A map in the story moves the rest, so then nothing is judged. */
function restOf(project: Project, id: string): ElementState | null {
  if (project.story.elements.some(({ content }) => content.kind === 'map')) return null;
  for (const snapshot of project.story.snapshots) {
    const state = resolveWorldStates(project.story.elements, snapshot.states)[id];
    if (state && state.opacity > 0.001 && state.width > 0 && state.height > 0) return state;
  }
  return null;
}

/** The placement of a fully drawn, opaque drawing in a key picture; null when it is not (yet) there. */
function placeIn(project: Project, snapshot: Project['story']['snapshots'][number], element: Element, rest: ElementState): Placement | null {
  const { content } = element;
  const world = resolveWorldStates(project.story.elements, snapshot.states);
  const state = world[element.id];
  if (content.kind !== 'drawing' || !state || state.opacity < SOLID || (state.draw ?? 1) < 1 || state.width <= 0 || state.height <= 0) return null;
  const { viewport, camera } = viewOf(project, snapshot);
  const scale = viewport.width / camera.width;
  const meet = Math.min(rest.width / content.width, rest.height / content.height);
  const [originX, originY] = [rest.x + (rest.width - content.width * meet) / 2, rest.y + (rest.height - content.height * meet) / 2];
  const at = (x: number, y: number): [number, number] => [
    (state.x + state.width / 2 + (originX + x * meet - (rest.x + rest.width / 2)) * (state.width / rest.width) - camera.x) * scale,
    (state.y + state.height / 2 + (originY + y * meet - (rest.y + rest.height / 2)) * (state.height / rest.height) - camera.y) * scale,
  ];
  const others = project.story.elements.flatMap(({ id }): Rect[] => {
    const other = world[id];
    if (id === element.id || !other || other.opacity < 0.01) return [];
    const [x0, y0] = [(other.x - camera.x) * scale - SHADOW, (other.y - camera.y) * scale - SHADOW];
    return [{ x0, y0, x1: x0 + other.width * scale + 2 * SHADOW, y1: y0 + other.height * scale + 2 * SHADOW }];
  });
  return { viewport, at, others };
}

// ---------------------------------------------------------------- inside the drawing

/** Whether a text part may be judged at all: plain fill, no stroke, not moved, no fade of its own or its groups. */
const isJudgeable = (item: Item): boolean => item.node.tag === 'text' && item.stroke === undefined && !item.isMoved && !item.isFaded && item.alpha >= SOLID && (item.node.text ?? '').trim() !== '';

/** Whether the letters of a word keep clear of every other part of the drawing (words included; a part drawn after it counts too) and lie on the bare stage: no other element under them. */
function isOnBareStage(items: readonly Item[], at: number, placement: Placement): boolean {
  const word = items[at];
  if (!word) return false;
  const letters = lettersBox(word);
  if (items.some((item, index) => index !== at && isPainted(item) && overlaps(boxOf(item), letters))) return false;
  const [[x0, y0], [x1, y1]] = [placement.at(letters.x0, letters.y0), placement.at(letters.x1, letters.y1)];
  const seen = { x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1) };
  const isInside = seen.x0 >= 0 && seen.y0 >= 0 && seen.x1 <= placement.viewport.width && seen.y1 <= placement.viewport.height;
  return isInside && !placement.others.some((other) => overlaps(other, seen));
}

// ---------------------------------------------------------------- the faults

interface Judged {
  /** `tone:<role>` of the word's fill, or null for a hex colour. */
  tone: string | null;
  text: string;
  ratio: number;
}

/** The words of one drawing in one picture that hardly show on the bare stage. */
function judgeDrawing(project: Project, element: Element, placement: Placement, colour: (fill: string) => string | null): Judged[] {
  if (element.content.kind !== 'drawing') return [];
  const stage = hexOf(stageBackground(project));
  const items = itemsOf(element.content.parts);
  return items.flatMap((word, at): Judged[] => {
    const ink = isJudgeable(word) ? colour(word.fill) : null;
    if (ink === null || stage === null || !isOnBareStage(items, at, placement)) return [];
    const ratio = contrastRatio(ink, stage);
    return ratio >= DRAWING_CONTRAST ? [] : [{ tone: toneOfColour(word.fill), text: (word.node.text ?? '').trim(), ratio }];
  });
}

const shown = (ratio: number): string => (Math.floor(ratio * 100) / 100).toFixed(2);
const quoted = (words: readonly string[]): string => words.map((text) => `"${text}"`).join(', ');

/** The lowest contrast per word. */
type Found = Map<string, number>;

const lowest = (words: Found): string => shown(Math.min(...words.values()));

interface Collected {
  faults: Found;
  warnings: Map<string, Found>;
}

function collect(into: Collected, judged: Judged[]): void {
  for (const { tone, text, ratio } of judged) {
    const isMeaning = tone !== null && (COLOUR_TONES as readonly string[]).includes(tone);
    const found = isMeaning ? (into.warnings.get(tone) ?? into.warnings.set(tone, new Map()).get(tone)) : into.faults;
    found?.set(text, Math.min(found.get(text) ?? Infinity, ratio));
  }
}

/** The lines of one drawing: one fault line listing its words once, and one warning line per meaning tone. */
function linesOf(id: string, { faults, warnings }: Collected, advice: string): DrawingContrast {
  const result: DrawingContrast = { faults: [], warnings: [] };
  if (faults.size > 0) result.faults.push({ id, line: `${id}: in the drawing, the words ${quoted([...faults.keys()])} hardly show on the stage (contrast ${lowest(faults)}); use ${advice} (write the tone, not its hex code)` });
  for (const [tone, words] of warnings) result.warnings.push({ id, line: `${id}: the words ${quoted([...words.keys()])} in tone:${tone} show at contrast ${lowest(words)} on the stage` });
  return result;
}

/**
 * Words in a drawing that hardly show on the stage (a WCAG ratio under `DRAWING_CONTRAST`). Only the sure case is judged: a plain word (a hex or tone fill,
 * no stroke, no transform, no fade, the drawing fully drawn and opaque) whose letters, with generous room around them, touch no other part of the drawing
 * (words and later parts included; a stroke reaches twice its width) and lie over no other element (shadows and glows included): straight on the bare stage.
 * Everything else is skipped, and so is a picture that the speaker fills. Nothing is repainted. A word in one of the theme's meaning tones is a warning for the author, never a fault; every other colour is a fault.
 */
export function drawingContrast(project: Project): DrawingContrast {
  const stage = hexOf(stageBackground(project)) ?? '';
  const colour = (fill: string): string | null => {
    const tone = toneOfColour(fill);
    return hexOf(tone ? drawingToneColour(tone, project.theme?.palette, stage) : fill);
  };
  const collected = new Map<string, Collected>();
  for (const element of project.story.elements.filter(({ content }) => content.kind === 'drawing')) {
    const rest = restOf(project, element.id);
    for (const snapshot of project.story.snapshots.filter((still) => (still.kind ?? 'key') === 'key' && !isSpeakerOnly(still))) {
      const placement = rest ? placeIn(project, snapshot, element, rest) : null;
      if (!placement) continue;
      const into = collected.get(element.id) ?? { faults: new Map(), warnings: new Map() };
      collected.set(element.id, into);
      collect(into, judgeDrawing(project, element, placement, colour));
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
