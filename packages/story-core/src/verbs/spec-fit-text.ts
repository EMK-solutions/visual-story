import { layoutEntry } from '../layouts/catalogue';
import { CAPTION_EXTRA, CAPTIONED_TEXT, CAPTION_HEIGHT, LABEL_HEIGHT, UNCAPTIONED_TEXT } from './card-text';
import { NUMBER_ROOM, flagRoomFor } from './card-marks';
import { textFont, textSize } from './children';
import { MIN_TEXT } from './place-size';
import { flagWidthOf } from './spec-content';
import { aimOf, fitSpecial, peerGroups, roomOf, withOneLineCaptions, type FitRole, type Fits, type Fitted, type Spot } from './spec-fit';
import { hasMarks, itemWith, type MarkedItem } from './spec-marks';
import { isSpecial } from './spec-special';

/** The fit of words without a card: how many lines a label and its caption take, and the room a picture gives them. */

/** A text this much under its natural size takes two lines when it can. */
const TEXT_ROOMY = 1;
/** Natural box height of a text. */
const TEXT_HEIGHT = 110;

/** Which texts take two lines, and the shape of a special element that has no place of its own in any picture. */
export function fitShapes(roles: readonly FitRole[]): Fitted[] {
  const fitted: Fitted[] = roles.map(() => ({}));
  const set = (index: number, fit: Fitted): void => {
    fitted[index] = fit;
  };
  const isCentred = centredTexts(roles);
  const isWrapped = captionWraps(roles);
  for (const peers of peerGroups(roles)) {
    const first = roles[peers[0] as number] as FitRole;
    if (first.shape.kind === 'card') continue;
    if (isSpecial(first.shape)) {
      for (const index of peers) set(index, fitSpecial(roles[index] as FitRole));
      continue;
    }
    for (const [index, fit] of fitTexts(roles, peers)) set(index, fit);
    for (const index of peers.filter(isCentred)) set(index, { ...fitted[index], isCentred: true });
    for (const index of peers.filter((each) => isWrapped(each))) set(index, { ...fitted[index], captionLines: 2 });
  }
  return fitted;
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
  const isWrapped = captionWraps(roles);
  const fits = new Map(
    [...new Set(spots.map(({ spot }) => spot.picture))].map((picture) => {
      const here = spots.filter(({ spot }) => spot.picture === picture);
      const captioned = here.filter(({ spot }) => spot.caption !== undefined);
      const heights = captioned.length > 0 ? CAPTIONED_TEXT : UNCAPTIONED_TEXT;
      const height = (here.some(({ index }) => wrapped.has(index)) ? heights.two : heights.one) + (captioned.some(({ index }) => isWrapped(index, picture)) ? CAPTION_EXTRA : 0);
      const width = textWidth(here.map(({ index, spot }) => ({ item: { ...itemWith((roles[index] as FitRole).item, spot), ...(isWrapped(index, picture) ? { captionLines: 2 as const } : {}) }, ...(wrapped.has(index) ? { lines: 2 as const } : {}) })));
      return [picture, here.map(({ index, spot }): Fits[number] => [index, hasRoom(spot) ? { height, ...(width !== undefined ? { width } : {}), ...(isWrapped(index, picture) ? { captionLines: 2 } : {}) } : {}])];
    }),
  );
  return withOneLineCaptions(roles, fits);
}

/** The width the words of a picture share when one of them has a chip: the widest of them with the room of its chip. Undefined without a chip. */
function textWidth(members: ReadonlyArray<{ item: MarkedItem; lines?: 2 }>): number | undefined {
  if (!members.some(({ item }) => item.status !== undefined || item.number !== undefined)) return undefined;
  const widths = members.map(({ item, lines }) => Math.max(textSize(item.label, LABEL_HEIGHT, lines).width, item.caption === undefined ? 0 : textSize(item.caption, CAPTION_HEIGHT, item.captionLines).width) + (item.status === undefined ? 0 : flagRoomFor(flagWidthOf(item))) + (item.number === undefined ? 0 : NUMBER_ROOM));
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

/** Whether the caption of a text takes two lines in a picture, or in any: on one it would keep the label smaller than a text aims for, as it is wider than its cell then. */
function captionWraps(roles: readonly FitRole[]): (index: number, picture?: number) => boolean {
  const wrapsAt = (role: FitRole, spot: Spot): boolean => {
    const [room, aim] = [roomOf({ ...role, spots: [spot] }), aimOf([{ ...role, spots: [spot] }])];
    return room !== undefined && aim !== undefined && textSize(role.item.caption ?? '', CAPTION_HEIGHT).width * aim.target > room.width;
  };
  return (index, picture) => {
    const role = roles[index] as FitRole;
    const { item, shape, spots } = role;
    if (shape.kind !== 'text' || !shape.isCard || !item.caption?.includes(' ')) return false;
    return spots.some((spot) => spot.caption !== undefined && (picture === undefined || spot.picture === picture) && wrapsAt(role, spot));
  };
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
