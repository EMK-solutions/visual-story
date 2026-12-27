import type { Measuring } from '../measure';
import { drawnWeight, FONT_CATALOGUE } from '../fonts';
import { bodyLine, bodyLines, bodyStyle, labelFits } from '../text-lines';
import { LOOK_WEIGHTS, textFont } from '../text-styles';
import type { Element } from '../types';
import { bodySize } from './apply';

/** Whether an edited text fits its box, and how large its letters are. Pure. */

type Size = { width: number; height: number };

/** The size of the letters of a text in a box, both in the same pixels; null for an element that is no text. */
export function letterSize(element: Element, box: Size): number | null {
  const { content } = element;
  if (content.kind !== 'text') return null;
  return content.style === 'body' ? bodySize(element) : textFont(box.height, content.lines, content.lineHeight);
}

/** The height a body needs for its words at this width. */
export function bodyNeed(measuring: Measuring, element: Element, width: number): number {
  const { content, look } = element;
  if (content.kind !== 'text') return 0;
  const style = { ...bodyStyle(measuring.font), size: bodySize(element), ...(look?.text?.weight === undefined ? {} : { weight: drawnWeight(FONT_CATALOGUE[measuring.font], LOOK_WEIGHTS[look.text.weight]) }) };
  return Math.max(1, measuring.measurer.wrap(content.text, style, width).lines.length) * bodyLine(content.lineHeight, style.size);
}

/** Whether all words of a text show in its box. True for an element that is no text. */
export function textFits(measuring: Measuring, element: Element, box: Size): boolean {
  const { content } = element;
  if (content.kind !== 'text') return true;
  if (content.style !== 'body') return labelFits(measuring, element, box);
  const size = bodySize(element);
  return bodyNeed(measuring, element, box.width) <= bodyLines(box.height, content.lineHeight, size) * bodyLine(content.lineHeight, size) + 1e-6;
}
