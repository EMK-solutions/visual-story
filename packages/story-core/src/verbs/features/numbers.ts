import type { CastMention, CastPicture } from '../spec-cast';
import type { SpecFeature } from './types';

/** A box has no part for a badge. */
const isBox = ({ drawn }: CastMention): boolean => drawn.startsWith('box');

/** The items of a numbered picture that stand in a box. One message for all: the fix is the same. */
function boxIssues({ snapshot, items }: CastPicture): string[] {
  return snapshot.numbers === true && items.some(isBox) ? ['numbers need look icon-label or icon-top, not box'] : [];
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
  issues: (picture, before) => [...boxIssues(picture), ...placeIssues(picture, before)],
};
