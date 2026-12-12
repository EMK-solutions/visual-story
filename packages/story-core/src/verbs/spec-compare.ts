import { layoutEntry } from '../layouts/catalogue';
import { viaName } from '../layouts/via';
import { bodyItems, bodyLists, layoutOf, type StoryboardSpec } from '../storyboard-spec';
import { FEATURES } from './features';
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
  caption?: string;
  status?: string;
  number?: number;
  holds: readonly string[];
}

/** Everything the audience sees and hears in a key snapshot, by the name a message gives it. A `back` that lists nothing shows what its overview does. A feature adds what only it knows (`SpecFeature.facts`). */
function facts(key: CastPicture): Record<string, unknown> {
  const picture = key.again ?? key;
  const { snapshot } = picture;
  const defaults = layoutEntry(snapshot)?.defaults ?? {};
  return {
    via: viaName(key.snapshot.via).toLowerCase(),
    layout: layoutOf(snapshot),
    title: picture.title.map(shown),
    main: picture.main && shown(picture.main),
    items: picture.items.map((item) => ({ ...shown(item), holds: item.holds.map((label, index) => `${label} as ${item.holdsDrawn[index]}`) })),
    columns: bodyLists(snapshot).map((list) => list.length),
    titleLayout: snapshot.titleLayout ?? 'row',
    gridColumns: snapshot.gridColumns,
    widths: snapshot.widths,
    heights: snapshot.heights,
    at: (snapshot.at ?? []).map(({ label, cell }) => `${label.toLowerCase()} ${cell}`).sort(),
    size: snapshot.size ?? defaults.size,
    bigger: snapshot.bigger?.toLowerCase(),
    reveal: key.again ? null : (snapshot.reveal ?? defaults.reveal),
    lines: snapshot.lines ?? defaults.lines ?? false,
    'the elements that stay': picture.rest.map(restKey),
    headers: picture.headers.map(shown),
    direction: snapshot.direction ?? 'across',
    'what is dim': dimLabels(picture),
    say: key.snapshot.say,
    ...Object.assign({}, ...FEATURES.map((feature) => feature.facts?.(picture) ?? {})),
  };
}

const shown = ({ item, look, drawn, caption, status, number }: CastMention): Shown => ({
  label: item.label,
  look,
  drawn,
  ...(item.icon ? { icon: item.icon } : {}),
  ...(item.tone ? { tone: item.tone } : {}),
  ...(caption !== undefined ? { caption } : {}),
  ...(status ? { status } : {}),
  ...(number !== undefined ? { number } : {}),
  holds: [],
});

/** What a spotlight leaves dim, and what stays unlisted with `others: dim`, unless it is pinned. */
const dimLabels = ({ snapshot, main, items, dimmed, rest }: CastPicture): string[] => [
  ...[...(main ? [main] : []), ...items].filter(({ id }) => dimmed.includes(id)).map(({ item }) => item.label),
  ...(snapshot.others === 'dim' ? rest.filter(({ isPinned }) => !isPinned).map(({ label }) => label) : []),
];

/** An element that stays unlisted stands where an earlier key snapshot put it, with the marks it has from there. */
function restKey({ label, look, from, marks, icon, tone }: CastRest): unknown[] {
  if (!from) return [label, look, marks, icon, tone];
  const { snapshot, region, index } = from;
  const cell = snapshot.at?.find((each) => each.label.toLowerCase() === label.toLowerCase())?.cell;
  return [label, look, marks, icon, tone, layoutOf(snapshot), region, index, bodyItems(snapshot).length, cell, snapshot.size, snapshot.bigger, snapshot.widths, snapshot.heights];
}

const text = (value: unknown): string => JSON.stringify(value ?? null);

/** What of the picture differs, by name. `say` is the spoken text. */
export function pictureChanges(before: CastPicture, after: CastPicture): string[] {
  const [a, b] = [facts(before), facts(after)];
  // With one new thing at most, one by one and together are the same.
  const isOneBeat = [before, after].every(({ unitLabels, snapshot }) => unitLabels.length <= 1 && snapshot.reveal !== 'typing');
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((key) => text(a[key]) !== text(b[key]) && !(key === 'reveal' && isOneBeat));
}

/** Items and sub-items that are drawn in another way now, such as a box, in the same look: another key snapshot asks for it. */
export function otherShapes(before: CastPicture, after: CastPicture): string[] {
  const shapes = mentionsOf(before).flatMap(({ item, look, drawn }) => (mentionsOf(after).some((each) => each.item.label === item.label && each.look === look && each.drawn !== drawn) ? [item.label] : []));
  const held = before.items.flatMap(({ item, holds, holdsDrawn }) => {
    const now = after.items.find((each) => each.item.label === item.label);
    return holds.filter((label, index) => now?.holds.includes(label) && now.holdsDrawn[now.holds.indexOf(label)] !== holdsDrawn[index]);
  });
  return [...new Set([...shapes, ...held])];
}

const mentionsOf = ({ title, main, headers, items }: CastPicture): CastMention[] => [...title, ...(main ? [main] : []), ...headers, ...items];

/** Items that show in another look than before, with that look. */
export function otherLooks(before: CastPicture, after: CastPicture): Array<{ label: string; was: CastLook; now: CastLook }> {
  return mentionsOf(before).flatMap(({ item, look }) => {
    const now = mentionsOf(after).find((each) => each.item.label === item.label)?.look;
    return now !== undefined && now !== look ? [{ label: item.label, was: look, now }] : [];
  });
}

/** Whether the same things are new in both, so that the say lines have the same to tell. */
export const bringsSame = (before: CastPicture, after: CastPicture): boolean => text(before.arrivals) === text(after.arrivals);

type Scene = StoryboardSpec['scenes'][number];

/** How many key snapshots of one scene the other still has: the same again counts more than one of the same name. */
function likeness(old: Scene, revised: Scene): number {
  const written = revised.snapshots.map(text);
  return old.snapshots.filter((each) => written.includes(text(each))).length * 2 + old.snapshots.filter(({ name }) => name && revised.snapshots.some((each) => each.name === name)).length;
}

/**
 * For each scene of before the index of the revised one, wherever it stands. First by a title that
 * only one scene has, then among equal titles the one that is most like it, and what is left at
 * the same place when there are as many scenes. Undefined: it is gone.
 */
export function revisedScenes(before: StoryboardSpec, after: StoryboardSpec): Array<number | undefined> {
  const isOnly = ({ scenes }: StoryboardSpec, title: string): boolean => scenes.filter((scene) => scene.title === title).length === 1;
  const unique = before.scenes.map(({ title }) => (isOnly(before, title) && isOnly(after, title) ? after.scenes.findIndex((scene) => scene.title === title) : undefined));
  const pairs = before.scenes.flatMap((old, index) => (unique[index] === undefined ? after.scenes.flatMap((scene, at) => (scene.title === old.title && !unique.includes(at) ? [{ index, at, like: likeness(old, scene) }] : [])) : []));
  const found = new Map(unique.flatMap((at, index): Array<[number, number]> => (at === undefined ? [] : [[index, at]])));
  const isFree = (index: number, at: number): boolean => !found.has(index) && ![...found.values()].includes(at);
  for (const { index, at } of [...pairs].sort((a, b) => b.like - a.like || Math.abs(a.index - a.at) - Math.abs(b.index - b.at))) if (isFree(index, at)) found.set(index, at);
  if (before.scenes.length === after.scenes.length) before.scenes.forEach((_, index) => isFree(index, index) && found.set(index, index));
  return before.scenes.map((_, index) => found.get(index));
}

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
