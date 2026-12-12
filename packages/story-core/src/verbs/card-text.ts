/** The label of a card and the caption under it: how high each is, and where the two stand. All in design pixels at natural size. */

/** Box of a label on one line, and of a caption: their type is 33 and 26 px. */
export const LABEL_HEIGHT = 64;
export const CAPTION_HEIGHT = 50;
/** What a second line of a label takes: 1.15 times its type size. */
export const LABEL_LINE = 38.272;
/** What the box of a caption of two lines has more than that of one. */
export const CAPTION_EXTRA = 25;
/** Type size of a caption. */
export const CAPTION_FONT = 26;
/** The boxes of a label and its caption share this much, as neither fills its own: the two lines then read as one block. */
const CAPTION_LIFT = 20;

/** Height of a one-row card that says nothing about it. `titleHeight`: more than `LABEL_HEIGHT` when the label has two lines. `captionHeight`: 0 without a caption. */
export function rowHeight(hasIcon: boolean, titleHeight: number, captionHeight: number): number {
  if (captionHeight > 0) return (titleHeight > LABEL_HEIGHT ? CAPTIONED_ROW.two : CAPTIONED_ROW.one) + extraOf(captionHeight);
  return hasIcon ? 140 : 120;
}

const extraOf = (captionHeight: number): number => Math.max(0, captionHeight - CAPTION_HEIGHT);

/** Heights of a one-row card and of an `icon-top` card with a caption of one line, for a label of one line and of two. A caption of two takes `CAPTION_EXTRA` more. */
export const CAPTIONED_ROW = { one: 140, two: 200 };
export const CAPTIONED_TOP = { one: 323, two: 387 };
/** The text of a loose text with a caption, for one line and for two. */
export const CAPTIONED_TEXT = { one: 140, two: 172 };
/** The same where no text of the picture has a caption: the label stands in the middle, beside its badge or chip. */
export const UNCAPTIONED_TEXT = { one: 72, two: 104 };

interface Band {
  y: number;
  height: number;
}

/**
 * Title and caption in the middle of a card `height` high. Without a caption the title
 * stands alone there. A label that may take two lines, in a card for one, has one.
 */
export function rowText(height: number, titleHeight: number, captionHeight: number): { title: Band; caption: Band } {
  const hasCaption = captionHeight > 0;
  const line = hasCaption && height - extraOf(captionHeight) < CAPTIONED_TEXT.two ? LABEL_HEIGHT : titleHeight;
  const block = hasCaption ? line + captionHeight - CAPTION_LIFT : line;
  const top = (height - block) / 2;
  return { title: { y: top + (line - titleHeight) / 2, height: titleHeight }, caption: { y: top + line - CAPTION_LIFT, height: captionHeight } };
}

/** An `icon-top` card without a body: its height with a label of one line, what two lines add, and where the caption starts under one line. `added`: how much higher the label's box is than one line's. */
export function captionUnderIcon(captionHeight: number, added: number): { height: number; added: number; y: number } {
  const y = 245 - CAPTION_HEIGHT / 2;
  return captionHeight > 0 ? { height: CAPTIONED_TOP.one + extraOf(captionHeight), added: added > 0 ? CAPTIONED_TOP.two - CAPTIONED_TOP.one : 0, y } : { height: 268, added, y };
}
