import { bodyItems, everyItem, specLabel, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';

/**
 * Hints for a new draft: slips that compile but that a model makes without meaning to. They
 * are told once, with the issues of the first attempt, and never again, so the same answer
 * returned stands. A revision gets none, and a stored spec always compiles without them.
 */

/** A line this short is a recap or a cue, repeated on purpose (`Next.`, `Back to the overview.`). */
const SHORT_LINE_WORDS = 3;
/** Looks that need no icon: an item without one is not out of line. */
const ICONLESS_LOOKS: ReadonlySet<string | undefined> = new Set(['text', 'box', 'stat', 'container']);
/** Fewer items than this cannot be told from a choice. */
const LEAST_ICON_PEERS = 3;

/** `brief`: what the draft was made from, when it is known. */
export function draftHints(spec: StoryboardSpec, brief = ''): string[] {
  return [...spec.scenes.flatMap((scene, sceneIndex) => scene.snapshots.flatMap((snapshot, index) => hintsOf(specLabel(sceneIndex, index), snapshot))), ...onlyFirstStandsOut(spec, brief)];
}

/**
 * A brief that asks to make every one of several things stand out. Only wording that can mean
 * nothing else: "one at a time" alone also says how things appear, and "each" what they show.
 */
const EACH_STANDS_OUT: readonly RegExp[] = [
  /(?<!\b(?:not|never|don['’]t)\s+)\b(?:highlight|spotlight|emphasi[sz]e)\s+(?:each|every)\b(?!\s+\w+['’]s)/i,
  /\b(?:highlight|spotlight|emphasi[sz]e)\s+(?:them|all|(?:all|the|these|those)\s+(?:three|four|five|six|\d)\s+\w+)\s+(?:in turn|one by one|one at a time|one after (?:another|the other))\b/i,
  /\b(?:one at a time|one by one|in turn|each)\b[^]*\b(?:highlight(?:ed)?|stands? out)\b[^.!?]*\bbefore the next one\b/i,
];
/** With two, the other one may be meant to stay as it is. */
const LEAST_IN_TURN = 3;

/** One of several things stands out, as if it were an example, though the brief asks for all of them. */
function onlyFirstStandsOut({ scenes }: StoryboardSpec, brief: string): string[] {
  if (!EACH_STANDS_OUT.some((words) => words.test(brief))) return [];
  const lit = scenes.flatMap(({ snapshots }, scene) => snapshots.flatMap((snapshot, index) => (snapshot.others === 'dim' ? everyItem(snapshot).map(({ label }) => ({ scene, index, label })) : [])));
  const [first] = lit;
  if (!first || lit.some(({ label }) => !isSame(label, first.label))) return [];
  const before = scenes[first.scene]?.snapshots.slice(0, first.index).filter(({ others }) => others !== 'dim').at(-1);
  const all = before ? bodyItems(before).map(({ label }) => label) : [];
  const left = all.filter((label) => !isSame(label, first.label));
  if (all.length < LEAST_IN_TURN || left.length === all.length) return [];
  return [`${specLabel(first.scene, first.index)}: only "${first.label}" stands out, and the brief asks for each in turn; add a key snapshot like it for ${left.map((label) => `"${label}"`).join(', ')}`];
}

const isSame = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

const hintsOf = (label: string, snapshot: SpecKeySnapshot): string[] => [...repeatedLines(label, snapshot), ...oddIcon(label, snapshot)];

const sentence = (line: string): string => line.trim().replace(/\s+/g, ' ').toLowerCase();
const wordCount = (line: string): number => sentence(line).split(' ').filter(Boolean).length;

/** Say lines that are one sentence, whatever its case and spaces. Not where the picture is one the camera came back to. */
function repeatedLines(label: string, { say, via }: SpecKeySnapshot): string[] {
  if (via?.move === 'back') return [];
  const groups = new Map<string, number[]>();
  say.forEach((line, index) => {
    if (wordCount(line) > SHORT_LINE_WORDS) groups.set(sentence(line), [...(groups.get(sentence(line)) ?? []), index + 1]);
  });
  return [...groups.values()].filter((lines) => lines.length > 1).map((lines) => `${label}: say lines ${linesWord(lines)} are the same sentence; write what is said about each item`);
}

function linesWord(lines: readonly number[]): string {
  const first = lines[0] as number;
  const last = lines.at(-1) as number;
  if (lines.length > 2 && last - first === lines.length - 1) return `${first} to ${last}`;
  return `${lines.slice(0, -1).join(', ')} and ${last}`;
}

/** One body item with an icon among items without, or the reverse. Not where one is picked out on purpose (`others: dim`). */
function oddIcon(label: string, snapshot: SpecKeySnapshot): string[] {
  if (ICONLESS_LOOKS.has(snapshot.look) || snapshot.others === 'dim') return [];
  const items = bodyItems(snapshot);
  if (items.length < LEAST_ICON_PEERS) return [];
  const withIcon = items.filter(({ icon }) => icon);
  const without = items.filter(({ icon }) => !icon);
  if (withIcon.length === 1) return [`${label}: only "${withIcon[0]?.label}" has an icon; give every item one, or none`];
  return without.length === 1 && withIcon.length > 1 ? [`${label}: only "${without[0]?.label}" has no icon; give every item one, or none`] : [];
}
