import { measuredSize, type Measuring } from '../measure';
import { bodyHeight, hasContentHeights } from '../text-lines';
import { textKindOf, twoLineBox } from '../text-styles';
import type { Element } from '../types';
import type { Size } from './arrange';
import type { CompositeLayout } from './children';

/**
 * Fixed card sizes on the measurer (TM P6, D8): a card, a group or a list widens to the measured words of its title or
 * caption. Under the estimate every part's words are 0, so every width stays today's. Never imports `children.ts` at run time.
 */

/**
 * The width the words of a title or caption need on its line(s) at `lineBox` (the box of one line), by the measurer with
 * the rule `{ fixed: 0 }`: 0 under the estimate, the words + 0.4 × lineBox with a real measurer. 0 for a missing or non-text part.
 */
export function partWords(part: Element | undefined, lineBox: number, measuring: Measuring): number {
  if (part?.content.kind !== 'text') return 0;
  const { content } = part;
  return measuredSize(measuring, content.text, textKindOf(content), lineBox, content.lines === 2 ? 2 : 1, part.look?.weight, { fixed: 0 }, content.lineHeight).width;
}

/** `today`, or `words + beside` when the words are measured (> 0) and need more. */
export const widened = (today: number, words: number, beside: number): number => (words > 0 ? Math.max(today, words + beside) : today);

/** The height of a card's body box at `width`: its wrapped lines with a real measurer, at least `today`; `today` with the estimate. */
export function cardBodyHeight(body: Element | undefined, width: number, today: number, measuring: Measuring): number {
  if (body?.content.kind !== 'text' || !hasContentHeights(measuring)) return today;
  return Math.max(today, bodyHeight(measuring, body.content.text, width, body.content.lineHeight));
}

/** An `icon-title-body` card: 960 × 460 under the estimate; wider for a measured title, higher for a measured body. */
const ITB = { width: 960, height: 460, edge: 40, titleY: 58, titleBox: 76, iconX: 180, icon: 110, bodyY: 190, body: 230 } as const;

interface IconTitleBodyParts {
  icon: string | undefined;
  title: Element | undefined;
  body: Element | undefined;
  flag: string | undefined;
}

/** The `icon-title-body` card (D8): the title widens the card, the body takes its wrapped height with a real measurer. */
export function iconTitleBodyLayout({ icon, title, body, flag }: IconTitleBodyParts, flagSize: Size, measuring: Measuring): CompositeLayout {
  const titleX = icon ? ITB.iconX : ITB.edge;
  const titleLines = title?.content.kind === 'text' && title.content.lines === 2 ? twoLineBox(title.content.lineHeight) : 1;
  const whole = widened(ITB.width, partWords(title, ITB.titleBox / titleLines, measuring), titleX + ITB.edge);
  const bodyBoxHeight = cardBodyHeight(body, whole - 2 * ITB.edge, ITB.body, measuring);
  const boxes: CompositeLayout['boxes'] = {};
  if (icon) boxes[icon] = { x: ITB.edge, y: ITB.edge, width: ITB.icon, height: ITB.icon };
  if (title) boxes[title.id] = { x: titleX, y: ITB.titleY, width: whole - titleX - ITB.edge, height: ITB.titleBox };
  if (body) boxes[body.id] = { x: ITB.edge, y: ITB.bodyY, width: whole - 2 * ITB.edge, height: bodyBoxHeight };
  if (flag) boxes[flag] = { x: whole - ITB.edge - flagSize.width, y: ITB.edge, ...flagSize };
  return { size: { width: whole, height: ITB.height + bodyBoxHeight - ITB.body }, boxes };
}
