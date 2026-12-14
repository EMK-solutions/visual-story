import type { NameSize } from '../types';
import type { Box } from '../verbs/arrange';
import { lineEms, splitName } from '../verbs/letters';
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

/** Size of a name that fits its land when the camera is close: `CLOSE_FROM` times as close as a view of the whole map, or closer. */
export const NAME_CLOSE_FONT = 40;
/** The same for a name an author wants `large`. */
const LARGEST_CLOSE_FONT = 52;
/** What `nameSize` makes of a name close up, and of one beside a country in a corner of the frame. */
export const CLOSE_SIZES: Readonly<Record<NameSize, number>> = { small: 0.7, normal: 1, large: LARGEST_CLOSE_FONT / NAME_CLOSE_FONT };
const CLOSE_FROM = 2;

/** Sizes of names at a zoom, and the steps between which `nameSize` moves. */
const fontsAt = (zoom: number): readonly number[] => (zoom >= CLOSE_FROM ? [NAME_CLOSE_FONT, ...NAME_FONTS] : NAME_FONTS);
const stepsAt = (zoom: number): readonly number[] => (zoom >= CLOSE_FROM ? [LARGEST_CLOSE_FONT, ...fontsAt(zoom)] : NAME_STEPS);
/** The land around the anchor as wide as it is drawn, in frame pixels. In a view wider than the map, names get smaller with the map, so it counts as in a view of the whole map. */
const roomAt = (room: number, zoom: number): number => room * Math.max(1, zoom);

/** The size one step up or down. Never under the smallest that still reads. */
function steppedFont(font: number, size: NameSize, zoom = 1): number {
  const steps = stepsAt(zoom);
  const step = steps.indexOf(font) + { small: 1, normal: 0, large: -1 }[size];
  return steps[Math.min(steps.length - 1, Math.max(0, step))]!;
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

const wordsWidth = (text: string, font: number, lines: 1 | 2): number => font * Math.max(...(lines === 2 ? splitName(text) : [text]).map(lineEms));

/** The largest size at which the words fit the land (`room`, in map units), or the smallest size when none does. `zoom`: how much closer the camera is than a view of the whole map. */
export function nameFont(text: string, room: number, lines: 1 | 2 = 1, zoom = 1): number {
  const most = roomAt(room, zoom) * MOST_OVER_LAND;
  return fontsAt(zoom).find((font) => wordsWidth(text, font, lines) <= most) ?? NAME_FONTS[NAME_FONTS.length - 1]!;
}

/** Size and lines of a name. A name of several words takes two lines when that makes it larger, or when it does not fit on one even at the smallest size. One word with a hyphen ("Schleswig-Holstein") is broken only to make it larger. */
export function nameFit(text: string, room: number): NameFit {
  const font = nameFont(text, room);
  if (splitName(text).length === 1 || wordsWidth(text, NAME_FONTS[0], 1) <= room * MOST_OVER_LAND) return { font };
  const split = nameFont(text, room, 2);
  const isTooWide = text.includes(' ') && wordsWidth(text, font, 1) > room * MOST_OVER_LAND;
  return split > font || isTooWide ? { font: split, lines: 2 } : { font };
}

type LabelPlace = Pick<MapRegion, 'labelRoom' | 'labelSide' | 'close'>;

/** The largest type that `smallRoom` of the close view is measured for. */
const SMALL_CLOSE_FONT = 24;
/** What a zoom leaves of rounding. */
const SAME_ZOOM = 0.97;

/** The widest that words may be, in frame pixels, to stay on the land in the close view of a region, for type of this size. `isCloseUp`: the region a zoom went into, however near the camera is. Undefined further away, where the land is measured for larger letters (`labelRoom`). */
function closeWidth({ close }: LabelPlace, zoom: number, font: number, isCloseUp = false): number | undefined {
  return close && (isCloseUp || (zoom >= CLOSE_FROM && zoom >= close.zoom * SAME_ZOOM)) ? (font <= SMALL_CLOSE_FONT ? close.smallRoom : close.room) * zoom : undefined;
}

/** Height of the middle of a region's labels on the map, in map units. */
export function labelHeight(place: LabelPlace & Pick<MapRegion, 'anchor'>, zoom = 1, isCloseUp = false): number {
  return place.close && closeWidth(place, zoom, NAME_CLOSE_FONT, isCloseUp) !== undefined ? place.close.y : place.anchor.y;
}

/** The size of a name in the close view of its region: as large as fits on the land, up to `NAME_CLOSE_FONT`, and then smaller or larger as the author wants. */
function closeFont(text: string, lines: 1 | 2, widths: { large: number; small: number }, size: NameSize): number {
  const fit = (width: number, most: number): number => Math.min(most, Math.floor(width / wordsWidth(text, 1, lines)));
  const fitting = Math.max(fit(widths.large, NAME_CLOSE_FONT), fit(widths.small, SMALL_CLOSE_FONT));
  return Math.max(NAME_FONTS[NAME_FONTS.length - 1]!, Math.round(fitting * CLOSE_SIZES[size]));
}

/**
 * Size and lines of a region's name, on the region or under it. A name that is made larger
 * or smaller goes one step from the size it has by itself, and then takes two lines only
 * if it does not fit the land on one, and has several words or is broken at its own size too.
 */
export function regionNameFit(text: string, { labelRoom, labelSide }: LabelPlace, size: NameSize = 'normal'): NameFit {
  if (labelSide === 'below') return { font: steppedFont(BELOW_FONT, size) };
  const normal = nameFit(text, labelRoom);
  if (size === 'normal') return normal;
  const font = steppedFont(normal.font, size);
  const isSplit = (normal.lines === 2 || text.includes(' ')) && wordsWidth(text, font, 1) > labelRoom * MOST_OVER_LAND;
  return { font, ...(isSplit ? { lines: 2 } : {}) };
}

/**
 * Whether the labels of a region stand under it. A small region has them there until the
 * camera is so close that its name fits on it.
 */
export function isLabelBelow(place: LabelPlace, name: Words | undefined, zoom = 1): boolean {
  if (place.labelSide !== 'below') return false;
  return zoom <= 1 || !name || wordsWidth(name.text, BELOW_FONT, name.lines ?? 1) > (closeWidth(place, zoom, BELOW_FONT) ?? roomAt(place.labelRoom, zoom) * MOST_OVER_LAND);
}

/** Size of a region's name whose lines are set already, in frame pixels when the camera is closer than a view of the whole map (`zoom` above 1). */
export function regionNameFont(text: string, place: LabelPlace, lines?: 2, size: NameSize = 'normal', zoom = 1, isCloseUp = false): number {
  const [large, small] = [NAME_CLOSE_FONT, SMALL_CLOSE_FONT].map((font) => closeWidth(place, zoom, font, isCloseUp));
  if (large !== undefined && small !== undefined && !isLabelBelow(place, { text, ...(lines ? { lines } : {}) }, zoom)) return closeFont(text, lines ?? 1, { large, small }, size);
  if (zoom > 1) {
    const normal = isLabelBelow(place, { text, ...(lines ? { lines } : {}) }, zoom) ? BELOW_FONT : nameFont(text, place.labelRoom, lines, zoom);
    return steppedFont(normal, size, zoom);
  }
  if (size !== 'normal' || place.labelSide === 'below') return regionNameFit(text, place, size).font;
  return nameFont(text, place.labelRoom, lines);
}

interface Words {
  text: string;
  lines?: 2;
}

/** The name and the figure of a region both stay on its land, at the size they are drawn in at this zoom. Never so for labels under the region. `room`: the share of the land's width they may take, such as 0.8 to leave air at its edges. */
export function labelsFitLand(place: LabelPlace, name?: Words, figure?: Words, size?: NameSize, zoom = 1, isCloseUp = false, room = 1): boolean {
  if (isLabelBelow(place, name, zoom)) return false;
  const font = name ? regionNameFont(name.text, place, name.lines, size, zoom, isCloseUp) : NAME_FONTS[0];
  const widths = [name ? wordsWidth(name.text, font, name.lines ?? 1) : 0, figure ? wordsWidth(figure.text, (FIGURE_FONT * font) / NAME_FONTS[0], figure.lines ?? 1) : 0];
  return Math.max(...widths) <= (closeWidth(place, zoom, font, isCloseUp) ?? roomAt(place.labelRoom, zoom)) * room;
}
