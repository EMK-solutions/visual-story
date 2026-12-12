import { everyItem, formatStoryboardSpec, specLabel, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import type { KeySnapshotRef, RevisionNote } from './revise-spec';
import { asksForLess, plain } from './revised-lines';
import { castSpec, type CastPicture } from './spec-cast';
import { pictureChanges, revisedOf } from './spec-compare';

/**
 * A revision that leaves out a key snapshot, or several items with their sentences, though no
 * note asks for less. Content that went into another key snapshot is not lost: a person may ask
 * for a merge, a split or another order in many words, and a silent step has nothing to lose.
 */

/** Words of a note that leave open what to change: the model may then rebuild the key snapshot. */
const LEAVES_OPEN = /\b(boring|dull|bland|ugly|messy|busy|crowded|cluttered|confusing|unclear|weak|too (?:much|many|long|full)|(?:do not|don['’]?t|doesn['’]?t|does not|not) (?:like|work|get|understand)|(?:make|do) (?:it|this|that) better|simpler|simplify|improve|rethink|redo|rework|(?:rewrite|replace) (?:it|this|that|these|them|the (?:picture|slide))|start over|something (?:else|different)|another (?:idea|picture|layout|way)|different (?:idea|picture|layout|way)|shorten|split)\b/i;
/** Words for a key snapshot that becomes part of another: a note beside it may ask for that. */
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

/** A key snapshot of the spec before that the revision does not have, and what went with it. */
export interface LostSnapshot {
  ref: KeySnapshotRef;
  snapshot: SpecKeySnapshot;
  lost: Lost;
  /** A note that leaves open what to change may mean this; nor is it certain when only a small part is lost. */
  isOpen: boolean;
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

const isLeftOpen = (ref: KeySnapshotRef, { notes, feedback = '' }: RevisionRequest): boolean => [...notes.filter((note) => note.scene === ref.scene && note.snapshot === ref.snapshot).map(({ note }) => note), feedback].some((text) => LEAVES_OPEN.test(text));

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

/** Each key snapshot of a scene of before, with the index of what it became. Undefined: it is gone. A new one in its place, in a scene as long as before, is the same with another name. */
function revisedIndexes(before: StoryboardSpec, after: StoryboardSpec): Array<Array<number | undefined>> {
  const [was, now] = [castSpec(before).pictures, castSpec(after).pictures];
  return was.map((scene, sceneIndex) => {
    const revised = now[sceneIndex] ?? [];
    const found = matches(scene, revised);
    return found.map((at, index) => at ?? (revised.length >= scene.length && !found.includes(index) ? index : undefined));
  });
}

/** The key snapshots that are gone with what they showed or said, though nothing asks for that. */
export function lostSnapshots(before: StoryboardSpec, after: StoryboardSpec, request: RevisionRequest): LostSnapshot[] {
  const indexes = revisedIndexes(before, after);
  return before.scenes.flatMap((scene, sceneIndex) =>
    scene.snapshots.flatMap((snapshot, index) => {
      if (indexes[sceneIndex]?.[index] !== undefined) return [];
      const ref = { scene: sceneIndex + 1, snapshot: index + 1 };
      const lost = lostFrom(snapshot, after);
      if (sizeOf(lost) === 0 || isAskedFor(ref, lost, request)) return [];
      const whole = sizeOf({ labels: [...new Set(everyItem(snapshot).map(({ label }) => label))], lines: snapshot.say });
      return [{ ref, snapshot, lost, isOpen: isLeftOpen(ref, request) || sizeOf(lost) * 2 < whole }];
    }),
  );
}

const quoted = (texts: readonly string[]): string => texts.map((text) => `"${text}"`).join(', ');
const named = ({ labels, lines }: Lost): string => [labels.length > 0 ? `shows ${quoted(labels)}` : '', lines.length > 0 ? `says ${quoted(lines)}` : ''].filter(Boolean).join(' and ');

/** What is told about them. One that is approved, or in a scene without notes, has a message already (`keptIssues`). */
export function lostSnapshotIssues(lost: readonly LostSnapshot[], { notes, approved = [] }: RevisionRequest): string[] {
  const isTold = (ref: KeySnapshotRef): boolean => !notes.some(({ scene }) => scene === ref.scene) || approved.some(({ scene, snapshot }) => scene === ref.scene && snapshot === ref.snapshot);
  return lost
    .filter(({ ref }) => !isTold(ref))
    .map(({ ref, snapshot: { name }, lost: what }) => `Key snapshot ${specLabel(ref.scene - 1, ref.snapshot - 1)}${name ? ` "${name}"` : ''} is gone, and no note asks for that: nothing else ${named(what)}. Put it back, changed only as the note says`);
}

/**
 * Several items of a key snapshot that stays are gone with a sentence, and nothing asks for it. Other
 * items in their place are a change on purpose. Told once, like a bare label.
 */
export function lostItemIssues(before: StoryboardSpec, after: StoryboardSpec, request: RevisionRequest): string[] {
  const indexes = revisedIndexes(before, after);
  const noted = new Set(request.notes.map(({ scene }) => scene));
  return before.scenes.flatMap((scene, sceneIndex) =>
    scene.snapshots.flatMap((old, index) => {
      const revised = after.scenes[sceneIndex]?.snapshots[indexes[sceneIndex]?.[index] ?? -1];
      const ref = { scene: sceneIndex + 1, snapshot: index + 1 };
      if (!revised || !noted.has(ref.scene) || request.approved?.some((each) => each.scene === ref.scene && each.snapshot === ref.snapshot)) return [];
      const lost = lostFrom(old, after);
      if (lost.labels.length < SEVERAL || lost.lines.length === 0 || isAskedFor(ref, lost, request)) return [];
      if (everyItem(old).length - everyItem(revised).length < SEVERAL) return [];
      return [`${specLabel(sceneIndex, index)}: ${quoted(lost.labels)} and ${lost.lines.length === 1 ? 'the sentence' : 'the sentences'} ${quoted(lost.lines)} are gone, and no note asks for that; keep them, changed only as the note says`];
    }),
  );
}

/** A silent return got labels to say when what it returns from was lost (`withDefaultLines`). */
function silentAsBefore(old: SpecKeySnapshot | undefined, revised: SpecKeySnapshot): SpecKeySnapshot {
  const labels = everyItem(revised).map(({ label }) => plain(label));
  return old?.say.length === 0 && revised.say.every((line) => labels.includes(plain(line))) ? { ...revised, say: [] } : revised;
}

/** The revision with the lost key snapshots back as they were: each after the one that it followed. */
export function withSnapshotsBack(before: StoryboardSpec, after: StoryboardSpec, lost: readonly LostSnapshot[]): StoryboardSpec {
  const indexes = revisedIndexes(before, after);
  return {
    ...after,
    scenes: after.scenes.map((scene, sceneIndex) => {
      const back = lost.filter(({ ref }) => ref.scene === sceneIndex + 1);
      /** Index of what stands before it in the revision, -1 at the start. */
      const follows = ({ ref }: LostSnapshot): number => (indexes[sceneIndex] ?? []).slice(0, ref.snapshot - 1).filter((at) => at !== undefined).at(-1) ?? -1;
      const putAfter = (index: number): SpecKeySnapshot[] => back.filter((each) => follows(each) === index).map(({ snapshot }) => snapshot);
      return { ...scene, snapshots: [...putAfter(-1), ...scene.snapshots.flatMap((snapshot, index) => [silentAsBefore(before.scenes[sceneIndex]?.snapshots[(indexes[sceneIndex] ?? []).indexOf(index)], snapshot), ...putAfter(index)])] };
    }),
  };
}

/** A reply that passes as it is. */
export const checkedSpec = (spec: StoryboardSpec): { ok: true; spec: StoryboardSpec; text: string; issues: string[] } => ({ ok: true, spec, text: formatStoryboardSpec(spec), issues: [] });
