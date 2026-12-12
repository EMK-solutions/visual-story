import { everyItem, specLabel, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import type { KeySnapshotRef, RevisionNote } from './revise-spec';
import { asksForLess, plain } from './revised-lines';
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
/** Two sentences are the same when this share of the words of the first is in the second. */
const SAME_WORDS = 0.6;
const SEVERAL = 2;

type Note = Pick<RevisionNote, 'scene' | 'snapshot' | 'note'>;

export interface RevisionRequest {
  notes: readonly Note[];
  approved?: readonly KeySnapshotRef[];
  feedback?: string;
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

/** What a key snapshot showed and said that is nowhere in the revision. */
function lostFrom(old: SpecKeySnapshot, after: StoryboardSpec): Lost {
  const snapshots = after.scenes.flatMap((scene) => scene.snapshots);
  const written = snapshots.flatMap(everyItem).flatMap(({ label, caption }) => [label, caption ?? '']).map(plain);
  const said = snapshots.flatMap(({ say }) => say).map((line) => new Set(wordsOf(line)));
  const isSaid = (line: string): boolean => {
    const words = wordsOf(line);
    return said.some((other) => words.filter((word) => other.has(word)).length >= words.length * SAME_WORDS);
  };
  const labels = [...new Set(everyItem(old).map(({ label }) => label))];
  return { labels: labels.filter((label) => !written.some((text) => text.includes(plain(label)))), lines: old.say.filter((line) => wordsOf(line).length > 0 && !isSaid(line)) };
}

const sizeOf = ({ labels, lines }: Lost): number => labels.length + lines.length;

/** Notes on the key snapshot, and those in its scene that speak of it: they join it to another, or name what it shows. */
function notesAbout(ref: KeySnapshotRef, { labels }: Lost, notes: readonly Note[]): Note[] {
  return notes.filter(({ scene, snapshot, note }) => scene === ref.scene && (snapshot === ref.snapshot || JOINS.test(note) || labels.some((label) => plain(note).includes(plain(label)))));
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
function revisedIndexes(before: StoryboardSpec, after: StoryboardSpec): Array<Array<number | undefined>> {
  const [was, now] = [castSpec(before).pictures, castSpec(after).pictures];
  const scenes = revisedScenes(before, after);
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

function goneSnapshots(before: StoryboardSpec, after: StoryboardSpec): LostSnapshot[] {
  const indexes = revisedIndexes(before, after);
  return before.scenes.flatMap((scene, sceneIndex) =>
    scene.snapshots.flatMap((snapshot, index) => {
      const lost = indexes[sceneIndex]?.[index] === undefined ? lostFrom(snapshot, after) : { labels: [], lines: [] };
      return sizeOf(lost) === 0 ? [] : [{ ref: { scene: sceneIndex + 1, snapshot: index + 1 }, name: snapshot.name, lost }];
    }),
  );
}

/** The key snapshots that are gone with what they showed or said: for the person, whatever the notes say. */
export function removedSnapshots(before: StoryboardSpec, after: StoryboardSpec): RemovedSnapshot[] {
  return goneSnapshots(before, after).map(({ ref, name, lost }) => ({ where: specLabel(ref.scene - 1, ref.snapshot - 1), ...(name ? { name } : {}), ...lost }));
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
  return goneSnapshots(before, after)
    .filter(({ ref, lost }) => !isTold(ref) && !isAskedFor(ref, lost, request))
    .map(({ ref, name, lost }) => `Key snapshot ${specLabel(ref.scene - 1, ref.snapshot - 1)}${name ? ` "${name}"` : ''} is gone, and nothing else ${named(lost)}. If a note or the feedback asks for that, leave it out: return the same answer again. If not, put it back, changed only as the note says`);
}

/**
 * Several items of a key snapshot that stays are gone with a sentence, and nothing asks for it. Other
 * items in their place are a change on purpose. Told once, like a bare label.
 */
export function lostItemIssues(before: StoryboardSpec, after: StoryboardSpec, request: RevisionRequest): string[] {
  const indexes = revisedIndexes(before, after);
  const scenes = revisedScenes(before, after);
  return before.scenes.flatMap((scene, sceneIndex) =>
    scene.snapshots.flatMap((old, index) => {
      const revised = after.scenes[scenes[sceneIndex] ?? -1]?.snapshots[indexes[sceneIndex]?.[index] ?? -1];
      const ref = { scene: sceneIndex + 1, snapshot: index + 1 };
      if (!revised || !mayChange(ref, request) || request.approved?.some((each) => each.scene === ref.scene && each.snapshot === ref.snapshot)) return [];
      const lost = lostFrom(old, after);
      if (lost.labels.length < SEVERAL || lost.lines.length === 0 || isAskedFor(ref, lost, request)) return [];
      if (everyItem(old).length - everyItem(revised).length < SEVERAL) return [];
      return [`${specLabel(sceneIndex, index)}: ${quoted(lost.labels)} and ${lost.lines.length === 1 ? 'the sentence' : 'the sentences'} ${quoted(lost.lines)} are gone. If a note or the feedback asks for that, leave them out: return the same answer again. If not, keep them, changed only as the note says`];
    }),
  );
}
