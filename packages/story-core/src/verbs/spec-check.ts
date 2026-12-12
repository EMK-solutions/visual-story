import { layoutEntry, SPEC_LAYOUTS, type SpecFieldKey, type SpecLayoutEntry, type Tracks } from '../layouts/catalogue';
import { RELEASED_LAYOUTS } from '../layouts/released';
import { SPEC_FIELDS } from '../spec-fields';
import { bodyItems, bodyLists, layoutOf, type SpecKeySnapshot } from '../storyboard-spec';
import { FEATURES } from './features';
import { HIGHLIGHT } from './features/highlight';
import type { GridCell } from './place-types';
import type { CastMention, CastPicture } from './spec-cast';
import { beatsPerItem, hasWays, revealBeats, withMainBeat } from './reveal-beats';
import { NEEDS_ICON, type CastLook } from './spec-content';

/**
 * Checks of the fields of a key snapshot, one function per rule. Each message says
 * what to do, in the words of the spec: labels and text field names, never ids.
 * What does not fit on the frame is for `place` to say.
 */

/** What to write instead of the patterns of the first spec format. */
const GONE_PATTERNS: Readonly<Record<string, string>> = {
  intro: 'layout: center with the element in items',
  'title-and-columns': 'title: … with layout: columns',
  'grid-catalogue': 'layout: grid, row or column with items',
  'hub-and-spoke': 'layout: ring with main and items',
  'regroup-circle': 'layout: ring with a new main, look: icon and reveal: together',
  'text-boxes': 'layout: row with look: box and reveal: together',
  'text-to-containers': 'layout: row with look: container, and list the boxes again',
  'boxes-side-by-side': 'layout: row with look: container, and write what each box holds as Box [Item, Item]',
};

/** The two that moved the camera, with the element they were about. */
const GONE_ZOOMS: Readonly<Record<string, (into: string) => string>> = {
  'zoom-into': (into) => `"via: zoom into ${into}" and a layout`,
  'rail-detail': (into) => `"via: zoom into ${into}", "layout: sidebar" and "main: ${into}"`,
};

/** `all`: every picture of the story. */
type Rule = (picture: CastPicture, before: CastPicture | undefined, all: readonly CastPicture[]) => string[];

const RULES: readonly Rule[] = [viaIssues, layoutIssues, contentIssues, unreadFields, trackIssues, biggerIssues, cellIssues, titleIssues, typingIssues, subItemIssues, iconIssues, sayIssues, repeatIssues, entryIssues, featureIssues, highlightIssues];

/** What is wrong with the fields of one key snapshot. `before`: the picture it is compared with, the one before it or the one the camera comes back to. */
export function checkSnapshot(picture: CastPicture, before: CastPicture | undefined, all: readonly CastPicture[] = [picture]): string[] {
  const rules: readonly Rule[] = picture.camera?.isPlain ? [plainBackIssues, sayIssues] : RULES;
  const told = new Set(picture.written && before ? repeatedIssues(picture.written, before, all) : []);
  return rules.flatMap((rule) => rule(picture, before, all).filter((issue) => !told.has(issue) || OWN_RULES.has(rule))).map((issue) => `${originOf(picture)}: ${issue}`);
}

/** What a highlight says itself: its lines and its own fields. All else it repeats from the picture before it. */
const OWN_RULES: ReadonlySet<Rule> = new Set<Rule>([sayIssues, repeatIssues, highlightIssues]);

/** What is wrong with the picture that a highlight repeats: it can only be changed there, where it is told. */
const repeatedIssues = (written: SpecKeySnapshot, before: CastPicture, all: readonly CastPicture[]): string[] =>
  RULES.filter((rule) => !OWN_RULES.has(rule) && !(rule === biggerIssues && written.bigger !== undefined)).flatMap((rule) => rule(before, all[before.from], all));

/** All key snapshots of a story, in order, and the chains among them. */
export function checkPictures(scenes: readonly CastPicture[][]): string[] {
  const pictures = scenes.flat();
  return [...pictures.flatMap((picture) => checkSnapshot(picture, pictures[picture.from], pictures)), ...scenes.flatMap(staircaseIssues)];
}

/** The patterns of the first spec formats that a spec still names. Nothing else can be checked while there are any. */
export function oldPatternIssues(label: string, snapshot: SpecKeySnapshot): string[] {
  const { pattern } = snapshot;
  if (pattern === undefined) return [];
  const into = GONE_ZOOMS[pattern];
  if (into) return [`${label}: the pattern ${pattern} is gone; write ${into(snapshot.main?.label ?? '<X>')}`];
  const instead = GONE_PATTERNS[pattern];
  return [`${label}: ${instead ? `pattern "${pattern}" is gone; use ${instead}` : `pattern "${pattern}" does not exist; use layout: ${RELEASED_LAYOUTS.join(', ')}`}`];
}

/**
 * Words of the spec that are not built yet (`arrivesIn` of a layout or a feature). Like an
 * old pattern they are answered before anything is cast: a layout that is not built is the
 * only issue of its key snapshot, else there is one per word.
 */
export function arrivalIssues(label: string, snapshot: SpecKeySnapshot): string[] {
  const entry = layoutEntry(snapshot);
  const later = entry?.arrivesIn ? [entry] : FEATURES.filter((feature) => feature.arrivesIn && feature.isUsed(snapshot));
  return later.map(({ name, arrivesIn }) => `${withKind(label, layoutOf(snapshot))}: "${name}" arrives in ${arrivesIn}`);
}

const withKind = (label: string, kind: string | undefined): string => (kind ? `${label} (${kind})` : label);

/** `1.2 (columns)`: a key snapshot and what it is. */
export function originOf({ label, snapshot, camera }: CastPicture): string {
  return withKind(label, camera?.isPlain ? 'back' : layoutOf(snapshot));
}

/** What the layout has to say itself (`SpecLayoutEntry.check`). */
function entryIssues(picture: CastPicture): string[] {
  return layoutEntry(picture.snapshot)?.check?.(picture) ?? [];
}

/** What the words that several layouts read have to say (`SpecFeature.issues`). */
function featureIssues(picture: CastPicture, before: CastPicture | undefined, all: readonly CastPicture[]): string[] {
  return FEATURES.filter((feature) => feature !== HIGHLIGHT).flatMap((feature) => feature.issues?.(picture, before, all) ?? []);
}

function highlightIssues(picture: CastPicture, before: CastPicture | undefined, all: readonly CastPicture[]): string[] {
  return HIGHLIGHT.issues?.(picture, before, all) ?? [];
}

const quoted = (names: readonly string[]): string => names.map((name) => `"${name}"`).join(', ');
const labels = (mentions: readonly CastMention[]): string => quoted(mentions.map(({ item }) => item.label));
const orList = (names: readonly string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : (names[0] ?? ''));

/** What stays through a camera move is what the picture lists, and what is pinned to a corner. */
function viaIssues({ snapshot, camera, pinned }: CastPicture): string[] {
  const isLeft = camera?.move === 'zoom' || camera?.move === 'move-on';
  const staysPut = snapshot.others === 'keep' || snapshot.others === 'dim';
  return isLeft && staysPut && pinned === undefined ? [`others: ${snapshot.others} does not work with a camera move; list what should come along`] : [];
}

/** Fields that change a picture. */
const CHANGING_FIELDS = ['titleLayout', 'widths', 'heights', 'gridColumns', 'look', 'mainLook', 'size', 'bigger', 'lines', 'direction', 'numbers'] as const;

/** What such a field is when neither the key snapshot nor its layout says. */
const PLAIN_VALUES: Partial<SpecKeySnapshot> = { titleLayout: 'row', lines: false, direction: 'across', numbers: false };

/** A `back` that lists nothing shows the earlier picture as it was, so a field that asks for another one would do nothing. */
function plainBackIssues({ snapshot, again }: CastPicture): string[] {
  if (!again) return [];
  const defaults: Partial<SpecKeySnapshot> = layoutEntry(again.snapshot)?.defaults ?? {};
  const isOther = (key: (typeof CHANGING_FIELDS)[number]): boolean => snapshot[key] !== undefined && JSON.stringify(snapshot[key]) !== JSON.stringify(again.snapshot[key] ?? defaults[key] ?? PLAIN_VALUES[key]);
  const isShown = (key: 'title' | 'headers'): boolean => (snapshot[key] ?? []).every(({ label }) => again[key].some(({ item }) => item.label.toLowerCase() === label.toLowerCase()));
  const isOtherDim = snapshot.others === 'dim' && again.snapshot.others !== 'dim';
  const other = [...(['title', 'headers'] as const).filter((key) => !isShown(key)), ...CHANGING_FIELDS.filter(isOther), ...(isOtherDim ? ['others'] : [])];
  if (other.length === 0) return [];
  return [`${quoted(other)} ${other.length === 1 ? 'does' : 'do'} nothing in a back without items, which shows ${again.label} as it was; list the whole picture with the change, or leave ${other.length === 1 ? 'it' : 'them'} out`];
}

/** The layout has what it needs: its main element, and its number of items. */
function layoutIssues(picture: CastPicture): string[] {
  const { snapshot, items } = picture;
  const entry = layoutEntry(snapshot);
  if (!entry) return snapshot.main ? ['say where main goes: layout sidebar (left) or ring (centre)'] : [];
  const needsMain = entry.needsMain && !snapshot.main ? [`${kindOf(entry)} needs main: ${entry.mainWord}`] : [];
  return [...needsMain, ...countIssues(entry, items.length)];
}

const kindOf = (entry: SpecLayoutEntry): string => `layout ${entry.name}`;

function countIssues({ name, items: { min } }: SpecLayoutEntry, count: number): string[] {
  if (name === 'center' && count !== 1) return [`center shows exactly one item, not ${count}; use row or column`];
  if (count >= min) return [];
  return name === 'ring' && count === 1 ? ['a ring needs at least two items; use sidebar for one'] : [`${name} needs items`];
}

/** One list holds the items. */
function contentIssues({ snapshot }: CastPicture): string[] {
  const reads = layoutEntry(snapshot)?.reads ?? [];
  const lists = (['columns', 'rows', 'items'] as const).filter((key) => (snapshot[key]?.length ?? 0) > 0 && reads.includes(key));
  return lists.length > 1 ? [`give ${orList(lists)}, not both`] : [];
}

/** What a field says that asks for nothing, in any layout. */
const IDLE_VALUES: Partial<SpecKeySnapshot> = { others: 'leave', lines: false, numbers: false, direction: 'across' };

/** Fields the layout does not act on. One that only repeats the default, or asks for no lines, does no harm. */
function unreadFields({ snapshot }: CastPicture): string[] {
  const entry = layoutEntry(snapshot);
  if (!entry) return [];
  const isIdle = (key: SpecFieldKey): boolean => {
    const value = snapshot[key];
    const isEmpty = value === undefined || (Array.isArray(value) && value.length === 0);
    const isDefault = value === IDLE_VALUES[key] || value === entry.defaults[key as keyof SpecLayoutEntry['defaults']];
    return isEmpty || isDefault;
  };
  const unread = SPEC_FIELDS.map((field) => field.key as SpecFieldKey | 'via' | 'layout' | 'pattern')
    .filter((key): key is SpecFieldKey => key !== 'via' && key !== 'layout' && key !== 'pattern')
    .filter((key) => !entry.reads.includes(key) && !isIdle(key));
  return unread.map((key) => {
    // Another layout would draw another picture, and the brief did not ask for it.
    if (key === 'lines') return `lines between the items of ${kindOf(entry)} can't be drawn yet; leave "lines" out and keep the layout`;
    // Only a layout the model may see is worth naming.
    const readers = SPEC_LAYOUTS.filter((each) => !each.arrivesIn && RELEASED_LAYOUTS.includes(each.name) && each.reads.includes(key)).map((each) => each.name);
    return `"${key}" does nothing in ${kindOf(entry)}; leave it out${readers.length > 0 ? `, or use ${orList(readers)}` : ''}`;
  });
}

/** One element of the picture itself is larger than the others in it. */
function biggerIssues({ snapshot, written, title, main, items }: CastPicture): string[] {
  const { bigger } = snapshot;
  if (bigger === undefined) return [];
  const listed = [...title, ...(main ? [main] : []), ...items];
  const isNamed = (label: string): boolean => label.toLowerCase() === bigger.toLowerCase();
  if (listed.some(({ item }) => isNamed(item.label))) {
    if (listed.length > 1) return [];
    const isLargest = (snapshot.size ?? layoutEntry(snapshot)?.defaults.size) === 'hero';
    const size = isLargest ? `, and "${bigger}" has the largest size already` : '';
    return [`bigger: nothing else is on this picture${size}; ${isLargest || written ? 'leave "bigger" out' : `use size for "${bigger}"`}`];
  }
  const box = items.find(({ holds }) => holds.some(isNamed));
  return [box ? `bigger: "${bigger}" is inside "${box.item.label}"; name the box, or list "${bigger}" as an item of its own` : `bigger: "${bigger}" is not in this picture; name one of ${labels(listed)}`];
}

const MAX_COLUMNS = 4;
const MIN_PERCENT = 10;
const PERCENT_SLACK = 1;
/** A grid without `rows`, `grid` or `at` picks its columns by the number of items. */
const gridColumnsFor = (count: number): number => (count <= 3 ? count : count === 4 ? 2 : count <= 6 ? 3 : MAX_COLUMNS);
const CORNERS: readonly GridCell[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
/** Columns and rows of a grid with named cells: corners alone make 2 by 2. */
const cellSide = (at: ReadonlyArray<{ cell: GridCell }>): number => (at.every(({ cell }) => CORNERS.includes(cell)) ? 2 : 3);

/** The columns and rows of a layout that `widths` and `heights` speak of: its entry says, or the rule for it here. */
function tracksOf(snapshot: SpecKeySnapshot): { columns?: Tracks; rows?: Tracks } {
  const own = layoutEntry(snapshot)?.tracks?.(snapshot);
  if (own) return own;
  const items = bodyItems(snapshot).map((item) => item.label);
  switch (layoutOf(snapshot)) {
    case 'row':
      return { columns: { word: 'item', names: items, count: items.length } };
    case 'column':
      return { columns: { word: 'side', names: ['the list', 'the empty side'], count: 2 }, rows: { word: 'item', names: items, count: items.length } };
    case 'columns': {
      const names = (snapshot.columns ?? [snapshot.items]).map((column) => column[0]?.label ?? '');
      return { columns: { word: 'column', names, count: names.length } };
    }
    case 'sidebar':
      return { columns: { word: 'side', names: [snapshot.main?.label ?? 'main', 'items'], count: 2 } };
    case 'grid': {
      const side = cellSide(snapshot.at ?? []);
      const longest = Math.max(1, ...(snapshot.rows ?? []).map((row) => row.length));
      const columns = snapshot.at ? side : (snapshot.gridColumns ?? (snapshot.rows ? longest : gridColumnsFor(items.length)));
      const rows = snapshot.at ? side : (snapshot.rows?.length ?? Math.ceil(items.length / columns));
      return { columns: { word: 'column', count: columns }, rows: { word: 'row', count: rows } };
    }
    default:
      return {};
  }
}

/** Percentages: one per track, at least 10% each, 100% together. */
function trackIssues({ snapshot }: CastPicture): string[] {
  const { columns, rows } = tracksOf(snapshot);
  const longest = Math.max(0, ...(snapshot.rows ?? []).map((row) => row.length));
  const count = snapshot.columns?.length ?? 0;
  return [
    ...(count > MAX_COLUMNS ? [`${count} columns are too many; use at most ${MAX_COLUMNS}`] : []),
    ...(snapshot.gridColumns !== undefined && longest > snapshot.gridColumns ? [`a row of ${longest} items does not fit gridColumns ${snapshot.gridColumns}; leave out gridColumns`] : []),
    ...percentIssues('widths', snapshot.widths, columns),
    ...percentIssues('heights', snapshot.heights, rows),
  ];
}

function percentIssues(field: 'widths' | 'heights', values: readonly number[] | undefined, tracks: Tracks | undefined): string[] {
  if (!values || !tracks) return [];
  const { word, names, count } = tracks;
  if (values.length !== count) {
    return [`${field} has ${values.length} value${values.length === 1 ? '' : 's'} for ${count} ${word}${count === 1 ? '' : 's'}${names ? ` (${quoted(names)})` : ''}; give one per ${word}`];
  }
  const small = values.find((value) => value < MIN_PERCENT);
  if (small !== undefined) return [`${small}% in ${field} is too small; give every ${word} at least ${MIN_PERCENT}%`];
  const sum = Math.round(values.reduce((total, value) => total + value, 0) * 100) / 100;
  return Math.abs(sum - 100) > PERCENT_SLACK ? [`${field} add up to ${sum}%, not 100%`] : [];
}

/** `at`: labels of this key snapshot, one per cell, with a cell for every item. `gridColumns` may say what the cells say. */
function cellIssues({ snapshot }: CastPicture): string[] {
  const { at } = snapshot;
  if (!at) return [];
  const items = bodyItems(snapshot).map((item) => item.label);
  const key = (label: string): string => label.toLowerCase();
  const isListed = (label: string): boolean => items.some((item) => key(item) === key(label));
  const side = cellSide(at);
  const cells = side * side;
  const other = snapshot.rows ? 'rows' : snapshot.gridColumns !== undefined && snapshot.gridColumns !== side ? 'gridColumns' : undefined;
  return [
    ...(other ? [`at places the items itself; leave out ${other}`] : []),
    ...at.filter(({ label }) => !isListed(label)).map(({ label }) => `"${label}" in at is not in items; use one of ${quoted(items)}`),
    ...at.flatMap(({ label, cell }, index) => {
      const earlier = at.slice(0, index);
      const sharing = earlier.find((entry) => entry.cell === cell);
      if (sharing) return [`"${sharing.label}" and "${label}" are both in ${cell}; give each its own cell`];
      return earlier.some((entry) => key(entry.label) === key(label)) ? [`"${label}" has two cells in at; give it one`] : [];
    }),
    ...(items.length > cells ? [`${items.length} items for ${cells} cells; ${cells === CORNERS.length ? 'name a cell such as center or top too, for 3 by 3 cells, or ' : ''}list fewer items`] : []),
  ];
}

function titleIssues({ snapshot }: CastPicture): string[] {
  const count = snapshot.title?.length ?? 0;
  if (!snapshot.titleLayout || snapshot.titleLayout === 'row' || count > 1) return [];
  return [`titleLayout needs a title of two or more items, not ${count}; leave it out`];
}

/** Only one text, alone, can be typed while its line is spoken. */
function typingIssues({ snapshot, items }: CastPicture): string[] {
  if (snapshot.reveal !== 'typing') return [];
  const item = items[0];
  const isText = snapshot.look === 'text' || (snapshot.look === undefined && !item?.item.icon);
  return layoutOf(snapshot) === 'center' && isText && item?.isNew ? [] : ['reveal typing needs layout center, look text and one new item; leave reveal out'];
}

function subItemIssues({ snapshot }: CastPicture): string[] {
  const { look } = snapshot;
  const holders = bodyItems(snapshot).filter((item) => item.subItems?.length);
  if (holders.length === 0 || look === undefined || look === 'container' || look === 'box') return [];
  // In a list they are points under their item.
  if (look === 'text' && layoutEntry(snapshot)?.isList) return [];
  return [`${quoted(holders.map((item) => item.label))} ${holders.length === 1 ? 'has' : 'have'} sub-items, which only a box can hold; use look container, or leave look out`];
}

function iconIssues({ snapshot, main, items }: CastPicture): string[] {
  const missing = (mentions: readonly CastMention[], look: CastLook | undefined): string[] =>
    look !== undefined && NEEDS_ICON.has(look) ? mentions.filter(({ item }) => !item.icon).map(({ item }) => `"${item.label}" has look ${look} but no icon`) : [];
  const mains = main ? [main] : items.filter(({ isMain }) => isMain);
  return [...missing(mains, snapshot.mainLook), ...missing(items.filter(({ isMain }) => !isMain), snapshot.look)];
}

/** The say lines of a picture: those of the place step, and before them the one spoken while the camera moves, when there is one more. */
export function linesOf(picture: CastPicture): { move?: string; lines: string[] } {
  const { say } = picture.snapshot;
  const [move, ...lines] = say;
  return move !== undefined && hasMoveLine(picture) ? { move, lines } : { lines: say };
}

/** A new `main` may take the extra line itself. */
const hasMainLine = ({ snapshot, main, units }: CastPicture): boolean => main?.isNew === true && units.length > 0 && snapshot.reveal !== 'together';

const hasMoveLine = (picture: CastPicture): boolean => {
  const { camera, snapshot } = picture;
  if (!camera || camera.isPlain || hasMainLine(picture) || snapshot.say.length < 2) return false;
  return lineIssues(picture, snapshot.say.length).length > 0 && lineIssues(picture, snapshot.say.length - 1).length === 0;
};

/** As many lines as the picture takes, or one more before them with a camera move. A plain `back`, and a picture that brings nothing, may be silent. */
function sayIssues(picture: CastPicture, before?: CastPicture): string[] {
  if (hasMoveLine(picture) || (picture.snapshot.say.length === 0 && (isReturnTo(picture, before) || bringsNothing(picture)))) return [];
  const issues = lineIssues(picture, picture.snapshot.say.length);
  const { camera } = picture;
  return camera && !camera.isPlain && !hasMainLine(picture) ? issues.map((issue) => `${issue}. One more line may come first, for the camera move`) : issues;
}

/** One say line per new item, or per new item and sub-item (`revealBeats`); one for all with `together`, and one when nothing is new. */
function lineIssues(picture: CastPicture, lines: number): string[] {
  const { snapshot, items } = picture;
  const count = `${lines} say line${lines === 1 ? '' : 's'}`;
  const isTogether = (snapshot.reveal ?? layoutEntry(snapshot)?.defaults.reveal) === 'together';
  const units = picture.unitLabels;
  if (units.length === 0) return lines === 1 ? [] : [`nothing is new here, so it takes 1 say line, not ${lines}${picture.camera?.isPlain ? '; a plain back may also have none' : ''}`];
  if (isTogether) return lines === 1 ? [] : [`reveal together takes 1 say line, not ${lines}`];
  if (withMainBeat(picture.main?.isNew === true, lines, (count) => revealBeats(picture.arrivals, count))) return [];
  if (hasWays(picture.arrivals)) return [boxLinesIssue(picture, count)];
  const kept = items.filter((item) => !item.isNew && item.newChildren.length === 0);
  const aside = kept.length > 0 ? `. ${labels(kept)} ${kept.length === 1 ? 'is' : 'are'} already on screen and ${kept.length === 1 ? 'gets' : 'get'} no line` : '';
  return [`${count} for ${units.length} new item${units.length === 1 ? '' : 's'}; write one ${units.length === 1 ? `for ${quoted(units)}` : `each, in this order: ${quoted(units)}`}${aside}`];
}

/** The two ways to speak boxes, each with its count and its order. */
function boxLinesIssue({ arrivals, unitLabels }: CastPicture, count: string): string {
  const owners = arrivals.filter((arrival) => arrival.isNew || arrival.children.length > 0).map(({ owner }) => owner);
  const perItem = beatsPerItem(arrivals).length;
  const one = perItem === 1 ? `1 line for ${quoted(owners)} with all it holds` : `${perItem} lines, one per item with all it holds: ${quoted(owners)}`;
  return `${count}; write ${one}; or ${unitLabels.length} lines, one per item and sub-item, in this order: ${quoted(unitLabels)}`;
}

/** Fields that change the picture when its elements stay the same. */
const PICTURE_FIELDS: readonly SpecFieldKey[] = ['bigger', 'titleLayout', 'gridColumns', 'widths', 'heights', 'lines'];

/** The same picture as the one before, with nothing new and nothing gone. */
function repeatIssues(picture: CastPicture, before: CastPicture | undefined): string[] {
  if (!before || picture.camera) return [];
  const isAgain = isSamePicture(picture, before);
  return isAgain ? [`this is the same picture as ${before.label}; remove it, or change what it shows`] : [];
}

/** It shows only what is on screen already, as the highlight it follows is over, so it may pass without a word, as a plain `back` may. A spotlight is there to be looked at: it has a line. */
export const bringsNothing = (picture: CastPicture): boolean =>
  picture.from >= 0 && picture.camera === undefined && picture.snapshot.others !== 'dim' && picture.units.length === 0 && mentionsOf(picture).every(({ isNew }) => !isNew);

/** Nobody speaks over it, and that is as it should be. */
export const isSilent = (picture: CastPicture, all: readonly CastPicture[]): boolean => picture.snapshot.say.length === 0 && (isPlainReturn(picture, all) || bringsNothing(picture));

/** A `back` that shows the earlier picture as it was: it lists nothing, or exactly that. */
export function isPlainReturn(picture: CastPicture, all: readonly CastPicture[]): boolean {
  return picture.snapshot.say.length < 2 && isReturnTo(picture, all[picture.from]);
}

function isReturnTo(picture: CastPicture, earlier: CastPicture | undefined): boolean {
  const { camera } = picture;
  return camera?.move === 'back' && (camera.isPlain === true || (earlier !== undefined && isSamePicture(picture, earlier)));
}

/** Nothing new, nothing gone, and all in the same places. */
function isSamePicture(picture: CastPicture, before: CastPicture): boolean {
  const mentions = mentionsOf(picture);
  const isStill = mentions.every((mention) => !mention.isNew && mention.form === undefined) && picture.units.length === 0;
  const keepsAll = before.rest.every(({ label }) => picture.rest.some((each) => each.label === label));
  return isStill && keepsAll && shapeOf(picture) === shapeOf(before);
}

const mentionsOf = ({ title, main, headers, items }: CastPicture): CastMention[] => [...title, ...(main ? [main] : []), ...headers, ...items];

/** Everything that decides where the elements of a picture stand and what is marked on them, as one text. */
function shapeOf(picture: CastPicture): string {
  const { snapshot } = picture;
  const entry = layoutEntry(snapshot);
  const groups = bodyLists(snapshot).map((group) => group.length);
  const size = snapshot.size ?? entry?.defaults.size;
  const at = (snapshot.at ?? []).map(({ label, cell }) => `${label.toLowerCase()} ${cell}`).sort();
  const marks = mentionsOf(picture).map(({ caption, status, number }) => [caption, status, number]);
  const state = [snapshot.direction ?? 'across', picture.headers.map(({ id }) => id), marks, picture.dimmed, snapshot.others === 'dim' && picture.rest.some(({ isPinned }) => !isPinned)];
  return JSON.stringify([entry?.name, size, groups, at, ...state, picture.title.map((mention) => mention.id), mentionsOf(picture).map((mention) => mention.id), picture.items.map((item) => item.holds), PICTURE_FIELDS.map((key) => snapshot[key] ?? null)]);
}

/** Key snapshots in a row that each add one item to the same picture: one build-up, cut up. Boxes fill in steps of their own. */
function staircaseIssues(pictures: readonly CastPicture[]): string[] {
  const isStep = (index: number): boolean => {
    const [before, picture] = [pictures[index - 1], pictures[index]];
    return before !== undefined && picture !== undefined && !picture.camera && addsOneItem(before, picture);
  };
  return pictures.flatMap((picture, index) => {
    if (!isStep(index) || isStep(index + 1)) return [];
    let first = index;
    while (isStep(first - 1)) first -= 1;
    if (first === index) return [];
    const steps = pictures.slice(first, index + 1).map(({ label }) => label);
    return [`${steps.slice(0, -1).join(', ')} and ${picture.label} each add one item to ${pictures[first - 1]?.label}; put all items in one key snapshot, with one say line each`];
  });
}

function addsOneItem(before: CastPicture, picture: CastPicture): boolean {
  const old = before.items.map((item) => item.id);
  const isBox = picture.items.some((item) => item.shows === 'box' || item.shows === 'container');
  const isSame = layoutOf(before.snapshot) === layoutOf(picture.snapshot) && String(before.title.map((item) => item.id)) === String(picture.title.map((item) => item.id));
  const fresh = picture.items.filter((item) => !old.includes(item.id));
  return isSame && !isBox && fresh.length === 1 && fresh[0]?.isNew === true && old.length === picture.items.length - 1 && before.main?.id === picture.main?.id;
}
