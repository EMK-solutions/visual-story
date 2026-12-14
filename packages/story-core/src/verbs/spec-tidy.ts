import { layoutEntry, type SpecFieldKey } from '../layouts/catalogue';
import { joinLines } from '../speech';
import { bodyItems, bodyLists, everyItem, layoutOf, type SpecItem, type SpecKeySnapshot, type SpecSize, type StoryboardSpec } from '../storyboard-spec';
import { FEATURES } from './features';
import { asksForBox, markedBoxes } from './features/box-source';
import { castSpec, type CastPicture } from './spec-cast';
import { bringsNothing, isPlainReturn } from './spec-check';
import { isPinning } from './spec-views';

/**
 * Slips of a drafted spec that need no second try: a field that does nothing where
 * it stands, a key snapshot without a say line that has one thing to say, several
 * lines where one beat has room for one, and a small element in a corner that is
 * listed again at its corner after a camera move, which would make it a tile. A field that
 * carries content or asks for a place is not dropped: the model has to hear that
 * the layout cannot do it.
 */

/** Percentages this close share the room equally, as a layout does without them. */
const EQUAL_PERCENT = 1;

export const eachSnapshot = (spec: StoryboardSpec, change: (snapshot: SpecKeySnapshot, scene: number, index: number) => SpecKeySnapshot): StoryboardSpec => ({
  ...spec,
  scenes: spec.scenes.map((scene, sceneIndex) => ({ ...scene, snapshots: scene.snapshots.map((snapshot, index) => change(snapshot, sceneIndex, index)) })),
});

/** The spec without the slips that the features know of in the key snapshots that use them (`SpecFeature.tidy`). Each sees what those before it left. */
export function withTidyFeatures(spec: StoryboardSpec): StoryboardSpec {
  return FEATURES.reduce((known, feature) => {
    if (!feature.tidy || !known.scenes.some((scene) => scene.snapshots.some((snapshot) => feature.isUsed(snapshot)))) return known;
    const { pictures } = castSpec(known);
    return eachSnapshot(known, (snapshot, scene, index) => {
      const picture = pictures[scene]?.[index];
      return picture && feature.isUsed(snapshot) ? (feature.tidy?.(snapshot, picture) ?? snapshot) : snapshot;
    });
  }, spec);
}

/**
 * Boxes that hold nothing and are given a caption, status or number, here or in another
 * key snapshot, are cards: the key snapshots that ask for the boxes lose their `look`, so
 * all items without sub-items there are cards of one kind.
 */
export function withMarkedCards(spec: StoryboardSpec): StoryboardSpec {
  if (!spec.scenes.some(({ snapshots }) => snapshots.some((snapshot) => [snapshot.look, snapshot.mainLook].some((look) => look === 'box' || look === 'container')))) return spec;
  const { pictures } = castSpec(spec);
  const all = pictures.flat();
  const ids = markedBoxes(all);
  if (ids.size === 0) return spec;
  const asks = (id: string, picture: CastPicture): boolean => asksForBox(id, picture);
  // The items beside them become cards too, and then have to be cards everywhere.
  for (let size = 0; size !== ids.size; ) {
    size = ids.size;
    for (const picture of all.filter((each) => [...ids].some((id) => asks(id, each)))) for (const { id } of picture.items) if (asks(id, picture)) ids.add(id);
  }
  const wasText = (id: string, picture: CastPicture): boolean => all.slice(0, all.indexOf(picture)).flatMap(({ items }) => items).filter((item) => item.id === id).at(-1)?.look === 'text';
  return eachSnapshot(spec, (snapshot, scene, index) => {
    const picture = pictures[scene]?.[index];
    if (!picture || ![...ids].some((id) => asks(id, picture))) return snapshot;
    const isMain = (id: string): boolean => picture.main?.id === id || picture.items.some((item) => item.id === id && item.isMain === true);
    const { look, mainLook, ...rest } = snapshot;
    const isMainCard = [...ids].some((id) => isMain(id) && asks(id, picture));
    const isBodyCard = [...ids].some((id) => !isMain(id) && asks(id, picture));
    // Without a look an element keeps the one it has, and a text has no room for a mark.
    const own = picture.items.some(({ id }) => wasText(id, picture)) && !picture.items.some(({ holds }) => holds.length > 0) ? { look: 'icon-label' as const } : {};
    return { ...rest, ...(isBodyCard ? own : look ? { look } : {}), ...(mainLook && !isMainCard ? { mainLook } : {}) };
  });
}

/** The spec without the fields that change nothing in their key snapshot. */
export function withoutIdleFields(spec: StoryboardSpec): StoryboardSpec {
  return eachSnapshot(spec, (snapshot) => {
    const idle = idleFields(snapshot);
    return Object.fromEntries(Object.entries(snapshot).filter(([key]) => !idle.includes(key as SpecFieldKey))) as unknown as SpecKeySnapshot;
  });
}

function idleFields(snapshot: SpecKeySnapshot): SpecFieldKey[] {
  const entry = layoutEntry(snapshot);
  const isUnread = (key: SpecFieldKey): boolean => entry !== undefined && !entry.reads.includes(key);
  const areEqual = (values: readonly number[] = []): boolean => Math.max(...values) - Math.min(...values) <= EQUAL_PERCENT;
  const longest = Math.max(0, ...(snapshot.rows ?? []).map((row) => row.length));
  const isUneven = snapshot.rows?.some((row) => row.length !== longest) === true;
  const checks: Array<[SpecFieldKey, boolean]> = [
    // With it, the short row of two uneven ones would stand in the first columns.
    ['gridColumns', (isUnread('gridColumns') && snapshot.gridColumns === columnsOf(snapshot)) || longest > (snapshot.gridColumns ?? Infinity) || isUneven],
    ['widths', isUnread('widths') && areEqual(snapshot.widths)],
    ['heights', isUnread('heights') && areEqual(snapshot.heights)],
    ['mainLook', isUnread('mainLook')],
    ['lines', isUnread('lines') && snapshot.lines === false],
    ['others', isUnread('others')],
    ['bigger', isOnlyElement(snapshot)],
    ['titleLayout', isUnread('titleLayout') || (snapshot.title?.length ?? 0) < 2],
  ];
  return checks.filter(([, isIdle]) => isIdle).map(([key]) => key);
}

/** `bigger` names the one thing the key snapshot lists. */
function isOnlyElement({ title = [], main, bigger, ...lists }: SpecKeySnapshot): boolean {
  const listed = [...title, ...(main ? [main] : []), ...bodyItems(lists)];
  return bigger !== undefined && listed.length === 1 && listed[0]?.label.toLowerCase() === bigger.toLowerCase();
}

const LARGER: Partial<Record<SpecSize, SpecSize>> = { small: 'normal', normal: 'large', large: 'hero' };

/** A revision where `bigger` names the only element of a picture: it gets the next size. One at the largest stays as it is, and the checker answers. */
export function withLargerAlone(spec: StoryboardSpec): StoryboardSpec {
  if (!spec.scenes.some(({ snapshots }) => snapshots.some(isOnlyElement))) return spec;
  const { pictures } = castSpec(spec);
  return eachSnapshot(spec, (snapshot, scene, index) => {
    const picture = pictures[scene]?.[index];
    const { bigger: _bigger, ...rest } = snapshot;
    const size = LARGER[snapshot.size ?? layoutEntry(snapshot)?.defaults.size ?? 'normal'];
    // A spotlight lists one element and shows the others dim; `size` is for items, not for a title.
    const isAlone = isOnlyElement(snapshot) && bodyItems(snapshot).length === 1 && snapshot.others !== 'dim' && picture?.camera?.isPlain !== true;
    return isAlone && size ? { ...rest, size } : snapshot;
  });
}

/** Layouts that show one list and nothing but a list: a column each, or all in one column, says the same. */
const LIST_LAYOUTS: ReadonlySet<string | undefined> = new Set(['timeline', 'cycle', 'sequence', 'row']);

/** `columns` in a layout that shows one list become its `items`, or go when they only repeat them. */
export function withOneList(spec: StoryboardSpec): StoryboardSpec {
  return eachSnapshot(spec, (snapshot) => {
    const { columns, ...rest } = snapshot;
    if (!columns || !LIST_LAYOUTS.has(layoutOf(snapshot)) || snapshot.headers || snapshot.direction === 'down') return snapshot;
    const listed = columns.flat();
    if (snapshot.items.length > 0) return listed.every((item) => isRepeated(item, snapshot.items)) ? rest : snapshot;
    return columns.length === 1 || columns.every((column) => column.length === 1) ? { ...rest, items: listed } : snapshot;
  });
}

/** The item is in the list with all it says here, or it is the caption of one that is. */
function isRepeated({ label, ...marks }: SpecItem, items: readonly SpecItem[]): boolean {
  const isSame = (text?: string): boolean => text?.toLowerCase() === label.toLowerCase();
  const given = Object.entries(marks);
  return items.some((item) => (isSame(item.label) && given.every(([key, value]) => JSON.stringify(item[key as keyof SpecItem]) === JSON.stringify(value))) || (isSame(item.caption) && given.length === 0));
}

/** An icon or a tone that one picture gives and another leaves out, or gives differently: the element has the first one of the story everywhere. */
export function withOneMark(spec: StoryboardSpec): StoryboardSpec {
  const { restated } = castSpec(spec);
  return restated.reduce((known, { label, key }) => {
    const isIt = (item: SpecItem): boolean => item.label.toLowerCase() === label.toLowerCase();
    const given = known.scenes.flatMap(({ snapshots }) => snapshots.flatMap(everyItem)).find((item) => isIt(item) && item[key] !== undefined)?.[key];
    return given === undefined ? known : eachSnapshot(known, (snapshot) => withItems(snapshot, (item) => (isIt(item) ? { ...item, [key]: given } : item)));
  }, spec);
}

/** The key snapshot with every element and sub-item changed. Headers are labels only. */
export function withItems(snapshot: SpecKeySnapshot, change: (item: SpecItem) => SpecItem): SpecKeySnapshot {
  const all = (items: readonly SpecItem[]): SpecItem[] => items.map((item) => change(item.subItems ? { ...item, subItems: item.subItems.map(change) } : item));
  const { title, main, items, columns, rows } = snapshot;
  return {
    ...snapshot,
    ...(title ? { title: all(title) } : {}),
    ...(main ? { main: all([main])[0] as SpecItem } : {}),
    items: all(items),
    ...(columns ? { columns: columns.map(all) } : {}),
    ...(rows ? { rows: rows.map(all) } : {}),
  };
}

/** The columns a layout other than a grid shows. */
function columnsOf(snapshot: SpecKeySnapshot): number {
  const layout = layoutOf(snapshot);
  return layout === 'row' ? snapshot.items.length : layout === 'columns' ? bodyLists(snapshot).length : 1;
}

/** The spec where a small element that a camera move brings along in its corner, and that is listed there once more, just stays in its corner. */
export function withKeptCorners(spec: StoryboardSpec): StoryboardSpec {
  const places = spec.scenes.flatMap((scene, sceneIndex) => scene.snapshots.map((_, index) => [sceneIndex, index] as const));
  return places.reduce((known, [scene, index]) => {
    const snapshot = known.scenes[scene]?.snapshots[index];
    const changed = snapshot && withoutCorner(snapshot);
    if (!changed) return known;
    const next = eachSnapshot(known, (each) => (each === snapshot ? changed : each));
    return staysSmall(castSpec(next).pictures[scene]?.[index], snapshot.at?.[0]) ? next : known;
  }, spec);
}

/** The picture after a camera move without the one item that it places in a cell. Undefined when the item is to be there itself: with sub-items or as the larger one, or in tracks of a given size. */
function withoutCorner(snapshot: SpecKeySnapshot): SpecKeySnapshot | undefined {
  const { at = [], gridColumns: _columns, ...rest } = snapshot;
  const isPlaced = ({ label }: { label: string }): boolean => label.toLowerCase() === at[0]?.label.toLowerCase();
  const items = bodyItems(snapshot);
  const isMove = snapshot.via !== undefined && snapshot.via.move !== 'back' && snapshot.others === undefined;
  const isWanted = items.some((item) => isPlaced(item) && item.subItems?.length) || isPlaced({ label: snapshot.bigger ?? '' }) || snapshot.widths !== undefined || snapshot.heights !== undefined;
  if (!isMove || isWanted || at.length !== 1 || items.length < 2 || !snapshot.items.some(isPlaced)) return undefined;
  return { ...rest, items: snapshot.items.filter((item) => !isPlaced(item)) };
}

/** It still stands in that corner, small, with nothing said about it. */
function staysSmall(picture: CastPicture | undefined, corner: NonNullable<SpecKeySnapshot['at']>[number] | undefined): boolean {
  const pinned = picture?.rest.find(({ label }) => label.toLowerCase() === corner?.label.toLowerCase())?.from?.snapshot;
  return pinned !== undefined && isPinning(pinned) && pinned.size === 'small' && pinned.at?.[0]?.cell === corner?.cell;
}

/** Several lines for a picture that comes in one beat are one line. After a camera move the first stays apart. */
export function withJoinedLines(spec: StoryboardSpec): StoryboardSpec {
  if (spec.scenes.every((scene) => scene.snapshots.every((snapshot) => snapshot.say.length < 2))) return spec;
  const { pictures } = castSpec(spec);
  return eachSnapshot(spec, (snapshot, scene, index) => {
    const picture = pictures[scene]?.[index];
    if (!picture || snapshot.say.length < 2 || !isOneBeat(picture)) return snapshot;
    const [first = '', ...rest] = snapshot.say;
    const takesMoveLine = picture.camera !== undefined && picture.camera.isPlain !== true;
    return { ...snapshot, say: takesMoveLine ? [first, joinLines(rest)] : [joinLines(snapshot.say)] };
  });
}

const isTogether = ({ snapshot }: CastPicture): boolean => (snapshot.reveal ?? layoutEntry(snapshot)?.defaults.reveal) === 'together';
/** It has one thing to say: one new thing at most, or all at once. A new `main` beside a new item has a line of its own. */
const isOneBeat = (picture: CastPicture): boolean => isTogether(picture) || picture.units.length === 0 || (picture.units.length === 1 && picture.main?.isNew !== true);

/** A key snapshot without a say line speaks the label of the one thing that is new in it, or of what it is about. With `together` it names all its new items. One with nothing new stays silent, as does a `back` to the picture as it was. */
export function withDefaultLines(spec: StoryboardSpec): StoryboardSpec {
  if (spec.scenes.every((scene) => scene.snapshots.every((snapshot) => snapshot.say.length > 0))) return spec;
  const { pictures } = castSpec(spec);
  return eachSnapshot(spec, (snapshot, scene, index) => {
    const picture = pictures[scene]?.[index];
    const line = snapshot.say.length === 0 && picture && !isPlainReturn(picture, pictures.flat()) && !bringsNothing(picture) ? defaultLine(picture) : undefined;
    return line ? { ...snapshot, say: [line] } : snapshot;
  });
}

function defaultLine(picture: CastPicture): string | undefined {
  const { title, main, arrivals } = picture;
  const items = picture.items.filter(({ id }) => !picture.dimmed.includes(id));
  const first = [...title, ...(main ? [main] : [])];
  const added = [...first.filter((mention) => mention.isNew).map(({ item }) => item.label), ...arrivals.filter(({ isNew, children }) => isNew || children.length > 0).map(({ owner }) => owner)];
  const fresh = arrivals.filter(({ isNew }) => isNew).map(({ owner }) => owner);
  if (isTogether(picture) && fresh.length > 1) return `${fresh.slice(0, -1).join(', ')} and ${fresh.at(-1)}.`;
  return added.length > 1 ? undefined : (added[0] ?? [...first, ...items][0]?.item.label);
}
