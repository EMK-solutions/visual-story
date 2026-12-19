import type { Element, ElementState } from '../types';
import type { CompositeLayout } from './children';
import { lineEms, splitLines } from './letters';
import { ESTIMATE_MEASURING, type Measuring } from '../measure';
import { partWords, widened } from './card-widths';

/**
 * A stop of a timeline (card variant `stop`): its caption above, its dot in the exact
 * middle, its label below. Both texts have room for two lines. The line next to the dot
 * has one distance from it in every stop, whether the browser needs two lines or one: the
 * boxes do not ask which, and a text of two lines starts at the side of the dot
 * (`towardsDot`). The place of the caption is there without one, so nothing moves when it
 * comes later.
 */

/** Natural size, in design pixels. A `width` in the content replaces the first. */
export const STOP_SIZE = { width: 360, height: 340 } as const;
/** The dot, alone and with an icon in it. */
const DOT = { plain: 36, icon: 84 } as const;
/** From the line to the texts, and the room in their box before the letters: the same for both dots, so the texts of all stops line up. */
const TEXT_DISTANCE = 54;
const TEXT_PADDING = 10;
/** Boxes of a text of one line and of two: the type of both is 33 px. */
const TEXT_HEIGHT = { one: 64, two: 96 } as const;
export const STOP_FONT = 33.28;
/** Line height of a title and a caption, in type sizes, as the player draws them. */
const LINE = 1.15;
const LINE_HEIGHT = STOP_FONT * LINE;
/** Room to spare beside the words, on each side, and for a font that runs a little wider. */
const SIDE = 8;
const LETTER_SLACK = 1.04;

const wordsWidth = (text: string): number => lineEms(text) * STOP_FONT * LETTER_SLACK;

/** The natural width a stop needs for a text on one line, or shared out over two. */
export const stopNeed = (text: string, lines: 1 | 2): number => Math.ceil(Math.max(...(lines === 1 ? [text] : splitLines(text, wordsWidth)).map(wordsWidth)) + SIDE * 2);

/** Share of its type size that a text of two lines keeps free above and below them. */
export const STOP_TEXT_MARGIN = (TEXT_HEIGHT.two / STOP_FONT - 2 * LINE) / 2;

/**
 * The side of its box from which a text of a stop that may take two lines is drawn, so that one
 * line alone stands next to the dot as the first of two does. Undefined for every other text,
 * which stands in the middle.
 */
export function towardsDot(elements: readonly Element[], text: Element): 'top' | 'bottom' | undefined {
  const card = elements.find(({ id }) => id === text.parentId)?.content;
  if (text.content.kind !== 'text' || text.content.lines !== 2 || card?.kind !== 'card' || card.variant !== 'stop') return undefined;
  return card.captionId === text.id ? 'bottom' : 'top';
}

/** The middle of the line of a text next to the dot of its stop, where it stands whatever the browser does with the rest. Undefined for a text that stands in the middle of its box. */
export function nearLine(elements: readonly Element[], text: Element, { y, height }: Pick<ElementState, 'y' | 'height'>, font: number): number | undefined {
  const side = towardsDot(elements, text);
  const distance = font * (STOP_TEXT_MARGIN + LINE / 2);
  return side && (side === 'top' ? y + distance : y + height - distance);
}

/** A stop at its natural size: as wide as its content says, its assigned width, or (TM P6.6) its measured caption or label. */
export function stopLayout(card: Element, children: readonly Element[], assigned?: number, measuring: Measuring = ESTIMATE_MEASURING): CompositeLayout {
  const content = card.content.kind === 'card' ? card.content : undefined;
  const partOf = (id: string | undefined): Element | undefined => children.find((child) => child.id === id);
  const words = Math.max(partWords(partOf(content?.captionId), TEXT_HEIGHT.one, measuring), partWords(partOf(content?.titleId), TEXT_HEIGHT.one, measuring));
  const width = widened(Math.max(content?.width ?? STOP_SIZE.width, assigned ?? 0), words, SIDE * 2);
  const middle = STOP_SIZE.height / 2;
  const boxes: CompositeLayout['boxes'] = {};
  const putText = (id: string | undefined, side: 'above' | 'below'): void => {
    const text = children.find((child) => child.id === id);
    if (text?.content.kind !== 'text') return;
    const { lines } = text.content;
    const height = lines === 2 ? TEXT_HEIGHT.two : TEXT_HEIGHT.one;
    const ink = LINE_HEIGHT * (lines === 2 ? 2 : 1);
    const centre = TEXT_DISTANCE + TEXT_PADDING + ink / 2;
    boxes[text.id] = { x: 0, y: middle + (side === 'above' ? -centre : centre) - height / 2, width, height };
  };
  putText(content?.captionId, 'above');
  putText(content?.titleId, 'below');
  const dot = children.find((child) => child.id === content?.dotId);
  if (dot) {
    const size = dot.content.kind === 'icon' ? DOT.icon : DOT.plain;
    boxes[dot.id] = { x: (width - size) / 2, y: middle - size / 2, width: size, height: size };
  }
  return { size: { width, height: STOP_SIZE.height }, boxes };
}
