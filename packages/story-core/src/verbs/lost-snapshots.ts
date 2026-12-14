import { everyItem, specLabel, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import type { KeySnapshotRef, RevisionNote } from './revise-spec';
import { lineSegments } from '../speech';
import { asksForLess, plain } from './revised-lines';
import { spokenSegments } from './segment-marks';
import { castSpec, type CastPicture } from './spec-cast';
import { pictureChanges, revisedOf, revisedScenes } from './spec-compare';

/**
 * A revision that leaves out a key snapshot, or several items with their sentences. A note may ask
 * for that in any words ("Go straight to the numbers"), so it is never a reason to refuse: the model
 * is asked once, and the person is always told what is gone (`removedSnapshots`). Content that went
 * into another key snapshot is not lost, and a silent step has nothing to lose.
 */

/** Words of a note beside a key snapshot that join the two. */
const JOINS = /\b(merge|combine|join|(?:one|a single) (?:picture|slide|snapshot|screen|step))\b/i;
/** Words of a note beside one key snapshot that take its whole scene out. */
const REMOVES_SCENE = /\b(?:remove|delete|drop|cut|skip|leave out) (?:this|the) (?:whole |entire )?(?:part|scene|section|chapter)\b(?! of)/i;
/** Two sentences are the same when this share of the words of the first is in the second. */
const SAME_WORDS = 0.6;
const SEVERAL = 2;

type Note = Pick<RevisionNote, 'scene' | 'snapshot' | 'note'>;

export interface RevisionRequest {
  notes: readonly Note[];
  approved?: readonly KeySnapshotRef[];
  feedback?: string;
  /** The words are the author's, as segments: one is still said when it is spoken as it is, in whatever list. */
  keepWords?: boolean;
}

interface Lost {
  labels: string[];
  lines: string[];
}

/** A key snapshot of the spec before that the revision does not have, with what is found nowhere else. */
export interface RemovedSnapshot {
  /** As `2.2` in the spec before. */
  where: string;
  name?: string;
  /** Its labels, then its sentences, that no key snapshot has any more. */
  labels: string[];
  lines: string[];
}

interface LostSnapshot {
  ref: KeySnapshotRef;
  name: string | undefined;
  lost: Lost;
}

const wordsOf = (text: string): string[] => plain(text).match(/[\p{L}\p{N}]+/gu) ?? [];

/** A sentence of the spec before, and of the revision. */
interface Said {
  key: string;
  line: string;
}

const keyOf = (scene: number, snapshot: number, line: number): string => `${scene}.${snapshot}.${line}`;
const linesOf = ({ scenes }: StoryboardSpec): Said[] => scenes.flatMap((scene, at) => scene.snapshots.flatMap(({ say }, index) => say.map((line, number) => ({ key: keyOf(at, index, number), line }))));

/**
 * The sentences of the spec before that the revision still says, by key. The words of a new one
 * count once: it may join two old ones, but "Max costs thirty" says nothing about "Pro costs ten"
 * when it is another old sentence already. The same sentence again comes first, then those of the
 * key snapshot it stands in, then the most alike.
 */
function stillSaid(before: StoryboardSpec, after: StoryboardSpec, indexes: Indexes, scenes: ReadonlyArray<number | undefined>): ReadonlySet<string> {
  const now = linesOf(after).map(({ key, line }) => ({ key, line: plain(line), words: wordsOf(line) }));
  const pairs = linesOf(before).flatMap(({ key, line }) => {
    const words = wordsOf(line);
    const [scene = 0, snapshot = 0] = key.split('.').map(Number);
    const home = `${scenes[scene]}.${indexes[scene]?.[snapshot]}.`;
    return now.map((other, at) => ({ key, words, at, rank: (plain(line) === other.line ? 4 : 0) + (other.key.startsWith(home) ? 2 : 0) + sharedWords(words, other.words) / Math.max(1, words.length) })).filter(({ rank }) => rank % 2 >= SAME_WORDS || rank >= 4);
  });
  const left = now.map(({ words }) => [...words]);
  const said = new Set<string>();
  for (const { key, words, at } of pairs.sort((a, b) => b.rank - a.rank)) {
    const free = left[at] ?? [];
    if (said.has(key) || sharedWords(words, free) < words.length * SAME_WORDS) continue;
    said.add(key);
    left[at] = withoutWords(free, words);
  }
  return said;
}

/** The same when the words are kept: a list may have been shared out over several key snapshots. */
function stillSpoken(before: StoryboardSpec, after: StoryboardSpec): ReadonlySet<string> {
  const now = new Set(spokenSegments(after));
  return new Set(linesOf(before).filter(({ line }) => lineSegments(line).every((segment) => segment === '' || now.has(segment))).map(({ key }) => key));
}

const withoutWords = (text: readonly string[], taken: readonly string[]): string[] =>
  taken.reduce<string[]>((left, word) => {
    const at = left.indexOf(word);
    return at < 0 ? left : left.filter((_, index) => index !== at);
  }, [...text]);
const sharedWords = (words: readonly string[], other: readonly string[]): number => other.length - withoutWords(other, words).length;

/** What a key snapshot showed and said that is nowhere in the revision. */
function lostFrom(old: SpecKeySnapshot, ref: KeySnapshotRef, { after, said }: Comparison): Lost {
  const written = after.scenes.flatMap((scene) => scene.snapshots).flatMap(everyItem).flatMap(({ label, caption }) => [label, caption ?? '']).map(plain);
  const labels = [...new Set(everyItem(old).map(({ label }) => label))];
  return {
    labels: labels.filter((label) => !written.some((text) => text.includes(plain(label)))),
    lines: old.say.filter((line, number) => wordsOf(line).length > 0 && !said.has(keyOf(ref.scene - 1, ref.snapshot - 1, number))),
  };
}

const sizeOf = ({ labels, lines }: Lost): number => labels.length + lines.length;

/** Notes on the key snapshot, and those in its scene that speak of it: they join it to another, take the scene out, or name what it shows. */
function notesAbout(ref: KeySnapshotRef, { labels }: Lost, notes: readonly Note[]): Note[] {
  return notes.filter(({ scene, snapshot, note }) => scene === ref.scene && (snapshot === ref.snapshot || JOINS.test(note) || REMOVES_SCENE.test(note) || labels.some((label) => plain(note).includes(plain(label)))));
}

const isAskedFor = (ref: KeySnapshotRef, lost: Lost, { notes, feedback = '' }: RevisionRequest): boolean => [...notesAbout(ref, lost, notes).map(({ note }) => note), feedback].some((text) => asksForLess(text) || JOINS.test(text));

/** For each key snapshot of a scene the index of what it became, each used once: several returns to one overview have one name. */
function matches(was: readonly CastPicture[], now: readonly CastPicture[]): Array<number | undefined> {
  const take = (found: ReadonlyArray<number | undefined>, isMatch: (old: CastPicture, revised: CastPicture) => boolean): Array<number | undefined> =>
    was.reduce<Array<number | undefined>>((taken, old, index) => {
      if (taken[index] !== undefined) return taken;
      const at = now.findIndex((each, place) => !taken.includes(place) && isMatch(old, each));
      return at < 0 ? taken : taken.map((before, place) => (place === index ? at : before));
    }, [...found]);
  const isNamed = (old: CastPicture, revised: CastPicture): boolean => old.snapshot.name === revised.snapshot.name;
  const same = take(was.map(() => undefined), (old, revised) => isNamed(old, revised) && pictureChanges(old, revised).length === 0);
  // Of two with one name, the way back is the one that lists nothing.
  const labelsOf = ({ snapshot }: CastPicture): string => everyItem(snapshot).map(({ label }) => plain(label)).join('|');
  const listed = take(same, (old, revised) => isNamed(old, revised) && labelsOf(old) === labelsOf(revised));
  return take(take(listed, isNamed), (old, revised) => revisedOf(old, was, now) === revised);
}

/** For each key snapshot of before the index of what it became in its scene. Undefined: it is gone. */
type Indexes = ReadonlyArray<ReadonlyArray<number | undefined>>;

function revisedIndexes(before: StoryboardSpec, after: StoryboardSpec, scenes: ReadonlyArray<number | undefined>): Indexes {
  const [was, now] = [castSpec(before).pictures, castSpec(after).pictures];
  return was.map((scene, sceneIndex) => {
    const revised = now[scenes[sceneIndex] ?? -1] ?? [];
    const found = matches(scene, revised);
    // A new one in its place that shows something of it is the same with another name.
    const isRenamed = (old: CastPicture, at: number): boolean => !found.includes(at) && revised[at] !== undefined && revised.length >= scene.length && sharesWith(old.snapshot, revised[at].snapshot);
    return scene.map((old, index) => found[index] ?? (isRenamed(old, index) ? index : undefined));
  });
}

function sharesWith(old: SpecKeySnapshot, revised: SpecKeySnapshot): boolean {
  const labels = everyItem(revised).map(({ label }) => plain(label));
  return everyItem(old).some(({ label }) => labels.includes(plain(label)));
}

/** What both specs have in common. */
interface Comparison {
  after: StoryboardSpec;
  scenes: ReadonlyArray<number | undefined>;
  indexes: Indexes;
  said: ReadonlySet<string>;
}

function compared(before: StoryboardSpec, after: StoryboardSpec, keepWords = false): Comparison {
  const scenes = revisedScenes(before, after);
  const indexes = revisedIndexes(before, after, scenes);
  return { after, scenes, indexes, said: keepWords ? stillSpoken(before, after) : stillSaid(before, after, indexes, scenes) };
}

function goneSnapshots(before: StoryboardSpec, after: StoryboardSpec, keepWords = false): LostSnapshot[] {
  const comparison = compared(before, after, keepWords);
  const named = ({ scenes }: StoryboardSpec, name: string | undefined): SpecKeySnapshot[] => scenes.flatMap(({ snapshots }) => snapshots.filter((each) => name !== undefined && each.name === name));
  // In another scene now, and changed as a note says.
  const isElsewhere = (old: SpecKeySnapshot): boolean => named(before, old.name).length === 1 && named(after, old.name).some((each) => sharesWith(old, each));
  return before.scenes.flatMap((scene, sceneIndex) =>
    scene.snapshots.flatMap((snapshot, index) => {
      const ref = { scene: sceneIndex + 1, snapshot: index + 1 };
      const lost = comparison.indexes[sceneIndex]?.[index] === undefined && !isElsewhere(snapshot) ? lostFrom(snapshot, ref, comparison) : { labels: [], lines: [] };
      return sizeOf(lost) === 0 ? [] : [{ ref, name: snapshot.name, lost }];
    }),
  );
}

/** The key snapshots that are gone with what they showed or said: for the person, whatever the notes say. */
export function removedSnapshots(before: StoryboardSpec, after: StoryboardSpec, { keepWords }: Pick<RevisionRequest, 'keepWords'> = {}): RemovedSnapshot[] {
  return goneSnapshots(before, after, keepWords).map(({ ref, name, lost }) => ({ where: specLabel(ref.scene - 1, ref.snapshot - 1), ...(name ? { name } : {}), ...lost }));
}

/** `Removed: 2.2 upgrades (New press, Sensors)`. The sentences when it shows nothing else that is gone. */
export const removedText = ({ where, name, labels, lines }: RemovedSnapshot): string => `Removed: ${where}${name ? ` ${name}` : ''} (${labels.length > 0 ? labels.join(', ') : quoted(lines)})`;

const quoted = (texts: readonly string[]): string => texts.map((text) => `"${text}"`).join(', ');
const named = ({ labels, lines }: Lost): string => [labels.length > 0 ? `shows ${quoted(labels)}` : '', lines.length > 0 ? `says ${quoted(lines)}` : ''].filter(Boolean).join(' and ');

/** General feedback is about every scene, a note about its own. */
const mayChange = ({ scene }: KeySnapshotRef, { notes, feedback }: RevisionRequest): boolean => Boolean(feedback?.trim()) || notes.some((note) => note.scene === scene);

/** What the model is asked about them, once. Nothing where the words of a note clearly ask for less, and where another message says it: approved, or in a scene without notes (`keptIssues`). */
export function lostSnapshotIssues(before: StoryboardSpec, after: StoryboardSpec, request: RevisionRequest): string[] {
  const { approved = [] } = request;
  const isTold = (ref: KeySnapshotRef): boolean => !mayChange(ref, request) || approved.some(({ scene, snapshot }) => scene === ref.scene && snapshot === ref.snapshot);
  return goneSnapshots(before, after, request.keepWords)
    .filter(({ ref, lost }) => !isTold(ref) && !isAskedFor(ref, lost, request))
    .map(({ ref, name, lost }) => `Key snapshot ${specLabel(ref.scene - 1, ref.snapshot - 1)}${name ? ` "${name}"` : ''} is gone, and nothing else ${named(lost)}. If a note or the feedback asks for that, leave it out: return the same answer again. If not, put it back, changed only as the note says`);
}

/**
 * Several items of a key snapshot that stays are gone with a sentence, and nothing asks for it. Other
 * items in their place are a change on purpose. Told once, like a bare label.
 */
export function lostItemIssues(before: StoryboardSpec, after: StoryboardSpec, request: RevisionRequest): string[] {
  const comparison = compared(before, after, request.keepWords);
  const { scenes, indexes } = comparison;
  return before.scenes.flatMap((scene, sceneIndex) =>
    scene.snapshots.flatMap((old, index) => {
      const revised = after.scenes[scenes[sceneIndex] ?? -1]?.snapshots[indexes[sceneIndex]?.[index] ?? -1];
      const ref = { scene: sceneIndex + 1, snapshot: index + 1 };
      if (!revised || !mayChange(ref, request) || request.approved?.some((each) => each.scene === ref.scene && each.snapshot === ref.snapshot)) return [];
      const lost = lostFrom(old, ref, comparison);
      if (lost.labels.length < SEVERAL || lost.lines.length === 0 || isAskedFor(ref, lost, request)) return [];
      if (everyItem(old).length - everyItem(revised).length < SEVERAL) return [];
      return [`${specLabel(sceneIndex, index)}: ${quoted(lost.labels)} and ${lost.lines.length === 1 ? 'the sentence' : 'the sentences'} ${quoted(lost.lines)} are gone. If a note or the feedback asks for that, leave them out: return the same answer again. If not, keep them, changed only as the note says`];
    }),
  );
}
