import { layoutEntry } from '../layouts/catalogue';
import { bodyItems, bodyLists, layoutOf, type SpecItem, type SpecKeySnapshot, type SpecSize } from '../storyboard-spec';
import type { GroupLayout } from '../types';
import type { Size } from './arrange';
import { HEADERS } from './features/headers';
import { CHIP_ROOM, NUMBER_ROOM, flagRoomFor } from './card-marks';
import { CAPTIONED_ROW, CAPTIONED_TEXT, CAPTIONED_TOP, CAPTION_HEIGHT, LABEL_HEIGHT } from './card-text';
import { groupCell, groupWidthFor, textFont, textSize } from './children';
import { cellSizes, isStrip, isWideTrack } from './place-layouts';
import { regionAreas } from './place-regions';
import type { PlaceBody } from './place-types';
import { LARGEST_LABEL, LOOSE_LABEL, MIN_TEXT } from './place-size';
import { cardNeed, cardWidth, flagWidthOf, isLoose, labelNeed, partsRoom, type CardShape, type ElementShape } from './spec-content';
import { hasMarks, itemWith, type MarkedItem, type Marks } from './spec-marks';
import { isSpecial, specialOf } from './spec-special';
import { stateBefore } from './spec-views';

/**
 * The natural shape of cards and boxes, from the room each has in its pictures.
 * `place` scales an element to its cell and never changes its shape, so a card much
 * wider than its label keeps the type small. Here cards get the shape of their
 * cell at the scale that gives the largest type; a label of several words may
 * take two lines for it. Every picture decides for itself, so a later one that adds
 * cards leaves the cards of an approved one as they were. Cards side by side share one shape.
 */

/** Where an element stands in one picture, and the caption, status and number it has there. */
export interface Spot extends Marks {
  snapshot: SpecKeySnapshot;
  region: 'title' | 'main' | 'header' | 'body';
  /** Number of the key snapshot, over the whole story. */
  picture: number;
  /** Its place among the body items, or the headers. */
  index: number;
}

export interface Fitted {
  width?: number;
  height?: number;
  /** The label may take two lines. */
  lines?: 2;
  /** How a box lays out what it holds. */
  layout?: GroupLayout;
  /** An icon over its label stands beside it in a title. */
  variant?: CardShape['variant'];
  /** Its label stands in the middle of a tile. */
  isCentred?: boolean;
  /** The width of its status chip, which it shares with its peers. */
  flagWidth?: number;
}

/** An element as the fit sees it. `spots`: where it stands, or for a sub-item where its box does. */
export interface FitRole {
  item: MarkedItem;
  shape: ElementShape;
  spots: readonly Spot[];
  /** Its box, as an index in the list of roles. */
  parent?: number;
  /** A sub-item: the pictures it shows in, as first and last numbers. */
  shownIn?: ReadonlyArray<{ from: number; to: number }>;
  /** The picture it enters in. */
  from: number;
}

const FRAME = { x: 0, y: 0, width: 1920, height: 1080 };
interface Aim {
  target: number;
  most: number;
  /** The largest label of an icon over its text, in design pixels. */
  label: number;
}
/** The scale a size aims for, with two lines if it must, and the largest it uses. The type of a card is 33 px at scale 1. */
const AIMS: Readonly<Record<Exclude<SpecSize, 'small'>, Aim>> = {
  normal: { target: 1.25, most: 1.5, label: LOOSE_LABEL.normal },
  large: { target: 1.5, most: 1.75, label: LOOSE_LABEL.large },
  hero: { target: 1.75, most: 2, label: LOOSE_LABEL.hero },
};
/** Type sizes at scale 1, and of a title. */
const CARD_FONT = 33.28;
const BOX_FONT = 37.44;
const TITLE_FONT = 57.2;
const LEAST_SCALE = 0.4;
const SCALE_STEP = 0.005;
/** A card is at most this high, as a share of its width: a tile, or a row in a box. */
const TILE_ASPECT = 0.55;
const ROW_ASPECT = 0.42;
/** Natural heights: a one-row card with and without an icon, and an `icon-top` card with one line or two. */
const ROW_HEIGHT = { icon: 140, plain: 120 };
/** A strip is as flat as its content allows, so its type fills about 30% of it. */
const STRIP_HEIGHT = { icon: 116, plain: 108 };
const TOP_HEIGHT = { one: 268, two: 300 };
/** What an `icon-top` card without a caption takes: with a label of one line, and of two. */
const PLAIN_TOP = { one: 268, two: 332 };
/** Width of a ring's card, as a share of the body. */
const RING_SHARE = 0.22;
/** Cards in a column: wider than their cell asks, so the list does not look lost. */
const COLUMN_WIDTH = 560;
/** A card alone in its row is at most this wide at scale 1.5, unless it is a strip over longer rows. */
const MAX_WIDTH = 900;
const MAX_WIDTH_SCALE = 1.5;
/** More children than this may stand in a grid in their box. */
const BOX_COLUMN_MAX = 3;
/** A text this much under its natural size takes two lines when it can. */
const TEXT_ROOMY = 1;

const isTileSpot = ({ snapshot, region }: Spot): boolean => region === 'body' && layoutEntry(snapshot)?.isTiled === true;
const sizeOf = ({ snapshot }: Spot): SpecSize => snapshot.size ?? layoutEntry(snapshot)?.defaults.size ?? 'normal';

/** The cell of a body item on the frame. Undefined when the fields of the key snapshot do not agree; the checker says so. */
function cellOf({ snapshot, index }: Spot): Size | undefined {
  const area = regionAreas(FRAME, (snapshot.title?.length ?? 0) > 0).body;
  if (layoutOf(snapshot) === 'ring') return { width: area.width * RING_SHARE, height: area.height / 3 };
  const { at, gridColumns, widths, heights, headers, direction } = snapshot;
  // A draft is cast before the checker says what is not built yet, and the engine would throw.
  const hasHeaders = (headers?.length ?? 0) > 0 && !HEADERS.arrivesIn;
  const labels = bodyItems(snapshot).map(({ label }) => label.toLowerCase());
  const lead = labels.indexOf(snapshot.bigger?.toLowerCase() ?? '');
  const bigger = lead >= 0 ? { bigger: String(lead) } : {};
  const cells = at && Object.fromEntries(at.map(({ label, cell }) => [String(labels.indexOf(label.toLowerCase())), cell]));
  const cell = cellSizes({ layout: layoutOf(snapshot) ?? 'row', ...cellLists(snapshot), ...(hasHeaders ? { headers: headers?.map((_, at) => `header ${at}`) } : {}), ...(direction ? { direction } : {}), ...bigger, ...(cells ? { at: cells } : gridColumns ? { gridColumns } : {}), ...(widths ? { widths } : {}), ...(heights ? { heights } : {}) }, area, 1)[String(index)];
  return cell && cell.width > 0 && cell.height > 0 ? cell : undefined;
}

/** The items in the list the layout reads, each by its place among the body items, and `main`. */
function cellLists(snapshot: SpecKeySnapshot): Pick<PlaceBody, 'items' | 'columns' | 'rows' | 'main'> {
  let next = 0;
  const idsOf = (list: readonly unknown[]): string[] => list.map(() => String(next++));
  const { columns, rows, items } = snapshot;
  const layout = layoutOf(snapshot);
  if (layout === 'sides') {
    const [inputs = [], main = [], outputs = []] = bodyLists(snapshot).map(idsOf);
    return { columns: [inputs, outputs], main: main[0] ?? 'main' };
  }
  const main = layoutEntry(snapshot)?.needsMain ? { main: 'main' } : {};
  if (columns) return { columns: columns.map(idsOf), ...main };
  if (rows) return { rows: rows.map(idsOf), ...main };
  return { ...(layout === 'columns' || layout === 'compare' ? { columns: [idsOf(items)] } : { items: idsOf(items) }), ...main };
}

/** The column of a body item, as `widths` counts them. One list, such as a sequence that runs down, stands in the first. */
function columnOf({ snapshot, index }: Spot): number {
  if (snapshot.direction === 'down') return 0;
  if (!snapshot.columns) return index % (snapshot.widths?.length ?? 1);
  const ends = snapshot.columns.map((_, at) => snapshot.columns?.slice(0, at + 1).flat().length ?? 0);
  return ends.findIndex((end) => index < end);
}

/** The one item of a first row over longer ones. */
const isStripSpot = ({ snapshot, index }: Spot): boolean => index === 0 && snapshot.gridColumns === undefined && !snapshot.widths && snapshot.rows !== undefined && isStrip(snapshot.rows, 0);

/** The tightest cell of an element over its pictures. */
function roomOf(role: FitRole): Size | undefined {
  const cells = role.spots.filter(isTileSpot).flatMap((spot) => cellOf(spot) ?? []);
  return cells.length > 0 ? { width: Math.min(...cells.map((cell) => cell.width)), height: Math.min(...cells.map((cell) => cell.height)) } : undefined;
}

/** The shapes of special elements, picture by picture, as each of them says (`SpecialContent.fit`). */
export function fitSpecialPictures(roles: readonly FitRole[]): Map<number, Fits> {
  const fits = roles.flatMap((role, index) => (isSpecial(role.shape) ? role.spots.map((spot) => [spot.picture, [index, fitSpecial(role, spot)]] as const) : []));
  return fits.reduce((known, [picture, fit]) => known.set(picture, [...(known.get(picture) ?? []), [...fit]]), new Map<number, Fits>());
}

const fitSpecial = (role: FitRole, spot?: Spot): Fitted => specialOf(role.shape)?.fit({ ...role, spots: spot ? [spot] : [] }, spot && isTileSpot(spot) ? cellOf(spot) : undefined) ?? {};

/** Which texts take two lines, and the shape of a special element that has no place of its own in any picture. */
export function fitShapes(roles: readonly FitRole[]): Fitted[] {
  const fitted: Fitted[] = roles.map(() => ({}));
  const set = (index: number, fit: Fitted): void => {
    fitted[index] = fit;
  };
  const isCentred = centredTexts(roles);
  for (const peers of peerGroups(roles)) {
    const first = roles[peers[0] as number] as FitRole;
    if (first.shape.kind === 'card') continue;
    if (isSpecial(first.shape)) {
      for (const index of peers) set(index, fitSpecial(roles[index] as FitRole));
      continue;
    }
    for (const [index, fit] of fitTexts(roles, peers)) set(index, fit);
    for (const index of peers.filter(isCentred)) set(index, { ...fitted[index], isCentred: true });
  }
  return fitted;
}

/**
 * The shapes of the cards that stand by themselves, picture by picture, from what
 * that picture shows and nothing else. A label that takes two lines somewhere may
 * still stand on one where there is room: its card then keeps the height for one.
 */
export function fitCardPictures(roles: readonly FitRole[]): Map<number, Fits> {
  const cards = roles.flatMap((role, index) => (role.shape.kind === 'card' && role.parent === undefined ? [index] : []));
  const pictures = [...new Set(cards.flatMap((index) => (roles[index] as FitRole).spots.map((spot) => spot.picture)))].sort((a, b) => a - b);
  const fits = new Map(
    pictures.map((picture): [number, Fits] => {
      const standing = roles.map((role, index): FitRole => (cards.includes(index) ? standingIn(role, picture) : { ...role, spots: [] }));
      const isHere = (index: number): boolean => (standing[index] as FitRole).spots.length > 0;
      return [picture, peerGroups(standing).filter((peers) => peers.some((index) => cards.includes(index) && isHere(index))).flatMap((peers) => wholeFits(standing, peers))];
    }),
  );
  const wrapped = new Set([...fits.values()].flat().flatMap(([index, fit]) => (fit.lines ? [index] : [])));
  const inOne = ([index, fit]: Fits[number]): Fits[number] => [index, wrapped.has(index) && fit.variant === 'icon-top' && !fit.lines && fit.height === undefined ? { ...fit, height: TOP_HEIGHT.one } : fit];
  return new Map([...fits].map(([picture, each]) => [picture, each.map(inOne)]));
}

/** The element as one picture shows it: what it gets later takes no room yet. */
function standingIn(role: FitRole, picture: number): FitRole {
  const spots = role.spots.filter((spot) => spot.picture === picture);
  return { ...role, item: itemWith(role.item, spots[0] ?? {}), spots };
}

/**
 * Words without a card that have a caption in some picture, or stand beside some that
 * do: there all have room for one, so their labels are of one size and on one line.
 * In the other pictures they are as large as loose texts.
 */
export function fitTextPictures(roles: readonly FitRole[]): Map<number, Fits> {
  const texts = roles.flatMap((role, index) => (role.shape.kind === 'text' && role.shape.isCard ? [index] : []));
  const spots = texts.flatMap((index) => (roles[index] as FitRole).spots.map((spot) => ({ index, spot })));
  const hasRoom = captionRoom(roles);
  const wrapped = new Set(fitTexts(roles, texts).map(([index]) => index));
  return new Map(
    [...new Set(spots.map(({ spot }) => spot.picture))].map((picture) => {
      const here = spots.filter(({ spot }) => spot.picture === picture);
      const height = here.some(({ index }) => wrapped.has(index)) ? CAPTIONED_TEXT.two : CAPTIONED_TEXT.one;
      const width = textWidth(here.map(({ index, spot }) => ({ item: itemWith((roles[index] as FitRole).item, spot), ...(wrapped.has(index) ? { lines: 2 as const } : {}) })));
      return [picture, here.map(({ index, spot }): Fits[number] => [index, hasRoom(spot) ? { height, ...(width !== undefined ? { width } : {}) } : {}])];
    }),
  );
}

/** The width the words of a picture share when one of them has a chip: the widest of them with the room of its chip. Undefined without a chip. */
function textWidth(members: ReadonlyArray<{ item: MarkedItem; lines?: 2 }>): number | undefined {
  if (!members.some(({ item }) => item.status !== undefined || item.number !== undefined)) return undefined;
  const widths = members.map(({ item, lines }) => Math.max(textSize(item.label, LABEL_HEIGHT, lines).width, item.caption === undefined ? 0 : textSize(item.caption, CAPTION_HEIGHT).width) + (item.status === undefined ? 0 : flagRoomFor(flagWidthOf(item))) + (item.number === undefined ? 0 : NUMBER_ROOM));
  return Math.ceil(Math.max(...widths));
}

/** Whether a text has room for a caption where it stands: it has one, or a text beside it has. */
function captionRoom(roles: readonly FitRole[]): (spot: Spot) => boolean {
  const marked = new Set(roles.flatMap(({ shape, spots }) => (shape.kind === 'text' ? spots.filter((spot) => spot.region === 'body' && hasMarks(spot)) : [])).map(({ picture }) => picture));
  return (spot) => hasMarks(spot) || (spot.region === 'body' && marked.has(spot.picture));
}

/** Which texts stand in the middle over their caption: those with room for one in a picture that is no list. */
function centredTexts(roles: readonly FitRole[]): (index: number) => boolean {
  const hasRoom = captionRoom(roles);
  return (index) => {
    const { shape, spots } = roles[index] as FitRole;
    return shape.kind === 'text' && shape.isCard === true && !shape.isTitle && spots.some((spot) => hasRoom(spot) && layoutEntry(spot.snapshot)?.isList !== true);
  };
}

/** The fit of cards side by side; where their place has no cell to fill, the width of the widest label. */
function wholeFits(roles: readonly FitRole[], peers: readonly number[]): Fits {
  const shape = (roles[peers[0] as number] as FitRole).shape as CardShape;
  if (shape.variant === 'icon-left') return cellFits(roles, peers);
  const isTitle = (index: number): boolean => roles[index]?.spots.some(({ region }) => region === 'title') === true;
  const beside: CardShape = { ...shape, variant: 'icon-left' };
  return cellFits(roles, peers).map(([index, fit]) => [index, isTitle(index) ? { width: cardWidth(beside, (roles[index] as FitRole).item) - partsRoom(beside, (roles[index] as FitRole).item), variant: 'icon-left' } : { ...fit, variant: 'icon-top' }]);
}

function cellFits(roles: readonly FitRole[], peers: readonly number[]): Fits {
  const fits = fitCards(roles, peers);
  if (fits.length > 0) return fits;
  const widthOf = (index: number): number => cardWidth((roles[index] as FitRole).shape as CardShape, (roles[index] as FitRole).item);
  const isOwn = isLoose((roles[peers[0] as number] as FitRole).shape as CardShape);
  const widest = Math.max(...peers.map(widthOf));
  const height = captionedHeight(peers.map((index) => roles[index] as FitRole), () => false);
  return peers.map((index) => [index, { width: (isOwn ? widthOf(index) : widest) - partsRoom((roles[index] as FitRole).shape as CardShape, (roles[index] as FitRole).item), ...height }]);
}

/** Elements of one kind that ever stand together in cells of one size: they share a shape. A sub-item is fitted with its box. */
export function peerGroups(roles: readonly FitRole[]): number[][] {
  const places = roles.map(placesOf);
  return roles.reduce<number[][]>((groups, role, index) => {
    if (role.parent !== undefined || role.shape.kind === 'icon' || role.shape.kind === 'group') return groups;
    const isPeer = (other: number): boolean => lookOf(role) === lookOf(roles[other] as FitRole) && (places[index] ?? []).some((place) => places[other]?.some((each) => each.snapshot === place.snapshot && each.cell === place.cell));
    const joined = groups.filter((group) => group.some(isPeer));
    return [...groups.filter((group) => !joined.includes(group)), [...joined.flat(), index].sort((a, b) => a - b)];
  }, []);
}

const lookOf = ({ shape }: FitRole): string => (shape.kind === 'card' ? `${shape.variant} ${shape.surface}` : shape.kind);

/** Cells this close in size, in design pixels, count as equal: thirds are written 33, 33, 34. */
const SAME_CELL = 20;

/** The bodies it stands in, each with the size of its cell there, which decides its scale. */
function placesOf({ spots }: FitRole): Array<{ snapshot: SpecKeySnapshot; cell: string }> {
  return spots.flatMap((spot) => {
    if (spot.region !== 'body') return [];
    const cell = isTileSpot(spot) ? cellOf(spot) : undefined;
    // The rows of a grid scale by themselves; the columns of a picture keep one shape however many items they stack.
    const height = cell && layoutOf(spot.snapshot) === 'grid' ? Math.round(cell.height / SAME_CELL) : '';
    return [{ snapshot: spot.snapshot, cell: `${Math.round((cell?.width ?? 0) / SAME_CELL)} ${height}` }];
  });
}

export type Fits = Array<[index: number, fit: Fitted]>;

/** The largest scale up to `most` that `fits`, or the smallest there is. */
function largestScale(most: number, fits: (scale: number) => boolean): number {
  for (let scale = most; scale > LEAST_SCALE; scale -= SCALE_STEP) if (fits(scale)) return scale;
  return LEAST_SCALE;
}

/** One line where that reaches the aim, else two as far as the aim. */
function aimedScale(aim: { target: number; most: number }, canWrap: boolean, fits: (scale: number, lines: 1 | 2) => boolean): number {
  const one = largestScale(aim.most, (scale) => fits(scale, 1));
  if (one >= aim.target || !canWrap) return one;
  return Math.max(one, Math.min(aim.target, largestScale(aim.target, (scale) => fits(scale, 2))));
}

/** What the sizes of all pictures allow. A small picture asks for no room at all. */
function aimOf(members: readonly FitRole[]): Aim | undefined {
  const sizes = members.flatMap((role) => role.spots.filter(isTileSpot).map(sizeOf));
  const aims = sizes.flatMap((size) => (size === 'small' ? [] : [AIMS[size]]));
  if (sizes.length === 0 || aims.length < sizes.length) return undefined;
  return { target: Math.min(...aims.map((aim) => aim.target)), most: Math.min(...aims.map((aim) => aim.most)), label: Math.min(...aims.map((aim) => aim.label)) };
}

/** In a large cell the content of a tile grows with it, up to the largest label and never over the title. `font`: its type size at scale 1. */
function tileAim(aim: Aim, members: readonly FitRole[], font: number, label = LARGEST_LABEL): Aim {
  const isUnderTitle = members.some((role) => role.spots.some((spot) => isTileSpot(spot) && (spot.snapshot.title?.length ?? 0) > 0));
  return { ...aim, most: Math.max(aim.most, (isUnderTitle ? Math.min(TITLE_FONT, label) : label) / font) };
}

/** It also stands as a title, or alone: two lines would look wrong there. */
const standsAlone = (role: FitRole): boolean => role.spots.some((spot) => spot.region === 'title' || layoutOf(spot.snapshot) === 'center');

const rowHeight = (item: SpecItem): number => (item.icon ? ROW_HEIGHT.icon : ROW_HEIGHT.plain);
const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

/** A caption is under the label of a card of every look; a chip too, but only under that of an `icon-top` card: a one-row card has it at its right end. */
const hasCaption = ({ item }: FitRole): boolean => item.caption !== undefined;
const hasChipUnder = ({ item, shape }: FitRole): boolean => item.status !== undefined && shape.kind === 'card' && shape.variant === 'icon-top';

/** The height cards side by side share when one of them has a caption, or a chip under its label. `wraps`: whether a label takes two lines. */
function captionedHeight(members: readonly FitRole[], wraps: (role: FitRole) => boolean): { height?: number } {
  const hasChip = members.some(hasChipUnder);
  if (!members.some(hasCaption) && !hasChip) return {};
  const { shape } = members[0] as FitRole;
  const isTop = shape.kind === 'card' && shape.variant === 'icon-top';
  const heights = isTop ? (members.some(hasCaption) ? CAPTIONED_TOP : PLAIN_TOP) : CAPTIONED_ROW;
  return { height: (members.some(wraps) ? heights.two : heights.one) + (hasChip ? CHIP_ROOM : 0) };
}

function fitCards(roles: readonly FitRole[], peers: readonly number[]): Fits {
  const members = peers.map((index) => roles[index] as FitRole);
  const shape = members[0]?.shape as CardShape;
  const rooms = members.flatMap((role) => roomOf(role) ?? []);
  const aim = aimOf(members);
  if (shape.surface === 'none' && shape.variant === 'icon-left') return [];
  const need = (lines: 1 | 2): number => Math.max(...members.map(({ item }) => cardNeed(shape, item, lines)));
  const wraps = (width: number) => ({ item }: FitRole): boolean => labelNeed(shape, item, 1) > width;
  const fit = (width: number, height = captionedHeight(members, wraps(width)).height, isCentred = false): Fits =>
    peers.map((index, at) => {
      const { item } = members[at] as FitRole;
      return [index, { width: width - partsRoom(shape, item), ...(height !== undefined ? { height } : {}), ...(wraps(width)(members[at] as FitRole) ? { lines: 2 as const } : {}), ...(isCentred && !item.icon ? { isCentred } : {}) }];
    });
  if (rooms.length === 0 || !aim) {
    const isList = members.some((role) => role.spots.some((spot) => spot.region === 'body' && layoutOf(spot.snapshot) === 'column' && sizeOf(spot) !== 'small'));
    return shape.variant === 'icon-left' && isList ? fit(Math.max(COLUMN_WIDTH, need(1))) : [];
  }
  const room = { width: Math.min(...rooms.map((each) => each.width)), height: Math.min(...rooms.map((each) => each.height)) };
  const isTop = shape.variant === 'icon-top';
  const isOverRows = !isTop && members.every((role) => role.spots.filter(isTileSpot).every(isStripSpot));
  const least = Math.max(...members.map(({ item }) => (isOverRows ? (item.icon ? STRIP_HEIGHT.icon : STRIP_HEIGHT.plain) : rowHeight(item))));
  const heightOf = (lines: 1 | 2): number => captionedHeight(members, () => lines === 2).height ?? (isTop ? (lines === 2 ? TOP_HEIGHT.two : TOP_HEIGHT.one) : least);
  const isInRing = members.some((role) => role.spots.some((spot) => layoutOf(spot.snapshot) === 'ring'));
  const isTile = !isTop && !isInRing;
  const isWide = members.every((role) => role.spots.filter(isTileSpot).every((spot) => isWideTrack(spot.snapshot.widths, columnOf(spot))));
  const scale = aimedScale(isInRing ? aim : tileAim(aim, members, CARD_FONT, isTop && !isWide ? aim.label : LARGEST_LABEL), true, (by, lines) => need(lines) <= room.width / by && heightOf(lines) <= room.height / by);
  if (isTop) {
    const wide = Math.ceil(Math.max(need(2), Math.min(need(1), room.width / scale)));
    // All as high as one with two lines, so the icons of a row stand on one line.
    return fit(wide, captionedHeight(members, wraps(wide)).height ?? (need(1) > wide ? TOP_HEIGHT.two : undefined));
  }
  const widest = isOverRows ? Infinity : (MAX_WIDTH * MAX_WIDTH_SCALE) / Math.max(scale, MAX_WIDTH_SCALE);
  const width = Math.floor(clamp(room.width / scale, need(2), Math.max(need(2), widest)));
  const lowest = heightOf(members.some(wraps(width)) ? 2 : 1);
  return fit(width, isTile ? Math.floor(clamp(room.height / scale, lowest, Math.max(lowest, width * TILE_ASPECT))) : undefined, isTile);
}

/**
 * The shapes of the boxes and what they hold, picture by picture: a box has the room
 * its sub-items of that key snapshot need, so a later one cannot change it. Where a
 * box has no cell of its own (a title, a column) it keeps the shape it has while it
 * holds the same.
 */
export function fitBoxPictures(roles: readonly FitRole[], comesFrom: readonly number[]): Map<number, Fits> {
  const boxes = roles.flatMap((role, index) => (role.shape.kind === 'group' ? [index] : []));
  const pictures = [...new Set(boxes.flatMap((index) => (roles[index] as FitRole).spots.map((spot) => spot.picture)))].sort((a, b) => a - b);
  const run = (wrapped: ReadonlySet<number>): Map<number, Fits> => {
    const after = new Map<number, ReadonlyMap<number, string>>();
    return new Map(
      pictures.map((picture): [number, Fits] => {
        const held = new Map(stateBefore(after, comesFrom, picture));
        after.set(picture, held);
        const standing = roles.map((role, index): FitRole => ({ ...role, spots: boxes.includes(index) ? role.spots.filter((spot) => spot.picture === picture) : [] }));
        const holds = (index: number): number[] => roles.flatMap((role, at) => (role.parent === index && role.shownIn?.some(({ from, to }) => from <= picture && picture <= to) ? [at] : []));
        const isNew = (index: number): boolean => {
          const now = holds(index).join(' ');
          const isSame = held.get(index) === now;
          held.set(index, now);
          return !isSame;
        };
        const due = boxes.filter((index) => {
          const spot = standing[index]?.spots[0];
          return spot !== undefined && (isNew(index) || isTileSpot(spot));
        });
        return [picture, boxPeers(standing, due).flatMap((peers) => fitBoxes({ roles: standing, children: holds, canWrap: !peers.some((index) => standsAlone(roles[index] as FitRole)), wrapped }, peers))];
      }),
    );
  };
  // A label on two lines has them in the whole story, so its box keeps the room for them.
  const wrapped = (fits: ReadonlyMap<number, Fits>): ReadonlySet<number> => new Set([...fits.values()].flat().flatMap(([index, fit]) => (fit.lines ? [index] : [])));
  return run(wrapped(run(new Set())));
}

/** Boxes in cells of one size in one picture. */
function boxPeers(roles: readonly FitRole[], boxes: readonly number[]): number[][] {
  const groups = new Map<string, number[]>();
  for (const index of boxes) {
    const cell = placesOf(roles[index] as FitRole)[0]?.cell ?? `alone ${index}`;
    groups.set(cell, [...(groups.get(cell) ?? []), index]);
  }
  return [...groups.values()];
}

interface BoxPicture {
  roles: readonly FitRole[];
  /** The sub-items a box shows. */
  children: (box: number) => number[];
  canWrap: boolean;
  /** Labels on two lines, whatever this picture needs. */
  wrapped: ReadonlySet<number>;
}

/** Boxes share their width, and what they hold the shape of its row. */
function fitBoxes({ roles, children: holds, canWrap, wrapped }: BoxPicture, peers: readonly number[]): Fits {
  const members = peers.map((index) => roles[index] as FitRole);
  const rooms = members.flatMap((role) => roomOf(role) ?? []);
  const children = peers.map(holds);
  const items = children.flat().map((index) => (roles[index] as FitRole).item);
  const titleNeed = (lines: 1 | 2): number => Math.max(...members.map(({ item }) => groupWidthFor(item.label, lines, item.icon !== undefined)));
  const aim = aimOf(members);
  const most = Math.max(...children.map((each) => each.length));
  const least = Math.max(0, ...items.map(rowHeight));
  const rowShape: CardShape = { kind: 'card', variant: 'icon-left', surface: 'card', iconShape: 'circle' };
  if (rooms.length === 0 || !aim) {
    return peers.flatMap((index, at): Fits => {
      const own = children[at] ?? [];
      return [[index, { layout: own.length > BOX_COLUMN_MAX ? 'grid' : 'column', ...(titleNeed(1) > 360 ? { width: titleNeed(1) } : {}) }], ...own.map((child): [number, Fitted] => [child, { height: least }])];
    });
  }
  const room = { width: Math.min(...rooms.map((each) => each.width)), height: Math.min(...rooms.map((each) => each.height)) };
  const need = (lines: 1 | 2): number => Math.max(0, ...items.map((item) => cardNeed(rowShape, item, lines)));
  const inner = (by: number, layout: GroupLayout, lines: 1 | 2, count = most): Size => groupCell({ width: room.width / by, height: room.height / by }, count, layout, lines);
  const fits = (layout: GroupLayout) => (by: number, lines: 1 | 2): boolean => {
    const cell = inner(by, layout, lines);
    return titleNeed(lines) <= room.width / by && (most === 0 || (need(lines) <= cell.width && least <= cell.height));
  };
  const options = (most > BOX_COLUMN_MAX ? (['grid', 'column'] as const) : (['column'] as const)).map((layout) => ({ layout, scale: aimedScale(tileAim(aim, members, BOX_FONT), canWrap, fits(layout)) }));
  const { layout, scale } = options.reduce((best, option) => (option.scale > best.scale ? option : best));
  const width = Math.floor(Math.max(room.width / scale, titleNeed(2)));
  const hasTwoLines = (index: number): boolean => wrapped.has(index) || groupWidthFor((roles[index] as FitRole).item.label, 1, (roles[index] as FitRole).item.icon !== undefined) > width;
  const lines = peers.some(hasTwoLines) ? 2 : 1;
  const cell = inner(scale, layout, lines);
  const row = { width: Math.floor(Math.max(cell.width, need(2))), height: Math.floor(clamp(cell.height, least, Math.max(least, cell.width * ROW_ASPECT))) };
  const tile = Math.floor(Math.min(room.height / scale, width * TILE_ASPECT));
  return peers.flatMap((index, at): Fits => {
    const own = children[at] ?? [];
    const box: Fitted = { width, height: tile, layout: own.length > 1 ? layout : 'column', ...(hasTwoLines(index) ? { lines: 2 } : {}) };
    return [[index, box], ...own.map((child): [number, Fitted] => [child, { ...row, ...(labelNeed(rowShape, (roles[child] as FitRole).item, 1) > row.width ? { lines: 2 } : {}) }])];
  });
}

/** Words without a card take two lines when one would be smaller than natural where they first show, so a later picture does not change an approved one; or when a later one could not be read on one line. */
function fitTexts(roles: readonly FitRole[], peers: readonly number[]): Fits {
  return peers.flatMap((index): Fits => {
    const role = roles[index] as FitRole;
    if (role.shape.kind !== 'text' || role.shape.isTitle || !role.item.label.includes(' ')) return [];
    const natural = textSize(role.item.label, TEXT_HEIGHT).width;
    const isTight = (spots: readonly Spot[], least: number): boolean => {
      const standing = { ...role, spots };
      const room = roomOf(standing);
      return room !== undefined && aimOf([standing]) !== undefined && room.width / natural < least;
    };
    return isTight(role.spots.slice(0, 1), TEXT_ROOMY) || isTight(role.spots, MIN_TEXT / textFont(TEXT_HEIGHT)) ? [[index, { lines: 2 }]] : [];
  });
}

/** Natural box height of a text. */
const TEXT_HEIGHT = 110;
