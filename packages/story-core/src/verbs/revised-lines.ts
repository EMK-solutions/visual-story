import { bodyItems, everyItem, parseStoryboardSpec, specLabel, type SpecItem, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import type { GenerateSpecResult } from './generate-spec';
import type { RevisionNote } from './revise-spec';
import { revisedScenes } from './spec-compare';

/** A line this short may be a label spoken on purpose. */
const SHORT_LINE_WORDS = 3;

export const plain = (line: string): string => line.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!?,;:…]+$/, '');
const isSentence = (line: string): boolean => plain(line).split(' ').length > SHORT_LINE_WORDS;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const oneSpaced = (line: string): string => line.trim().replace(/\s+/g, ' ');

/**
 * A reply whose say lines differ from the old ones only in white space gets the old ones back, so a
 * line break that the model drops does not merge two speech segments. First the lines of the key
 * snapshot of the same name count, then those of the whole story: a line may move. The reply is not
 * checked yet, so what has another shape passes as it is.
 */
export function withOldLines(before: StoryboardSpec, reply: Record<string, unknown>): Record<string, unknown> {
  const olds = before.scenes.flatMap(({ snapshots }) => snapshots);
  const restored = (snapshot: unknown): unknown => {
    if (!isRecord(snapshot) || !Array.isArray(snapshot.say)) return snapshot;
    const known = [...olds.filter(({ name }) => name !== undefined && name === snapshot.name), ...olds].flatMap(({ say }) => say);
    const oldLine = (line: unknown): unknown => (typeof line === 'string' ? (known.find((old) => oneSpaced(old) === oneSpaced(line)) ?? line) : line);
    return { ...snapshot, say: snapshot.say.map(oldLine) };
  };
  if (!Array.isArray(reply.scenes)) return reply;
  return { ...reply, scenes: reply.scenes.map((scene: unknown) => (isRecord(scene) && Array.isArray(scene.snapshots) ? { ...scene, snapshots: scene.snapshots.map(restored) } : scene)) };
}

/** The draft of a reply, also of one that does not compile. */
export function draftedSpec({ spec, text }: Pick<GenerateSpecResult, 'spec' | 'text'>): StoryboardSpec | undefined {
  if (spec || !text) return spec;
  const parsed = parseStoryboardSpec(text);
  return parsed.ok ? parsed.spec : undefined;
}

/**
 * Key snapshots where the sentence about an element that was there before gave way to its bare
 * label, as happens when a note about places makes the model lay the picture out anew. A person
 * may ask for that, so it is told once and the same answer again stands.
 */
export function bareLabelIssues(before: StoryboardSpec, after: StoryboardSpec): string[] {
  const scenes = revisedScenes(before, after);
  return before.scenes.flatMap((scene, sceneIndex) =>
    scene.snapshots.flatMap((old, index) => {
      const revised = revisedSnapshot(old, index, after.scenes[scenes[sceneIndex] ?? -1]?.snapshots ?? []);
      if (!revised) return [];
      const [was, now] = [old.say.map(plain), revised.say.map(plain)];
      const labels = everyItem(old).map(({ label }) => plain(label));
      const lost = old.say.filter((line) => isSentence(line) && !labels.includes(plain(line)) && !now.includes(plain(line)));
      const bare = revised.say.filter((line) => labels.includes(plain(line)) && !was.includes(plain(line)));
      if (lost.length === 0 || bare.length === 0) return [];
      const quoted = (lines: readonly string[]): string => lines.map((line) => `"${line}"`).join(', ');
      return [`${specLabel(sceneIndex, index)}: ${quoted(bare)} ${bare.length === 1 ? 'is only a label as a say line' : 'are only labels as say lines'}; keep the sentences there were, word for word: ${quoted(lost)}. If the note cannot be done with them, leave the key snapshot as it was and list the note in notApplied`];
    }),
  );
}

/** Words of a note that ask for something to go. */
const ASKS_TO_REMOVE = /\b(drop|remove|delete|without|no|cut|skip|omit|hide|less|fewer|shorter|only|just the|lose|clear|get rid|merge|combine|condense|one picture|not needed|at most|too (?:many|much)|can go(?=\s*[.!]?\s*$)|(?:do not|don['’]?t) need|instead of (?:these|those|them|this|that)\b(?! \w)|take (?:\w+ ){0,3}(?:off|out|away)|leave (?:\w+ ){0,3}(?:off|out))\b/i;

/** The same words where they ask for nothing to go: "don't remove the logo", "only move it", "without changing the rest". */
const ASKS_TO_KEEP = /\b(?:(?:do not|don['’]?t|never) (?:drop|remove|delete|cut|skip|omit|hide|lose|clear|merge|combine)|without (?:chang|touch|los|remov|dropp|delet|mov)\w*|no (?:other |more )?changes?|only (?:move|change|turn|swap|make|set))\b/gi;

/** Whether a note asks for something to go. */
export const asksForLess = (note: string): boolean => ASKS_TO_REMOVE.test(note.replace(ASKS_TO_KEEP, ' '));

/** Words for another order, or another place in the story. Items have them too ("the first card"), so they count only with what they are about. */
const ORDER = /\b(before|after|first|last|earlier|later|then|order|reorder|swap|switch|reverse|into|together|up front|(?:to|at) the (?:very )?(?:start|beginning|end|front))\b/i;
const PART = '(?:parts?|scenes?|sections?|chapters?|pictures?|slides?|snapshots?)';
/** The key snapshot the note is beside, or a part of the story. */
const ABOUT_PART = new RegExp(`\\b(?:(?:move|put|bring|take|show|swap|switch) (?:this|it|these)(?= (?:before|after|first|last|earlier|later|into|to|at|with|up front)\\b)|${PART})\\b`, 'i');
const ONE_PART = /\b(?:(?:start|begin|open|end|close|finish) with|(?:one|a single) (?:part|scene|section|chapter)|(?:merge|combine|join)\b.*\b(?:parts|scenes|sections|chapters))\b/i;

/** The key snapshot the note is beside goes somewhere: "This should come first", "Move this up", "Join this with the services". */
const MOVES_THIS = new RegExp(
  `\\b(?:(?:this(?! (?:card|box|item|icon|label|word|line|row|column)\\b)|it|these)\\b.{0,25}\\b(?:comes?|goes?|belongs?|fits?)|(?:move|put|bring|take|pull|push|shift) (?:this|it|these))\\b.{0,25}\\b(?:first|last|before|after|earlier|sooner|later|up|down|forward|back|top(?![- ](?:left|right|corner|row))|end|start|beginning|${PART})\\b|\\b(?:join|merge|combine) (?:this|it|these) with\\b`,
  'i',
);

/** Whether a note clearly asks for another order or place of key snapshots and scenes: then nobody is asked or told about it. `names`: their titles and names, which a note may call them by. */
export function asksToMove(note: string, names: readonly string[]): boolean {
  if (ONE_PART.test(note) || MOVES_THIS.test(note)) return true;
  const said = ` ${plain(note).replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  const isNamed = names.some((name) => plain(name) !== '' && said.includes(` ${plain(name).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `));
  return ORDER.test(note) && (ABOUT_PART.test(note) || isNamed);
}

/** Text a revision lost while what it stood with is still there. */
interface LostText {
  word: 'title' | 'heading' | 'caption';
  text: string;
}

/**
 * Titles, headings and captions that are gone although their items stayed and no note about the
 * key snapshot asks to remove something, as when two columns become one. A new word in its place
 * is a change on purpose. Told once, like a bare label.
 */
export function lostTextIssues(before: StoryboardSpec, after: StoryboardSpec, notes: readonly Pick<RevisionNote, 'scene' | 'snapshot' | 'note'>[]): string[] {
  const scenes = revisedScenes(before, after);
  return before.scenes.flatMap((scene, sceneIndex) =>
    scene.snapshots.flatMap((old, index) => {
      const about = notes.filter((note) => note.scene === sceneIndex + 1 && note.snapshot === index + 1);
      const revised = revisedSnapshot(old, index, after.scenes[scenes[sceneIndex] ?? -1]?.snapshots ?? []);
      if (!revised || about.length === 0 || about.some(({ note }) => asksForLess(note))) return [];
      return lostTexts(old, revised).map(({ word, text }) => `${specLabel(sceneIndex, index)}: the ${word} "${text}" is gone. If a note asks for that, leave it out: return the same answer again. If not, keep it: ${KEPT_AS[word]}`);
    }),
  );
}

const KEPT_AS: Readonly<Record<LostText['word'], string>> = {
  title: 'in title',
  heading: 'in headers, also two in one ("A and B"), or as an item above its items',
  caption: 'as the caption of its item',
};

function lostTexts(old: SpecKeySnapshot, revised: SpecKeySnapshot): LostText[] {
  const items = new Map(everyItem(revised).map((item) => [plain(item.label), item]));
  const written = [...items.values()].flatMap(({ label, caption }) => [label, caption ?? '']).map(plain);
  const isGone = (text: string): boolean => !written.some((each) => each.includes(plain(text)));
  const stays = (list: readonly SpecItem[]): boolean => list.length > 0 && list.every(({ label }) => items.has(plain(label)));
  const lists = old.columns ?? old.rows ?? [];
  const headings = old.headers ?? [];
  const isFewer = (revised.headers?.length ?? 0) < headings.length;
  return [
    ...((revised.title?.length ?? 0) === 0 && stays(bodyItems(old)) ? (old.title ?? []) : []).map(({ label }) => ({ word: 'title' as const, text: label })),
    ...headings.filter((_, at) => isFewer && stays(lists[at] ?? [])).map(({ label }) => ({ word: 'heading' as const, text: label })),
    ...everyItem(old).flatMap(({ label, caption }) => (caption !== undefined && items.has(plain(label)) && items.get(plain(label))?.caption === undefined ? [{ word: 'caption' as const, text: caption }] : [])),
  ].filter(({ text }) => isGone(text));
}

/** The key snapshot of the same name, else the one at the same place. */
function revisedSnapshot(old: SpecKeySnapshot, index: number, revised: readonly SpecKeySnapshot[]): SpecKeySnapshot | undefined {
  return (old.name ? revised.find(({ name }) => name === old.name) : undefined) ?? revised[index];
}
