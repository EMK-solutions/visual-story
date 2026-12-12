import { bodyItems, bodyLists, layoutOf } from '../../storyboard-spec';
import { POINT_HEIGHT, bareListHeight } from '../bare-list';
import { textFont } from '../children';
import { regionAreas } from '../place-regions';
import { MIN_TEXT } from '../place-size';
import type { CastBodyItem, CastPicture } from '../spec-cast';
import type { SpecFeature } from './types';

const FRAME = { x: 0, y: 0, width: 1920, height: 1080 };
/** The least space between two items of a list. */
const ITEM_GAP = 24;
/** The scale at which a point can just be read. */
const LEAST_SCALE = MIN_TEXT / textFont(POINT_HEIGHT);

/** A label with points has no part for a badge. Its caption and status are refused with those of a box (`marks.ts`). */
function numberIssues({ snapshot, items }: CastPicture, all: readonly CastPicture[]): string[] {
  if (snapshot.numbers !== true) return [];
  const lists = new Set(all.flatMap((each) => each.items).filter(({ look }) => look === 'list').map(({ id }) => id));
  const listed = items.filter(({ id }) => lists.has(id)).map(({ item }) => `"${item.label}"`);
  return listed.length === 0 ? [] : [`${listed.join(', ')} ${listed.length === 1 ? 'has' : 'have'} points under ${listed.length === 1 ? 'it' : 'them'} and can't have a number; leave numbers out`];
}

const heightOf = (stack: readonly CastBodyItem[]): number => stack.reduce((sum, { look, holds }) => sum + bareListHeight(look === 'list' ? holds.length : 0), 0);

/** More points under one another than can be read. Whatever else keeps them small is for the engine to say. */
function roomIssues({ snapshot, items }: CastPicture): string[] {
  const room = regionAreas(FRAME, (snapshot.title?.length ?? 0) > 0).body.height;
  const ends = bodyLists(snapshot).reduce<number[]>((sums, list) => [...sums, (sums.at(-1) ?? 0) + list.length], []);
  const stacks = ends.map((end, index) => items.slice(ends[index - 1] ?? 0, end));
  const isFull = (stack: readonly CastBodyItem[]): boolean => stack.some(({ look }) => look === 'list') && heightOf(stack) * LEAST_SCALE + ITEM_GAP * (stack.length - 1) > room;
  const full = stacks.filter(isFull).sort((a, b) => heightOf(b) - heightOf(a))[0];
  if (!full) return [];
  const count = full.filter(({ look }) => look === 'list').flatMap(({ holds }) => holds).length;
  const isOneColumn = layoutOf(snapshot) === 'column' || layoutOf(snapshot) === 'sidebar';
  return [`${full.length} item${full.length === 1 ? '' : 's'} with ${count} points under one another can't be read; use ${isOneColumn ? 'columns, or ' : ''}fewer points`];
}

/** Sub-items with `look: text` in a list: smaller points under their item, with a bullet. */
export const SUB_BULLETS: SpecFeature = {
  name: 'sub-items with look: text',
  isUsed: (snapshot) => snapshot.look === 'text' && bodyItems(snapshot).some(({ subItems }) => (subItems?.length ?? 0) > 0),
  issues: (picture, _before, all) => [...numberIssues(picture, all), ...roomIssues(picture)],
};
