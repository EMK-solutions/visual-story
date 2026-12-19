import { lineEms } from './letters';

/** The chip of a status and the badge of a number on a card: sizes in design pixels at natural size. */

/** Height of a status chip. Its type is half of it (`CHIP_FONT` in `place-size.ts`). */
export const CHIP_HEIGHT = 52;
/** The chip's room from the edge of the card, and from the label. */
export const CHIP_MARGIN = 20;
/** Type size, icon and gap of a chip; its padding on each side. */
export const CHIP_FONT_SIZE = CHIP_HEIGHT / 2;
const CHIP_ICON = 28;
const CHIP_GAP = 10;
const CHIP_PADDING = 20;

/** Width of a chip with its word and an icon: its type, the icon and 20 on each side. */
export const chipWidth = (word: string): number => Math.ceil(lineEms(word) * CHIP_FONT_SIZE) + CHIP_ICON + CHIP_GAP + CHIP_PADDING * 2;

/** What a one-row card takes beside its label for a chip `width` wide. */
export const flagRoomFor = (width: number): number => width + CHIP_MARGIN;

/** The round badge of a number, and what a one-row card takes for it. */
export const NUMBER_SIZE = 56;
export const NUMBER_ROOM = 72;
/** Room left of the badge of a one-row card. */
export const NUMBER_CORNER = 16;
/** On a card with the icon over its label the badge stands at the top left of the icon: how far it starts before the icon's edge, and from the top of the card. */
export const NUMBER_BEFORE_ICON = 48;
export const NUMBER_OVER_ICON = 10;
/** The chip under the words of such a card is smaller, so it stays lighter than the label: a share of `CHIP_HEIGHT` and of its width. */
export const TOP_CHIP = 44 / CHIP_HEIGHT;
/** What such a card grows by for it. */
export const TOP_CHIP_ROOM = 56;
/** A one-row card too narrow for the chip beside its label has it under the words: the room between the two, and what the card grows by. */
export const UNDER_CHIP_GAP = 4;
export const UNDER_CHIP_ROOM = CHIP_HEIGHT + UNDER_CHIP_GAP;
