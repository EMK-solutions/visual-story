import { bodyItems, type SpecItem } from '../../storyboard-spec';
import type { CastMention, CastPicture } from '../spec-cast';
import { boxSource, cardAdvice, placesOf } from './box-source';

type Key = 'caption' | 'status';

const isAsked = (written: SpecItem | undefined, key: Key): boolean => written?.[key] !== undefined;

/** The places that have no room for a caption or a status: a box, what it holds, and the title. `all`: every picture of the story. */
export function boxIssues(picture: CastPicture, key: Key, all: readonly CastPicture[]): string[] {
  const { snapshot, written, title } = picture;
  const earlier = all.slice(0, Math.max(0, all.indexOf(picture)));
  const isTold = (id: string): boolean => earlier.some((each) => boxesWith(each, key).some((mention) => mention.id === id));
  const boxes = boxesWith(picture, key).filter(({ id }) => !isTold(id));
  // One that has it already keeps it as it moves up, and may say so.
  const isComing = ({ isNew, isCaptionNew, isStatusNew }: CastMention): boolean => isNew || (key === 'caption' ? isCaptionNew : isStatusNew) === true;
  const titles = title.filter((mention, index) => isAsked(snapshot.title?.[index], key) && isComing(mention)).map(({ item }) => item.label);
  return [
    ...boxes.map((mention) => boxIssue(mention, picture, key, all)),
    ...pointsWith(picture, key).filter(({ place }) => !earlier.some((each) => pointsWith(each, key).some((point) => point.place === place))).map(({ label }) => `"${label}" is a point and can't have a ${key}; leave it out, or write it in the point`),
    ...bodyItems(snapshot).flatMap(({ label, subItems = [] }, index) =>
      subItems.filter((item) => !isList(picture.items[index]) && isAsked(item, key)).map((item) => `"${item.label}" can't have a ${key} in a box; ${written ? `it stands in "${label}", so leave it out` : 'use look icon-label, icon-top or text'}`),
    ),
    ...titles.map((label) => `"${label}" can't have a ${key} in the title; leave it out${written ? '' : ', or list it in items'}`),
  ];
}

/** A label with points under it (`look: text` in a list). */
const isList = (mention: CastMention | undefined): boolean => mention?.look === 'list';

/** The points that are given the mark in this picture, each with the element it stands under and its label. */
function pointsWith({ snapshot, items }: CastPicture, key: Key): Array<{ place: string; label: string }> {
  return bodyItems(snapshot).flatMap(({ subItems = [] }, index) =>
    isList(items[index]) ? subItems.filter((item) => isAsked(item, key)).map(({ label }) => ({ place: `${items[index]?.id} ${label.toLowerCase()}`, label })) : [],
  );
}

/** What stands as a box, or as the label of one, and is given the mark in this picture. */
function boxesWith({ snapshot, main, items }: CastPicture, key: Key): CastMention[] {
  const body = bodyItems(snapshot);
  return [...(main && isAsked(snapshot.main, key) && hasNoRoom(main) ? [main] : []), ...items.filter((mention, index) => isAsked(body[index], key) && hasNoRoom(mention))];
}

/** The element can have the mark when it is no box, and what makes it one may stand in another key snapshot. */
function boxIssue({ id, item }: CastMention, picture: CastPicture, key: Key, all: readonly CastPicture[]): string {
  const { holder, setters } = boxSource(id, all);
  if (holder && isList(holder.items.find((each) => each.id === id))) return `"${item.label}" can't have a ${key}, as it has points under it${holder === picture ? '' : ` in ${holder.label}`}; ${key === 'caption' ? 'write it as a point' : 'leave it out, or say it in a point'}`;
  if (holder) return `"${item.label}" can't have a ${key}, as it is a box with sub-items${holder === picture ? '' : ` in ${holder.label}`}; leave the ${key} out`;
  const others = setters.filter((each) => each !== picture);
  if (others.length === 0) return `"${item.label}" can't have a ${key} in a box; use look icon-label, icon-top or text`;
  return `"${item.label}" can't have a ${key}, as ${placesOf(setters)} ${setters.length === 1 ? 'draws' : 'draw'} it as a box; ${cardAdvice(setters)}, or leave the ${key} out`;
}

/** A box, a label with points, or the label of one alone: none has a part for it. */
const hasNoRoom = ({ drawn, look, shows }: CastMention): boolean => drawn.startsWith('box') || look === 'list' || (look === 'text' && shows === 'title');
