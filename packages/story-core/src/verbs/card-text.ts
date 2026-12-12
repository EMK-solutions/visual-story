/** The label of a card and the caption under it: how high each is, and where the two stand. All in design pixels at natural size. */

/** Box of a label on one line, and of a caption: their type is 33 and 26 px. */
export const LABEL_HEIGHT = 64;
export const CAPTION_HEIGHT = 50;
/** Type size of a caption. */
export const CAPTION_FONT = 26;
/** The boxes of a label and its caption share this much, as neither fills its own: the two lines then read as one block. */
const CAPTION_LIFT = 20;

/** Height of a one-row card that says nothing about it. `titleHeight`: more than `LABEL_HEIGHT` when the label has two lines. */
export function rowHeight(hasIcon: boolean, titleHeight: number, hasCaption: boolean): number {
  if (hasCaption) return titleHeight > LABEL_HEIGHT ? CAPTIONED_ROW.two : CAPTIONED_ROW.one;
  return hasIcon ? 140 : 120;
}

/** Heights of a one-row card and of an `icon-top` card with a caption, for a label of one line and of two. */
export const CAPTIONED_ROW = { one: 140, two: 200 };
export const CAPTIONED_TOP = { one: 318, two: 382 };
/** The text of a loose text with a caption, for one line and for two. */
export const CAPTIONED_TEXT = { one: 140, two: 172 };

interface Band {
  y: number;
  height: number;
}

/**
 * Title and caption in the middle of a card `height` high. Without a caption the title
 * stands alone there. A label that may take two lines, in a card for one, has one.
 */
export function rowText(height: number, titleHeight: number, hasCaption: boolean): { title: Band; caption: Band } {
  const line = hasCaption && height < CAPTIONED_TEXT.two ? LABEL_HEIGHT : titleHeight;
  const block = hasCaption ? line + CAPTION_HEIGHT - CAPTION_LIFT : line;
  const top = (height - block) / 2;
  return { title: { y: top + (line - titleHeight) / 2, height: titleHeight }, caption: { y: top + line - CAPTION_LIFT, height: CAPTION_HEIGHT } };
}

/** An `icon-top` card without a body: its height with a label of one line, what two lines add, and where the caption starts under one line. `added`: how much higher the label's box is than one line's. */
export function captionUnderIcon(hasCaption: boolean, added: number): { height: number; added: number; y: number } {
  const y = 240 - CAPTION_HEIGHT / 2;
  return hasCaption ? { height: CAPTIONED_TOP.one, added: added > 0 ? CAPTIONED_TOP.two - CAPTIONED_TOP.one : 0, y } : { height: 268, added, y };
}
