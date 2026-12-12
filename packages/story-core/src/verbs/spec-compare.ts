import { layoutEntry } from '../layouts/catalogue';
import { viaName } from '../layouts/via';
import { bodyItems, bodyLists, layoutOf } from '../storyboard-spec';
import type { CastMention, CastPicture, CastRest } from './spec-cast';
import type { CastLook } from './spec-content';

/**
 * Whether a key snapshot shows the same picture before and after a revision. Its
 * fields do not say: a look can come from an earlier key snapshot, and writing out
 * the look an element already has changes nothing. So the cast is compared.
 */

interface Shown {
  label: string;
  look: string;
  drawn: string;
  icon?: string;
  tone?: string;
  holds: readonly string[];
}

/** Everything the audience sees and hears in a key snapshot, by the name a message gives it. A `back` that lists nothing shows what its overview does. */
function facts(written: CastPicture): Record<string, unknown> {
  const picture = written.again ?? written;
  const { snapshot } = picture;
  const defaults = layoutEntry(snapshot)?.defaults ?? {};
  return {
    via: viaName(written.snapshot.via).toLowerCase(),
    layout: layoutOf(snapshot),
    title: picture.title.map(shown),
    main: picture.main && shown(picture.main),
    items: picture.items.map((item) => ({ ...shown(item), holds: item.holds })),
    columns: bodyLists(snapshot).map((list) => list.length),
    titleLayout: snapshot.titleLayout ?? 'row',
    gridColumns: snapshot.gridColumns,
    widths: snapshot.widths,
    heights: snapshot.heights,
    at: (snapshot.at ?? []).map(({ label, cell }) => `${label.toLowerCase()} ${cell}`).sort(),
    size: snapshot.size ?? defaults.size,
    reveal: written.again ? null : (snapshot.reveal ?? defaults.reveal),
    lines: snapshot.lines ?? defaults.lines ?? false,
    'the elements that stay': picture.rest.map(restKey),
    say: written.snapshot.say,
  };
}

const shown = ({ item, look, drawn }: CastMention): Shown => ({ label: item.label, look, drawn, ...(item.icon ? { icon: item.icon } : {}), ...(item.tone ? { tone: item.tone } : {}), holds: [] });

/** An element that stays unlisted stands where an earlier key snapshot put it. */
function restKey({ label, look, from }: CastRest): unknown[] {
  if (!from) return [label, look];
  const { snapshot, region, index } = from;
  const cell = snapshot.at?.find((each) => each.label.toLowerCase() === label.toLowerCase())?.cell;
  return [label, look, layoutOf(snapshot), region, index, bodyItems(snapshot).length, cell, snapshot.size, snapshot.widths, snapshot.heights];
}

const text = (value: unknown): string => JSON.stringify(value ?? null);

/** What of the picture differs, by name. `say` is the spoken text. */
export function pictureChanges(before: CastPicture, after: CastPicture): string[] {
  const [a, b] = [facts(before), facts(after)];
  // With one new thing at most, one by one and together are the same.
  const isOneBeat = [before, after].every(({ unitLabels, snapshot }) => unitLabels.length <= 1 && snapshot.reveal !== 'typing');
  return Object.keys(a).filter((key) => text(a[key]) !== text(b[key]) && !(key === 'reveal' && isOneBeat));
}

/** Items that are drawn as a box now and were not, or the other way round, in the same look: another key snapshot asks for it. */
export function otherShapes(before: CastPicture, after: CastPicture): string[] {
  return mentionsOf(before).flatMap(({ item, look, drawn }) => (mentionsOf(after).some((each) => each.item.label === item.label && each.look === look && each.drawn !== drawn) ? [item.label] : []));
}

const mentionsOf = ({ title, main, items }: CastPicture): CastMention[] => [...title, ...(main ? [main] : []), ...items];

/** Items that show in another look than before, with that look. */
export function otherLooks(before: CastPicture, after: CastPicture): Array<{ label: string; was: CastLook; now: CastLook }> {
  return mentionsOf(before).flatMap(({ item, look }) => {
    const now = mentionsOf(after).find((each) => each.item.label === item.label)?.look;
    return now !== undefined && now !== look ? [{ label: item.label, was: look, now }] : [];
  });
}

/** Whether the same things are new in both, so that the say lines have the same to tell. */
export const bringsSame = (before: CastPicture, after: CastPicture): boolean => text(before.arrivals) === text(after.arrivals);

/**
 * The key snapshot of a revised scene that `old` became: the one of its name. Among
 * several of one name, or without a name, the one that shows the same picture, else
 * the one at the same place among them.
 */
export function revisedOf(old: CastPicture, was: readonly CastPicture[], now: readonly CastPicture[]): CastPicture | undefined {
  const nameOf = ({ snapshot }: CastPicture): string => snapshot.name ?? '';
  const sameName = now.filter((each) => nameOf(each) === nameOf(old));
  // Those without a name may have got one since: a draft names every key snapshot.
  const namesakes = sameName.length > 0 || nameOf(old) !== '' ? sameName : now.filter((each) => !was.some((earlier) => nameOf(earlier) === nameOf(each)));
  return namesakes.find((each) => pictureChanges(old, each).length === 0) ?? namesakes[was.filter((each) => nameOf(each) === nameOf(old)).indexOf(old)];
}
