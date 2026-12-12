import { bodyItems, everyItem, specLabel, type SpecItem, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import { compileStoryboardSpec } from './from-spec';
import { castSpec } from './spec-cast';
import { eachSnapshot, withItems } from './spec-tidy';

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
const CARD_LOOK = 'icon-label';

/** `brief`: what the draft was made from, when it is known. */
export function draftHints(spec: StoryboardSpec, brief = ''): string[] {
  return [...spec.scenes.flatMap((scene, sceneIndex) => scene.snapshots.flatMap((snapshot, index) => hintsOf(specLabel(sceneIndex, index), snapshot, asksForOneIcon(brief)))), ...onlyFirstStandsOut(spec, brief), ...wordsBesideCards(spec)];
}

/**
 * An element that stood alone as words and then stands as words among cards. The advice is
 * tried first: with it the spec compiles, and all items of the second picture look alike.
 */
function wordsBesideCards(spec: StoryboardSpec): string[] {
  const pictures = castSpec(spec).pictures.flat();
  return pictures.flatMap((picture, number) => {
    const { snapshot, items, label } = picture;
    const [word, ...others] = items.filter(({ look }) => look === 'text');
    const isAmongCards = items.length > 1 && items.every((item) => item === word || item.drawn.startsWith('card '));
    const alone = pictures.slice(0, number).find((each) => each.items.length === 1 && each.items[0]?.id === word?.id && each.items[0]?.isNew === true);
    if (!word || word.isNew || others.length > 0 || !isAmongCards || !alone || snapshot.look || alone.snapshot.look || alone.written || picture.written) return [];
    const places = [alone.label, label];
    const changed = eachSnapshot(spec, (each, scene, index) => (places.includes(specLabel(scene, index)) ? { ...each, look: CARD_LOOK } : each));
    const isAlike = compileStoryboardSpec(changed).ok && castSpec(changed).pictures.flat()[number]?.items.every(({ drawn }) => drawn.startsWith('card ')) === true;
    return isAlike ? [`${label}: "${word.item.label}" stands as words beside cards; write look "${CARD_LOOK}" in both ${alone.label} and ${label}`] : [];
  });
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

const hintsOf = (label: string, snapshot: SpecKeySnapshot, isOneIconAsked: boolean): string[] => [...repeatedLines(label, snapshot), ...oddIcon(label, snapshot, isOneIconAsked)];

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

/** The body items with an icon and those without, where the two are to look alike. */
function iconPeers(snapshot: SpecKeySnapshot): { withIcon: SpecItem[]; without: SpecItem[] } {
  const items = ICONLESS_LOOKS.has(snapshot.look) || snapshot.others === 'dim' ? [] : bodyItems(snapshot);
  if (items.length < LEAST_ICON_PEERS) return { withIcon: [], without: [] };
  return { withIcon: items.filter(({ icon }) => icon), without: items.filter(({ icon }) => !icon) };
}

/** The brief speaks of icons or pictures: which items get one is not for code to say. Some of these words mean other things too ("check the numbers"); then the icon stays as well, and the hint asks. */
const ICON_WORDS = /\b(?:icons?|logos?|symbols?|emojis?|pictograms?|pictures?|images?|signs?|marks?|ticks?|checks?|checkmarks?|photos?|drawings?|badges?|illustrations?|graphics?)\b/i;
/** A shorter part of an icon's name says nothing (`x`, `up`). */
const LEAST_NAME_PART = 3;

/** A word in lower case as it may stand in the singular: `batteries` is `batteries`, `batterie`, `batteri` and `battery`. */
const singulars = (word: string): string[] => [word, word.replace(/s$/, ''), word.replace(/es$/, ''), word.replace(/ies$/, 'y')];
const wordsIn = (text: string): string[] => text.toLowerCase().match(/[a-z]+/g) ?? [];

/** The brief names what the icon shows: "put a small rocket next to it" for `rocket`, "a star" for `stars`. */
function namesIcon(brief: string, icon: string): boolean {
  const named = new Set(wordsIn(brief).flatMap(singulars));
  return wordsIn(icon).some((part) => part.length >= LEAST_NAME_PART && singulars(part).some((each) => each.length >= LEAST_NAME_PART && named.has(each)));
}
/** "With a rocket icon": one thing is to have an icon, and the others are not mentioned. */
const ONE_ICON = /\ban?\s+(?:[\w-]+\s+){0,2}icon\b/i;
const MANY_ICONS = /\bicons\b|\b(?:each|every|all|both)\b[^.!?]*\bicon\b|\bicon\b[^.!?]*\b(?:each|every|all|both)\b/i;
const asksForOneIcon = (brief: string): boolean => ONE_ICON.test(brief) && !MANY_ICONS.test(brief);

/** Looks that show an icon beside the label, so that without it the label stands as it did. */
const CARD_LOOKS: ReadonlySet<string | undefined> = new Set([undefined, 'icon-label']);

/**
 * The only icon among three or more items goes, in the whole story, when the brief asks for
 * none, neither by a word for icons nor by what it shows. Not where the element is also shown by its icon, or alone, as `main` or title, or
 * beside others that have one: there the hint asks the model.
 */
export function withoutOddIcon(spec: StoryboardSpec, brief: string): StoryboardSpec {
  if (ICON_WORDS.test(brief)) return spec;
  const snapshots = spec.scenes.flatMap((scene) => scene.snapshots);
  const odd = snapshots.flatMap((snapshot) => {
    const { withIcon, without } = iconPeers(snapshot);
    return withIcon.length === 1 && without.length > 0 ? withIcon.filter(({ icon = '' }) => !namesIcon(brief, icon)).map(({ label }) => label) : [];
  });
  const gone = odd.filter((label) => snapshots.every((snapshot) => isPlainCard(label, snapshot)));
  if (gone.length === 0) return spec;
  const withoutIcon = ({ icon: _icon, ...item }: SpecItem): SpecItem => item;
  return eachSnapshot(spec, (snapshot) => withItems(snapshot, (item) => (gone.some((label) => isSame(label, item.label)) ? withoutIcon(item) : item)));
}

/** The element is not in the picture, or a card among others of which none has an icon. */
function isPlainCard(label: string, snapshot: SpecKeySnapshot): boolean {
  const isIt = (item: SpecItem): boolean => isSame(item.label, label);
  if (snapshot.via?.move === 'zoom' && isSame(snapshot.via.into, label)) return false;
  if (!everyItem(snapshot).some(isIt)) return true;
  const items = bodyItems(snapshot);
  const isCard = CARD_LOOKS.has(snapshot.look) && (CARD_LOOKS.has(snapshot.mainLook) || !snapshot.main || !isIt(snapshot.main));
  const isAmongOthers = snapshot.others === 'dim' || (items.length > 1 && items.every((item) => isIt(item) || !item.icon));
  return isCard && items.some(isIt) && isAmongOthers;
}

/** One body item with an icon among items without, or the reverse. Not where one is picked out on purpose (`others: dim`). */
function oddIcon(label: string, snapshot: SpecKeySnapshot, isOneIconAsked: boolean): string[] {
  const { withIcon, without } = iconPeers(snapshot);
  if (withIcon.length === 1 && without.length > 0) return isOneIconAsked ? [] : [`${label}: only "${withIcon[0]?.label}" has an icon; give every item one, or none`];
  return without.length === 1 && withIcon.length > 1 ? [`${label}: only "${without[0]?.label}" has no icon; give every item one, or none`] : [];
}
