import { bodyItems, type SpecItem } from '../../storyboard-spec';
import type { CastMention, CastPicture } from '../spec-cast';

/** The places that have no room for a caption or a status: a box, what it holds, and the title. */
export function boxIssues({ snapshot, title, main, items }: CastPicture, key: 'caption' | 'status'): string[] {
  const isAsked = (written: SpecItem | undefined): boolean => written?.[key] !== undefined;
  const body = bodyItems(snapshot);
  const isMainAsked = main !== undefined && isAsked(snapshot.main) && hasNoRoom(main);
  const boxes = [...(isMainAsked ? [main] : []), ...items.filter((mention, index) => isAsked(body[index]) && hasNoRoom(mention))].map(({ item }) => item.label);
  const inside = body.flatMap(({ subItems = [] }) => subItems.filter(isAsked).map(({ label }) => label));
  // One that has it already keeps it as it moves up, and may say so.
  const isComing = ({ isNew, isCaptionNew, isStatusNew }: CastMention): boolean => isNew || (key === 'caption' ? isCaptionNew : isStatusNew) === true;
  const titles = title.filter((mention, index) => isAsked(snapshot.title?.[index]) && isComing(mention)).map(({ item }) => item.label);
  return [
    ...[...boxes, ...inside].map((label) => `"${label}" can't have a ${key} in a box; use look icon-label, icon-top or text`),
    ...titles.map((label) => `"${label}" can't have a ${key} in the title; leave it out, or list it in items`),
  ];
}

/** A box, or the label of one: neither has a part for it. */
const hasNoRoom = ({ drawn, look, shows }: CastMention): boolean => drawn.startsWith('box') || (look === 'text' && shows === 'title');
