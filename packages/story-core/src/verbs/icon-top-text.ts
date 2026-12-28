import type { Element, ElementState, TextAlign } from '../types';
import { STATEMENT_FONT, textFont } from './children';
import { textAlignOf } from './element-parts';
import { lineEms } from './letters';

/**
 * The label under the icon of an `icon-top` card, and the caption under the label. Where the
 * engine keeps room for two lines the browser may need one. So the label is drawn from the top
 * of its box, and the caption follows the lines that the label takes: in a row the first lines
 * stand at one height, however each label breaks.
 *
 * A card may have its icon over its label in one picture and beside it in another, and its content
 * has only one of the two. So where the icon stands is read from the boxes.
 */

/** Line height of a label and a caption, in type sizes, as the player draws them. */
const LINE = 1.15;
/** From the top of the box to the first line, in type sizes: there one line alone stands in the middle of a box for one. */
export const FIRST_LINE_MARGIN = 1 / (2 * STATEMENT_FONT) - LINE / 2;
/** How much lower a caption stands under a label of two lines than under one, in type sizes of the label. */
export const SECOND_LINE = LINE;

type Boxes = Readonly<Record<string, Pick<ElementState, 'x' | 'y' | 'width' | 'height'> | undefined>>;

/** How a label or a caption under an icon is drawn. */
export interface UnderIcon {
  /** 1: from the top of its box. 0: in the middle, as beside an icon. Between the two while the card changes from one to the other. */
  share: number;
  /** For a caption under a label that may take two lines: the label, its width and its type size as shares of those of the caption. The box of the caption stands under two lines. */
  label?: { text: string; width: number; type: number };
}

const linesIn = (element: Element | undefined): 1 | 2 => (element?.content.kind === 'text' && element.content.lines === 2 ? 2 : 1);

/** How far the label or caption of a card stands under its icon: 1 under it, 0 beside it, between the two while the card changes. Undefined for every other text, and where the card says how its words line up. */
export function shareUnderIcon(elements: readonly Element[], text: Element, boxes: Boxes): number | undefined {
  if (text.content.kind !== 'text' || text.content.align || text.look?.text?.align || !text.parentId) return undefined;
  const card = elements.find(({ id }) => id === text.parentId)?.content;
  if (card?.kind !== 'card' || card.align || card.bodyId || !card.iconId || !card.titleId || (text.id !== card.titleId && text.id !== card.captionId)) return undefined;
  const [icon, label] = [boxes[card.iconId], boxes[card.titleId]];
  return icon && label && icon.height > 0 ? Math.min(1, Math.max(0, (label.y - icon.y) / icon.height - 0.5) * 2) : undefined;
}

/** How a text of an element lines up in these boxes (`textAlignOf`, which knows only the content). */
export function drawnAlignOf(elements: readonly Element[], text: Element, boxes: Boxes): TextAlign {
  const share = shareUnderIcon(elements, text, boxes);
  return share === undefined ? textAlignOf(elements, text) : share > 0.5 ? 'center' : 'left';
}

/** Undefined for every text whose place in its box does not depend on how the browser breaks words: it stands in the middle. */
export function underIcon(elements: readonly Element[], text: Element, boxes: Boxes): UnderIcon | undefined {
  if (text.content.kind !== 'text' || !text.parentId) return undefined;
  const card = elements.find(({ id }) => id === text.parentId)?.content;
  if (card?.kind !== 'card' || (text.id !== card.titleId && text.id !== card.captionId)) return undefined;
  const title = elements.find(({ id }) => id === card.titleId);
  const isUnderTwo = text.id === card.captionId && linesIn(title) === 2;
  if (linesIn(text) === 1 && !isUnderTwo) return undefined;
  const share = shareUnderIcon(elements, text, boxes);
  const [label, own] = [card.titleId, text.id].map((id) => (id ? boxes[id] : undefined));
  if (!share || !label || !own) return undefined;
  if (!isUnderTwo || title?.content.kind !== 'text') return { share };
  return { share, label: { text: title.content.text, width: label.width / own.width, type: textFont(label.height, 2) / textFont(own.height, linesIn(text) === 2 ? 2 : undefined) } };
}

/** The middle of the first line of such a text, where the browser is expected to break the label. Undefined for a text in the middle of its box. */
export function firstLine(elements: readonly Element[], text: Element, boxes: Boxes, font: number): number | undefined {
  const under = underIcon(elements, text, boxes);
  const box = boxes[text.id];
  if (!under || !box || under.share < 1) return undefined;
  const first = box.y + font * (FIRST_LINE_MARGIN + LINE / 2);
  if (!under.label) return first;
  const type = font * under.label.type;
  return lineEms(under.label.text) * type > box.width * under.label.width ? first : first - type * SECOND_LINE;
}
