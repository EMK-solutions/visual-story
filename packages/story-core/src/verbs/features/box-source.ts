import type { CastMention, CastPicture } from '../spec-cast';
import { BOX_LOOKS, type CastLook } from '../spec-content';

/** Why an element is a box. It has one shape for the whole story, so another key snapshot than the one that is wrong can have made it one. */

const isBoxLook = (look: CastLook | undefined): boolean => look !== undefined && BOX_LOOKS.has(look);
const mentionsOf = ({ main, items }: CastPicture): CastMention[] => [...(main ? [main] : []), ...items];

/** It holds sub-items in this key snapshot. */
const holdsIn = (id: string, { items }: CastPicture): boolean => items.some((item) => item.id === id && item.holds.length > 0);

/** The key snapshot asks for a box with its own `look` or `mainLook`. A highlight only repeats the picture before it. */
export function asksForBox(id: string, { snapshot, written, main, items }: CastPicture): boolean {
  if (written) return false;
  return (isBoxLook(snapshot.look) && items.some((item) => item.id === id && !item.isMain)) || (isBoxLook(snapshot.mainLook) && (main?.id === id || items.some((item) => item.id === id && item.isMain === true)));
}

export interface BoxSource {
  /** The first key snapshot where it holds sub-items. */
  holder?: CastPicture;
  /** The key snapshots that ask for the box. */
  setters: CastPicture[];
}

/** `all`: every picture of the story. */
export function boxSource(id: string, all: readonly CastPicture[]): BoxSource {
  const holder = all.find((picture) => holdsIn(id, picture));
  return { ...(holder ? { holder } : {}), setters: all.filter((picture) => asksForBox(id, picture)) };
}

/** Ids of the boxes that hold nothing in the whole story and are given a caption, status or number: as cards they would have room for it. */
export function markedBoxes(all: readonly CastPicture[]): Set<string> {
  const marked = all.flatMap(mentionsOf).filter(({ caption, status, number }) => caption !== undefined || status !== undefined || number !== undefined);
  return new Set(marked.map(({ id }) => id).filter((id) => {
    const { holder, setters } = boxSource(id, all);
    return !holder && setters.length > 0;
  }));
}

/** What to do where a box is asked for, so that the element is a card. Beside a box with sub-items a look would be refused. */
export function cardAdvice(setters: readonly CastPicture[]): string {
  const hasHolder = setters.some(({ items }) => items.some(({ holds }) => holds.length > 0));
  return hasHolder ? `leave the look out in ${placesOf(setters)}` : `change the look in ${placesOf(setters)} to icon-label`;
}

/** `1.1 and 1.3`. */
export const placesOf = (pictures: readonly CastPicture[]): string => pictures.map(({ label }) => label).join(' and ');
