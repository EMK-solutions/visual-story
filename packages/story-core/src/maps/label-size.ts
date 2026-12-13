import type { NameSize } from '../types';
import type { Box } from '../verbs/arrange';
import { lineEms, splitLines } from '../verbs/letters';
import type { MapRegion } from './types';

/** Type sizes of a region's name, in map units: frame pixels while the map fills the frame. Steps, so a picture shows three sizes and not thirteen. The last one is the smallest that still reads. */
export const NAME_FONTS = [28, 22, 18] as const;
/** The estimated words may be this much wider than the land they lie on. The estimate is about a tenth above what is drawn, so on the picture it is 1.25 to 1.3. */
const MOST_OVER_LAND = 1.4;
/** Size of a name under its region. It need not fit the land, but larger type would run onto the neighbours and stand further from so small a region. */
const BELOW_FONT = NAME_FONTS[2];

/** Size of a figure next to a name of the largest size. It gets smaller along with the name. */
export const FIGURE_FONT = 36;

/** One step above the largest size a name gets by itself, only for names an author wants `large`. */
const LARGEST_FONT = 36;
const NAME_STEPS = [LARGEST_FONT, ...NAME_FONTS];

/** The size one step up or down. Never under the smallest that still reads. */
function steppedFont(font: number, size: NameSize): number {
  const step = NAME_STEPS.indexOf(font) + { small: 1, normal: 0, large: -1 }[size];
  return NAME_STEPS[Math.min(NAME_STEPS.length - 1, Math.max(0, step))]!;
}

/** The air above the letters of a label and below them, each as a share of the height of one line's box: capitals and descenders fill the rest. */
const LETTER_AIR = 0.2;
/** Height of a box of two lines over that of one. */
const TWO_LINES = 1.5;

/** The part of a label's box its letters take. Two labels whose boxes share only air don't cover each other. */
export function lettersBox<T extends Box>(box: T, lines?: 2): T {
  const air = (LETTER_AIR * box.height) / (lines === 2 ? TWO_LINES : 1);
  return { ...box, y: box.y + air, height: box.height - 2 * air };
}

export interface NameFit {
  font: number;
  /** Omitted: one line. */
  lines?: 2;
}

const wordsWidth = (text: string, font: number, lines: 1 | 2): number => font * Math.max(...(lines === 2 ? splitLines(text, lineEms) : [text]).map(lineEms));

/** The largest size at which the words fit the land (`room`), or the smallest size when none does. */
export function nameFont(text: string, room: number, lines: 1 | 2 = 1): number {
  const most = room * MOST_OVER_LAND;
  return NAME_FONTS.find((font) => wordsWidth(text, font, lines) <= most) ?? NAME_FONTS[NAME_FONTS.length - 1]!;
}

/** Size and lines of a name. A name of several words takes two lines when that makes it larger, or when it does not fit on one even at the smallest size. */
export function nameFit(text: string, room: number): NameFit {
  const font = nameFont(text, room);
  if (splitLines(text, lineEms).length === 1 || wordsWidth(text, NAME_FONTS[0], 1) <= room * MOST_OVER_LAND) return { font };
  const split = nameFont(text, room, 2);
  const isTooWide = wordsWidth(text, font, 1) > room * MOST_OVER_LAND;
  return split > font || isTooWide ? { font: split, lines: 2 } : { font };
}

type LabelPlace = Pick<MapRegion, 'labelRoom' | 'labelSide'>;

/**
 * Size and lines of a region's name, on the region or under it. A name that is made larger
 * or smaller goes one step from the size it has by itself, and then takes two lines only
 * if it has several words and does not fit the land on one.
 */
export function regionNameFit(text: string, { labelRoom, labelSide }: LabelPlace, size: NameSize = 'normal'): NameFit {
  if (labelSide === 'below') return { font: steppedFont(BELOW_FONT, size) };
  const normal = nameFit(text, labelRoom);
  if (size === 'normal') return normal;
  const font = steppedFont(normal.font, size);
  const isSplit = splitLines(text, lineEms).length > 1 && wordsWidth(text, font, 1) > labelRoom * MOST_OVER_LAND;
  return { font, ...(isSplit ? { lines: 2 } : {}) };
}

/** Size of a region's name whose lines are set already. */
export function regionNameFont(text: string, place: LabelPlace, lines?: 2, size: NameSize = 'normal'): number {
  if (size !== 'normal' || place.labelSide === 'below') return regionNameFit(text, place, size).font;
  return nameFont(text, place.labelRoom, lines);
}

interface Words {
  text: string;
  lines?: 2;
}

/** The name and the figure of a region both stay on its land, at the size they are drawn in. Never so for labels under the region. */
export function labelsFitLand(place: LabelPlace, name?: Words, figure?: Words, size?: NameSize): boolean {
  if (place.labelSide === 'below') return false;
  const font = name ? regionNameFont(name.text, place, name.lines, size) : NAME_FONTS[0];
  const widths = [name ? wordsWidth(name.text, font, name.lines ?? 1) : 0, figure ? wordsWidth(figure.text, (FIGURE_FONT * font) / NAME_FONTS[0], figure.lines ?? 1) : 0];
  return Math.max(...widths) <= place.labelRoom;
}
