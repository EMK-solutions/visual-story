import { everyItem, type StoryboardSpec } from '../storyboard-spec';
import { asksToMove, plain } from './revised-lines';
import type { RevisionNote } from './revise-spec';
import type { CastPicture } from './spec-cast';

/**
 * Key snapshots that stand somewhere else in a revision. Whether a note may do that is no question
 * of its words: when they are all still there and nothing new came in, only places differ, and that
 * is never refused. The words only say whether it was asked for. Where they don't clearly, the model
 * is asked once, and the person reads what moved (`movedSnapshots`), as for what is gone.
 */

type Scenes = readonly (readonly CastPicture[])[];
type Note = Pick<RevisionNote, 'scene' | 'snapshot' | 'note'>;
/** From a key snapshot of the spec before to what it became. */
export type Matches = ReadonlyMap<CastPicture, CastPicture>;

/** A key snapshot that changed places, and nothing clearly asks for that. */
export interface MovedSnapshot {
  /** As `3.1` in the spec before. */
  where: string;
  name?: string;
  /** Where it is now. */
  to: string;
}

const nameOf = ({ snapshot }: CastPicture): string => snapshot.name ?? '';

/**
 * What each key snapshot became, wherever it stands, each one used once: the same picture, first in
 * its own scene, then the one of its name, then for one with notes a new one that shows something of
 * it. `places`: the revised scene of each scene.
 */
export function matchSnapshots(was: Scenes, now: Scenes, places: ReadonlyArray<number | undefined>, notes: readonly Note[], isSame: (old: CastPicture, revised: CastPicture) => boolean): Matches {
  const all = now.flat();
  const olds = was.flatMap((scene, at) => scene.map((old, index) => ({ old, home: now[places[at] ?? -1] ?? [], isNoted: notes.some((note) => note.scene === at + 1 && note.snapshot === index + 1) })));
  const names = olds.map(({ old }) => nameOf(old));
  const isNamed = (old: CastPicture, each: CastPicture): boolean => nameOf(old) !== '' && nameOf(old) === nameOf(each);
  const showsSome = (old: CastPicture, each: CastPicture): boolean => {
    const labels = everyItem(each.snapshot).map(({ label }) => plain(label));
    return !names.includes(nameOf(each)) && everyItem(old.snapshot).some(({ label }) => labels.includes(plain(label)));
  };
  const passes: ReadonlyArray<(entry: (typeof olds)[number], each: CastPicture) => boolean> = [
    ({ old, home }, each) => home.includes(each) && isSame(old, each),
    ({ old }, each) => isSame(old, each),
    ({ old, home }, each) => home.includes(each) && isNamed(old, each),
    ({ old }, each) => isNamed(old, each),
    ({ old, isNoted }, each) => isNoted && showsSome(old, each),
  ];
  return passes.reduce<Matches>(
    (known, isMatch) =>
      olds.reduce<Matches>((found, entry) => {
        if (found.has(entry.old)) return found;
        const taken = new Set(found.values());
        const match = all.find((each) => !taken.has(each) && isMatch(entry, each));
        return match ? new Map([...found, [entry.old, match]]) : found;
      }, known),
    new Map(),
  );
}

const sceneOf = (scenes: Scenes, picture: CastPicture): number => scenes.findIndex((scene) => scene.includes(picture));

/** A scene without notes that is all there: each key snapshot unchanged, wherever it stands, nothing new beside them, and under its title. */
export function isSceneThere(before: StoryboardSpec, after: StoryboardSpec, [was, now]: readonly [Scenes, Scenes], index: number, { matches, place, isSame }: { matches: Matches; place: number | undefined; isSame: (old: CastPicture, revised: CastPicture) => boolean }): boolean {
  const pictures = was[index] ?? [];
  const found = pictures.flatMap((old) => matches.get(old) ?? []);
  if (found.length < pictures.length || !pictures.every((old) => isSame(old, matches.get(old) as CastPicture))) return false;
  const known = new Set(matches.values());
  const homes = [...new Set([...(place === undefined ? [] : [place]), ...found.map((each) => sceneOf(now, each))])];
  if (homes.some((home) => (now[home] ?? []).some((each) => !known.has(each)) && (place === home || place === undefined))) return false;
  const title = before.scenes[index]?.title ?? '';
  // Two whole scenes in one may have a title for both.
  const joins = (home: number): boolean => was.filter((scene) => scene.length > 0 && scene.every((old) => now[home]?.includes(matches.get(old) as CastPicture))).length > 1;
  return title === '' || (place !== undefined && after.scenes[place]?.title === title) || homes.some(joins);
}

interface Placed {
  old: CastPicture;
  revised: CastPicture;
  from: number;
  to: number;
  order: number;
  isNoted: boolean;
}

/** Those that stand as they did among each other: the most of them, rather without notes. The others moved. */
function standing(placed: readonly Placed[]): ReadonlySet<Placed> {
  interface Chain {
    weight: number;
    members: readonly Placed[];
  }
  const NOTED = 0.99;
  const chains = placed.reduce<Chain[]>((known, each, index) => {
    const before = placed.slice(0, index).reduce<Chain>((best, earlier, at) => {
      const fits = earlier.order < each.order && (earlier.from === each.from) === (earlier.to === each.to);
      const chain = known[at] as Chain;
      return fits && chain.weight > best.weight ? chain : best;
    }, { weight: 0, members: [] });
    return [...known, { weight: before.weight + (each.isNoted ? NOTED : 1), members: [...before.members, each] }];
  }, []);
  return new Set(chains.reduce<Chain>((best, chain) => (chain.weight > best.weight ? chain : best), { weight: 0, members: [] }).members);
}

const PARTS = '(?:parts?|scenes?|sections?|chapters?)';
const ALL_PARTS = /\b(?:parts|scenes|sections|chapters)\b|\b(?:one|a single) (?:part|scene|section|chapter)\b/i;
const NEIGHBOURS = new RegExp(`\\b(next|previous|first|last) ${PARTS}\\b`, 'i');

/** The scenes a note that clearly asks for a move may be about: its own, and those it calls by number, title or the name of a key snapshot. */
function scenesAbout({ scene, note }: Note, before: StoryboardSpec): number[] {
  const numbers = [...note.matchAll(/\b(\d+)(?:\.\d+)?\b/g)].map(([, number]) => Number(number));
  if (numbers.length === 0 && ALL_PARTS.test(note)) return before.scenes.map((_, index) => index + 1);
  const words = (text: string): string => ` ${plain(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  const named = before.scenes.flatMap(({ title, snapshots }, index) => ([title, ...snapshots.map(({ name }) => name ?? '')].some((name) => words(name).trim() !== '' && words(note).includes(words(name))) ? [index + 1] : []));
  const neighbour = { next: scene + 1, previous: scene - 1, first: 1, last: before.scenes.length }[(NEIGHBOURS.exec(note)?.[1] ?? '').toLowerCase()];
  return [scene, ...numbers, ...named, ...(neighbour === undefined ? [] : [neighbour])];
}

const namesIn = ({ scenes }: StoryboardSpec): string[] => scenes.flatMap(({ title, snapshots }) => [title, ...snapshots.flatMap(({ name }) => name ?? [])]);

/** The key snapshots that changed places among each other, without those that a note or the feedback clearly moves. */
export function movedSnapshots(before: StoryboardSpec, [was, now]: readonly [Scenes, Scenes], matches: Matches, { notes, feedback = '' }: { notes: readonly Note[]; feedback?: string }): MovedSnapshot[] {
  const names = namesIn(before);
  if (asksToMove(feedback, names)) return [];
  const asked = new Set(notes.filter(({ note }) => asksToMove(note, names)).flatMap((note) => scenesAbout(note, before)));
  const all = now.flat();
  const placed = was.flatMap((scene, from) =>
    scene.flatMap((old, index): Placed[] => {
      const revised = matches.get(old);
      const isNoted = notes.some((note) => note.scene === from + 1 && note.snapshot === index + 1);
      return revised && !asked.has(from + 1) ? [{ old, revised, from, to: sceneOf(now, revised), order: all.indexOf(revised), isNoted }] : [];
    }),
  );
  const stay = standing(placed);
  return placed.filter((each) => !stay.has(each)).map(({ old, revised }) => ({ where: old.label, ...(nameOf(old) ? { name: nameOf(old) } : {}), to: revised.label }));
}

/** `Moved: 3.1 facts is now 2.1`. */
export const movedText = ({ where, name, to }: MovedSnapshot): string => `Moved: ${where}${name ? ` ${name}` : ''} is now ${to}`;

/** What the model is asked about them, once. */
export function movedIssue(moved: readonly MovedSnapshot[]): string[] {
  if (moved.length === 0) return [];
  const list = moved.map(({ where, name, to }) => `${where}${name ? ` "${name}"` : ''} is now ${to}`).join(', ');
  return [`These key snapshots changed places: ${list}. If a note asks for that, leave them there: return the same answer again. If not, put them back, changed only as the notes say`];
}
