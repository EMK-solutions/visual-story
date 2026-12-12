import type { CastMention, CastPicture } from '../spec-cast';
import { boxSource, cardAdvice, placesOf } from './box-source';
import type { SpecFeature } from './types';

/** A box has no part for a badge. */
const isBox = ({ drawn }: CastMention): boolean => drawn.startsWith('box');

/** The items of a numbered picture that stand in a box. One message for all that are boxes for one reason: the fix is the same. */
function boxIssues(picture: CastPicture, all: readonly CastPicture[]): string[] {
  if (picture.snapshot.numbers !== true) return [];
  const boxes = picture.items.filter(isBox).map(({ id, item }) => ({ label: `"${item.label}"`, ...boxSource(id, all) }));
  const holders = boxes.filter(({ holder }) => holder).map(({ label }) => label);
  const plain = boxes.filter(({ holder }) => !holder);
  const setters = all.filter((each) => plain.some((box) => box.setters.includes(each)));
  const isElsewhere = setters.some((each) => each !== picture);
  return [
    ...(holders.length > 0 ? [`${holders.join(', ')} ${holders.length === 1 ? 'is a box' : 'are boxes'} with sub-items, which can't have a number; leave numbers out`] : []),
    ...(plain.length > 0 ? [isElsewhere ? `${plain.map(({ label }) => label).join(', ')} can't have a number, as ${placesOf(setters)} ${setters.length === 1 ? 'draws' : 'draw'} ${plain.length === 1 ? 'it as a box' : 'them as boxes'}; ${cardAdvice(setters)}, or leave numbers out` : 'numbers need look icon-label or icon-top, not box'] : []),
  ];
}

/**
 * An item that is on screen has the number of its first picture, and its place in this
 * one is its index: the two must agree, or the badge would say a wrong place.
 */
function placeIssues({ snapshot, items }: CastPicture, before: CastPicture | undefined): string[] {
  if (snapshot.numbers !== true) return [];
  return items.flatMap(({ id, item, number }, index) => {
    if (number === undefined || number === index + 1) return [];
    const was = before?.items.find((each) => each.id === id && each.number === number) ? before.label : 'an earlier picture';
    return [`"${item.label}" was number ${number} in ${was} and would be ${index + 1} here; leave numbers out in one of the two`];
  });
}

/** A badge on every item with its place in the list. */
export const NUMBERS: SpecFeature = {
  name: 'numbers',
  isUsed: (snapshot) => snapshot.numbers === true,
  issues: (picture, before, all) => [...boxIssues(picture, all), ...placeIssues(picture, before)],
};
