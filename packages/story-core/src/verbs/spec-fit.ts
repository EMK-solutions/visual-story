import { layoutEntry } from '../layouts/catalogue';
import { bodyItems, bodyLists, layoutOf, type SpecItem, type SpecKeySnapshot, type SpecSize } from '../storyboard-spec';
import type { GroupLayout } from '../types';
import type { Size } from './arrange';
import { CHIP_HEIGHT, TOP_CHIP_ROOM, UNDER_CHIP_ROOM } from './card-marks';
import { CAPTIONED_ROW, CAPTIONED_TOP, CAPTION_EXTRA } from './card-text';
import { groupCell, groupWidthFor } from './children';
import { cellSizes, isStrip, isWideTrack } from './place-layouts';
import { regionAreas } from './place-regions';
import type { PlaceBody } from './place-types';
import { CHIP_FONT, LARGEST_LABEL, LOOSE_LABEL, MIN_TEXT } from './place-size';
import { cardNeed, cardWidth, isLoose, labelNeed, partsRoom, type CardShape, type ElementShape } from './spec-content';
import { itemWith, type MarkedItem, type Marks } from './spec-marks';
import { isSpecial, specialOf } from './spec-special';
import { stateBefore } from './spec-views';
import { besideFits, hasWrittenLook } from './step-cards';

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
  /** The caption may take two lines. */
  captionLines?: 2;
  /** In another picture the caption takes two lines, and here it has one. */
  isCaptionOneLine?: true;
  /** The chip of its status stands under the words of a one-row card. */
  isFlagUnder?: true;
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
  /** The pictures it shows in, as first and last numbers. */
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
/** A caption takes two lines when all cards get at least this much larger by it. */
const WRAP_GAIN = 1.1;
/** More children than this may stand in a grid in their box. */
const BOX_COLUMN_MAX = 3;

export const isTileSpot = ({ snapshot, region }: Spot): boolean => region === 'body' && layoutEntry(snapshot)?.isTiled === true;
const sizeOf = ({ snapshot }: Spot): SpecSize => snapshot.size ?? layoutEntry(snapshot)?.defaults.size ?? 'normal';

/** The cell of a body item on the frame. Undefined when the fields of the key snapshot do not agree; the checker says so. */
function cellOf({ snapshot, index }: Spot): Size | undefined {
  const area = regionAreas(FRAME, (snapshot.title?.length ?? 0) > 0).body;
  if (layoutOf(snapshot) === 'ring') return { width: area.width * RING_SHARE, height: area.height / 3 };
  const { at, gridColumns, widths, heights, headers, direction } = snapshot;
  const hasHeaders = (headers?.length ?? 0) > 0;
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
export function roomOf(role: FitRole): Size | undefined {
  const cells = role.spots.filter(isTileSpot).flatMap((spot) => cellOf(spot) ?? []);
  return cells.length > 0 ? { width: Math.min(...cells.map((cell) => cell.width)), height: Math.min(...cells.map((cell) => cell.height)) } : undefined;
}

/** The shapes of special elements, picture by picture, as each of them says (`SpecialContent.fit`). */
export function fitSpecialPictures(roles: readonly FitRole[]): Map<number, Fits> {
  const fits = roles.flatMap((role, index) => (isSpecial(role.shape) ? role.spots.map((spot) => [spot.picture, [index, fitSpecial(role, spot)]] as const) : []));
  return fits.reduce((known, [picture, fit]) => known.set(picture, [...(known.get(picture) ?? []), [...fit]]), new Map<number, Fits>());
}

export const fitSpecial = (role: FitRole, spot?: Spot): Fitted => specialOf(role.shape)?.fit({ ...role, spots: spot ? [spot] : [] }, spot && isTileSpot(spot) ? cellOf(spot) : undefined) ?? {};

/**
 * The shapes of the cards that stand by themselves, picture by picture, from what
 * that picture shows and nothing else. A label that takes two lines somewhere may
 * still stand on one where there is room: its card then keeps the height for one.
 */
export function fitCardPictures(roles: readonly FitRole[]): Map<number, Fits> {
  const cards = roles.flatMap((role, index) => (role.shape.kind === 'card' && role.parent === undefined ? [index] : []));
  return withOneLineCaptions(roles, cardPictures(roles, cards));
}

/** A caption on two lines in one picture has one wherever it has room: a later picture does not change an approved one. */
export function withOneLineCaptions(roles: readonly FitRole[], pictures: Map<number, Fits>): Map<number, Fits> {
  const wrapped = new Set([...pictures.values()].flat().flatMap(([index, fit]) => (fit.captionLines ? [index] : [])));
  const hasCaptionIn = (index: number, picture: number): boolean => roles[index]?.spots.some((spot) => spot.picture === picture && spot.caption !== undefined) === true;
  return new Map([...pictures].map(([picture, fits]) => [picture, fits.map(([index, fit]): Fits[number] => [index, wrapped.has(index) && !fit.captionLines && hasCaptionIn(index, picture) ? { ...fit, isCaptionOneLine: true } : fit])]));
}

const withCaptionLines = (role: FitRole): FitRole => ({ ...role, item: { ...role.item, captionLines: 2 } });

function cardPictures(roles: readonly FitRole[], cards: readonly number[]): Map<number, Fits> {
  const pictures = [...new Set(cards.flatMap((index) => (roles[index] as FitRole).spots.map((spot) => spot.picture)))].sort((a, b) => a - b);
  const fits = new Map(
    pictures.map((picture): [number, Fits] => {
      const standing = roles.map((role, index): FitRole => (cards.includes(index) ? standingIn(role, picture) : { ...role, spots: [] }));
      const isHere = (index: number): boolean => (standing[index] as FitRole).spots.length > 0;
      const groups = peerGroups(standing).filter((peers) => peers.some((index) => cards.includes(index) && isHere(index)));
      return [picture, groups.flatMap((peers) => {
        const isOwn = peers.some((index) => hasWrittenLook(roles[index] as FitRole, picture));
        return (isOwn ? undefined : besideFits(peers, standing)) ?? wholeFits(standing, peers, evenIn(standing, groups, peers));
      })];
    }),
  );
  const wrapped = new Set([...fits.values()].flat().flatMap(([index, fit]) => (fit.lines ? [index] : [])));
  const inOne = ([index, fit]: Fits[number]): Fits[number] => [index, wrapped.has(index) && fit.variant === 'icon-top' && !fit.lines && fit.height === undefined ? { ...fit, height: TOP_HEIGHT.one } : fit];
  return new Map([...fits].map(([picture, each]) => [picture, each.map(inOne)]));
}

/** The element as one picture shows it: what it gets later takes no room yet. */
export function standingIn(role: FitRole, picture: number): FitRole {
  const spots = role.spots.filter((spot) => spot.picture === picture);
  return { ...role, item: itemWith(role.item, spots[0] ?? {}), spots };
}

/** The fit of cards side by side; where their place has no cell to fill, the width of the widest label. */
function wholeFits(roles: readonly FitRole[], peers: readonly number[], even?: Even): Fits {
  const shape = (roles[peers[0] as number] as FitRole).shape as CardShape;
  if (shape.variant === 'icon-left') return cellFits(roles, peers, even);
  const isTitle = (index: number): boolean => roles[index]?.spots.some(({ region }) => region === 'title') === true;
  const beside: CardShape = { ...shape, variant: 'icon-left' };
  return cellFits(roles, peers, even).map(([index, fit]) => [index, isTitle(index) ? { width: cardWidth(beside, (roles[index] as FitRole).item) - partsRoom(beside, (roles[index] as FitRole).item), variant: 'icon-left' } : { ...fit, variant: 'icon-top' }]);
}

function cellFits(roles: readonly FitRole[], peers: readonly number[], even?: Even): Fits {
  const fits = fitCards(roles, peers, even);
  if (fits.length > 0) return fits;
  const widthOf = (index: number): number => cardWidth((roles[index] as FitRole).shape as CardShape, (roles[index] as FitRole).item);
  const isOwn = isLoose((roles[peers[0] as number] as FitRole).shape as CardShape);
  const widest = Math.max(...peers.map(widthOf));
  const height = captionedHeight(peers.map((index) => roles[index] as FitRole), () => false);
  return peers.map((index) => [index, { width: (isOwn ? widthOf(index) : widest) - partsRoom((roles[index] as FitRole).shape as CardShape, (roles[index] as FitRole).item), ...height, ...(isBareCentred(roles[index] as FitRole) ? { isCentred: true } : {}) }]);
}

/** A card without an icon at the top of a tree or in a cycle: its label stands in the middle, as in the cards of a layout with cells. */
const isBareCentred = ({ item, spots }: FitRole): boolean => !item.icon && item.number === undefined && spots.length > 0 && spots.every(({ region, snapshot }) => (region === 'main' && layoutOf(snapshot) === 'tree') || (region === 'body' && layoutOf(snapshot) === 'cycle'));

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
export function aimOf(members: readonly FitRole[]): Aim | undefined {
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

/** A caption is under the label of a card of every look; a chip too under that of an `icon-top` card, while a one-row card has it at its right end until it is too narrow (`withChipsUnder`). */
const hasCaption = ({ item }: FitRole): boolean => item.caption !== undefined;
const hasChipUnder = ({ item, shape }: FitRole): boolean => item.status !== undefined && shape.kind === 'card' && (shape.variant === 'icon-top' || item.isFlagUnder === true);

/** The height cards side by side share when one of them has a caption, or a chip under its label. `wraps`: whether a label takes two lines. */
function captionedHeight(members: readonly FitRole[], wraps: (role: FitRole) => boolean): { height?: number } {
  const hasChip = members.some(hasChipUnder);
  if (!members.some(hasCaption) && !hasChip) return {};
  const { shape } = members[0] as FitRole;
  const isTop = shape.kind === 'card' && shape.variant === 'icon-top';
  const heights = isTop ? (members.some(hasCaption) ? CAPTIONED_TOP : PLAIN_TOP) : CAPTIONED_ROW;
  return { height: (members.some(wraps) ? heights.two : heights.one) + (hasChip ? (isTop ? TOP_CHIP_ROOM : UNDER_CHIP_ROOM) : 0) + (members.some(({ item }) => item.caption !== undefined && item.captionLines) ? CAPTION_EXTRA : 0) };
}

/** How the cards of one shape fit the tightest cell they stand in. */
interface CardRoom {
  shape: CardShape;
  room: Size;
  aim: Aim;
  isOverRows: boolean;
  isInRing: boolean;
}

export const neededBy = (shape: CardShape, members: readonly FitRole[]) => (lines: 1 | 2): number => Math.max(...members.map(({ item }) => cardNeed(shape, item, lines)));

/** The height the cards share with a label of one line or two. */
function sharedHeight(members: readonly FitRole[], { shape, isOverRows }: CardRoom, lines: 1 | 2): number {
  const least = Math.max(...members.map(({ item }) => (isOverRows ? (item.icon ? STRIP_HEIGHT.icon : STRIP_HEIGHT.plain) : rowHeight(item))));
  return captionedHeight(members, () => lines === 2).height ?? (shape.variant === 'icon-top' ? (lines === 2 ? TOP_HEIGHT.two : TOP_HEIGHT.one) : least);
}

/** The scale the cell gives them. */
function cardScale(members: readonly FitRole[], cards: CardRoom): number {
  const { shape, room, aim, isInRing } = cards;
  const need = neededBy(shape, members);
  const isWide = members.every((role) => role.spots.filter(isTileSpot).every((spot) => isWideTrack(spot.snapshot.widths, columnOf(spot))));
  const own = isInRing ? aim : tileAim(aim, members, CARD_FONT, shape.variant === 'icon-top' && !isWide ? aim.label : LARGEST_LABEL);
  return aimedScale(own, true, (by, lines) => need(lines) <= room.width / by && sharedHeight(members, cards, lines) <= room.height / by);
}

/** The cards as they are, or with captions on two lines where one line would keep all of them smaller than they aim for. */
function withWrappedCaptions(members: readonly FitRole[], cards: CardRoom): readonly FitRole[] {
  const scale = cardScale(members, cards);
  const all = members.map((role) => (role.item.caption?.includes(' ') ? withCaptionLines(role) : role));
  const wrapped = scale < cards.aim.target ? cardScale(all, cards) : 0;
  if (wrapped < scale * WRAP_GAIN) return members;
  const width = cards.room.width / wrapped;
  return members.map((role, at) => (cardNeed(cards.shape, role.item, 2) > width ? (all[at] as FitRole) : role));
}

/** The smallest scale at which the chip at the right end of a one-row card can be read. */
const LEAST_CHIP_SCALE = MIN_TEXT / (CHIP_FONT * CHIP_HEIGHT);

/** Cards so narrow that a chip beside their label could not be read have it under the words, when they are larger by it. */
function withChipsUnder(given: readonly FitRole[], cards: CardRoom): readonly FitRole[] {
  const beside = withWrappedCaptions(given, cards);
  const scale = cardScale(beside, cards);
  if (cards.shape.variant === 'icon-top' || scale >= LEAST_CHIP_SCALE || !given.some(({ item }) => item.status !== undefined)) return beside;
  const under = withWrappedCaptions(given.map((role): FitRole => (role.item.status === undefined ? role : { ...role, item: { ...role.item, isFlagUnder: true } })), cards);
  return cardScale(under, cards) > scale ? under : beside;
}

/** Cards that share a shape, with what they have room for. */
interface CardPeers {
  members: readonly FitRole[];
  cards: CardRoom;
  scale: number;
}

export function cardPeers(given: readonly FitRole[]): CardPeers | undefined {
  const shape = given[0]?.shape as CardShape;
  const rooms = given.flatMap((role) => roomOf(role) ?? []);
  const aim = aimOf(given);
  if (rooms.length === 0 || !aim) return undefined;
  const room = { width: Math.min(...rooms.map((each) => each.width)), height: Math.min(...rooms.map((each) => each.height)) };
  const isOverRows = shape.variant !== 'icon-top' && given.every((role) => role.spots.filter(isTileSpot).every(isStripSpot));
  const isInRing = given.some((role) => role.spots.some((spot) => layoutOf(spot.snapshot) === 'ring'));
  const cards: CardRoom = { shape, room, aim, isOverRows, isInRing };
  const members = withChipsUnder(given, cards);
  return { members, cards, scale: cardScale(members, cards) };
}

const hasTwoLines = (shape: CardShape, width: number) => ({ item }: FitRole): boolean => labelNeed(shape, item, 1) > width;

/** The size the cards share at a scale. Omitted `height`: what their words take. */
function sharedSize({ members, cards }: CardPeers, scale: number): { width: number; height?: number } {
  const { shape, room, isOverRows, isInRing } = cards;
  const need = neededBy(shape, members);
  if (shape.variant === 'icon-top') {
    const width = Math.ceil(Math.max(need(2), Math.min(need(1), room.width / scale)));
    // All as high as one with two lines, so the icons of a row stand on one line.
    const height = captionedHeight(members, hasTwoLines(shape, width)).height ?? (need(1) > width ? TOP_HEIGHT.two : undefined);
    return { width, ...(height !== undefined ? { height } : {}) };
  }
  const widest = isOverRows ? Infinity : (MAX_WIDTH * MAX_WIDTH_SCALE) / Math.max(scale, MAX_WIDTH_SCALE);
  const width = Math.floor(clamp(room.width / scale, need(2), Math.max(need(2), widest)));
  const lowest = sharedHeight(members, cards, members.some(hasTwoLines(shape, width)) ? 2 : 1);
  return { width, ...(isInRing ? {} : { height: Math.floor(clamp(room.height / scale, lowest, Math.max(lowest, width * TILE_ASPECT))) }) };
}

/** What the cards of both columns of `compare` share, however wide each column is. */
interface Even {
  scale: number;
  height: number;
}

function evenIn(roles: readonly FitRole[], groups: ReadonlyArray<readonly number[]>, peers: readonly number[]): Even | undefined {
  const rolesOf = (group: readonly number[]): FitRole[] => group.map((index) => roles[index] as FitRole).filter(({ spots }) => spots.some(isTileSpot));
  const isSide = (role: FitRole | undefined): role is FitRole => role?.shape.kind === 'card' && role.spots.some((spot) => layoutOf(spot.snapshot) === 'compare');
  const first = rolesOf(peers)[0];
  if (!isSide(first)) return undefined;
  const sides = groups.map(rolesOf).filter((group) => isSide(group[0]) && lookOf(group[0]) === lookOf(first)).flatMap((group) => cardPeers(group) ?? []);
  if (sides.length < 2) return undefined;
  const scale = Math.min(...sides.map((side) => side.scale));
  return { scale, height: Math.max(...sides.map((side) => sharedSize(side, scale).height ?? TOP_HEIGHT.one)) };
}

function fitCards(roles: readonly FitRole[], peers: readonly number[], even?: Even): Fits {
  const given = peers.map((index) => roles[index] as FitRole);
  const shape = given[0]?.shape as CardShape;
  if (shape.surface === 'none' && shape.variant === 'icon-left') return [];
  const found = cardPeers(given);
  if (!found) {
    const isList = given.some((role) => role.spots.some((spot) => spot.region === 'body' && layoutOf(spot.snapshot) === 'column' && sizeOf(spot) !== 'small'));
    return shape.variant === 'icon-left' && isList ? shapedFits(peers, given, shape, { width: Math.max(COLUMN_WIDTH, neededBy(shape, given)(1)) }) : [];
  }
  const size = { ...sharedSize(found, even?.scale ?? found.scale), ...(even ? { height: even.height } : {}) };
  return shapedFits(peers, found.members, shape, shape.variant === 'icon-top' ? size : { ...size, ...(found.cards.isInRing ? {} : { isCentred: true }) });
}

/** The fit of every card, of one `width` and `height`. Omitted `height`: what its words take. `isCentred`: labels without an icon stand in the middle, but for a picture with numbers: there they line up beside the badges. */
export function shapedFits(peers: readonly number[], members: readonly FitRole[], shape: CardShape, { width, height: given, isCentred = false }: { width: number; height?: number; isCentred?: boolean }): Fits {
  const wraps = ({ item }: FitRole): boolean => labelNeed(shape, item, 1) > width;
  const height = given ?? captionedHeight(members, wraps).height;
  const isNumbered = members.some(({ item }) => item.number !== undefined);
  return peers.map((index, at) => {
    const { item } = members[at] as FitRole;
    return [index, { width: width - partsRoom(shape, item), ...(height !== undefined ? { height } : {}), ...(wraps(members[at] as FitRole) ? { lines: 2 as const } : {}), ...(item.captionLines ? { captionLines: item.captionLines } : {}), ...(item.isFlagUnder ? { isFlagUnder: item.isFlagUnder } : {}), ...(isCentred && !isNumbered && !item.icon ? { isCentred } : {}) }];
  });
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
