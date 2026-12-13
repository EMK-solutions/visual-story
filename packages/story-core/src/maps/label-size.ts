import { lineEms, splitLines } from '../verbs/letters';
import type { MapRegion } from './types';

/** Type sizes of a region's name, in map units: frame pixels while the map fills the frame. Steps, so a picture shows three sizes and not thirteen. The last one is the smallest that still reads. */
export const NAME_FONTS = [28, 22, 18] as const;
/** The estimated words may be this much wider than the land they lie on. The estimate is about a tenth above what is drawn, so on the picture it is 1.25 to 1.3. */
const MOST_OVER_LAND = 1.4;
/** Size of a name under its region. It need not fit the land, but larger type would run onto the neighbours and stand further from so small a region. */
const BELOW_FONT = NAME_FONTS[2];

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

/** Size and lines of a region's name, on the region or under it. */
export function regionNameFit(text: string, { labelRoom, labelSide }: LabelPlace): NameFit {
  return labelSide === 'below' ? { font: BELOW_FONT } : nameFit(text, labelRoom);
}

/** Size of a region's name whose lines are set already. */
export function regionNameFont(text: string, { labelRoom, labelSide }: LabelPlace, lines?: 2): number {
  return labelSide === 'below' ? BELOW_FONT : nameFont(text, labelRoom, lines);
}
