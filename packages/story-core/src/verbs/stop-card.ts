import type { Element } from '../types';
import type { CompositeLayout } from './children';
import { lineEms, splitLines } from './letters';

/**
 * A stop of a timeline (card variant `stop`): its caption above, its dot in the exact
 * middle, its label below. Both texts have room for two lines, and the first one next to
 * the dot is always at one height. The place of the caption is there without one, so
 * nothing moves when it comes later.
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
const LINE_HEIGHT = STOP_FONT * 1.15;
/** Room to spare beside the words, on each side, and for a font that runs a little wider. */
const SIDE = 8;
const LETTER_SLACK = 1.04;

const wordsWidth = (text: string): number => lineEms(text) * STOP_FONT * LETTER_SLACK;

/** The natural width a stop needs for a text on one line, or shared out over two. */
export const stopNeed = (text: string, lines: 1 | 2): number => Math.ceil(Math.max(...(lines === 1 ? [text] : splitLines(text, wordsWidth)).map(wordsWidth)) + SIDE * 2);

export function stopLayout(card: Element, children: readonly Element[], assigned?: number): CompositeLayout {
  const content = card.content.kind === 'card' ? card.content : undefined;
  const width = Math.max(content?.width ?? STOP_SIZE.width, assigned ?? 0);
  const middle = STOP_SIZE.height / 2;
  const boxes: CompositeLayout['boxes'] = {};
  const putText = (id: string | undefined, side: 'above' | 'below'): void => {
    const text = children.find((child) => child.id === id);
    if (text?.content.kind !== 'text') return;
    const { text: words, lines } = text.content;
    const height = lines === 2 ? TEXT_HEIGHT.two : TEXT_HEIGHT.one;
    // The words stand in the middle of their box, also where a text that may take two lines has one.
    const ink = LINE_HEIGHT * (lines === 2 && stopNeed(words, 1) > width ? 2 : 1);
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
