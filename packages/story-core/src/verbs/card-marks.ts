import { lineEms } from './letters';

/** The chip of a status and the badge of a number on a card: sizes in design pixels at natural size. */

/** Height of a status chip. Its type is half of it (`CHIP_FONT` in `place-size.ts`). */
export const CHIP_HEIGHT = 52;
/** What a one-row card, or a card under its icon, grows by for the chip of a status. */
export const CHIP_ROOM = 64;
/** The chip's room from the edge of the card, and from the label. */
export const CHIP_MARGIN = 20;
/** Type size, icon and gap of a chip; its padding on each side. */
const CHIP_FONT_SIZE = CHIP_HEIGHT / 2;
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
/** Where the badge stands on a card with the icon over its label. */
export const NUMBER_CORNER = 16;
