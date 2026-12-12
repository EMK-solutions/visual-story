import { layoutEntry, type SpecFieldKey } from '../layouts/catalogue';
import { bodyItems, bodyLists, layoutOf, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import { castSpec, type CastPicture } from './spec-cast';
import { isPlainReturn } from './spec-check';
import { isPinning, keepsPins } from './spec-views';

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

const eachSnapshot = (spec: StoryboardSpec, change: (snapshot: SpecKeySnapshot, scene: number, index: number) => SpecKeySnapshot): StoryboardSpec => ({
  ...spec,
  scenes: spec.scenes.map((scene, sceneIndex) => ({ ...scene, snapshots: scene.snapshots.map((snapshot, index) => change(snapshot, sceneIndex, index)) })),
});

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
    ['titleLayout', isUnread('titleLayout') || (snapshot.title?.length ?? 0) < 2],
  ];
  return checks.filter(([, isIdle]) => isIdle).map(([key]) => key);
}

/** The columns a layout other than a grid shows. */
function columnsOf(snapshot: SpecKeySnapshot): number {
  const layout = layoutOf(snapshot);
  return layout === 'row' ? snapshot.items.length : layout === 'columns' ? bodyLists(snapshot).length : 1;
}

/** A small element that stands in a corner. */
type Corner = NonNullable<SpecKeySnapshot['at']>[number];
const isAt = (corner: Corner, { label, cell }: Corner): boolean => label.toLowerCase() === corner.label.toLowerCase() && cell === corner.cell;

/** The spec where a small element in a corner that comes along on a camera move, and is listed there once more, just stays in its corner. */
export function withKeptCorners(spec: StoryboardSpec): StoryboardSpec {
  let corner: Corner | undefined;
  return eachSnapshot(spec, (snapshot) => {
    if (snapshot.via?.move === 'back') return snapshot;
    if (isPinning(snapshot)) {
      corner = snapshot.size === 'small' ? snapshot.at?.[0] : undefined;
      return snapshot;
    }
    const kept = corner;
    if (kept && snapshot.via && snapshot.others !== 'leave' && bodyItems(snapshot).length > 1 && snapshot.at?.length === 1 && snapshot.at.every((each) => isAt(kept, each))) return withoutCorner(snapshot, kept);
    if (kept && !keepsPins(snapshot, new Set([0]))) corner = undefined;
    return snapshot;
  });
}

/** The others of a grid, in a grid of their own. */
function withoutCorner(snapshot: SpecKeySnapshot, { label }: Corner): SpecKeySnapshot {
  const { at: _at, gridColumns: _columns, widths: _widths, heights: _heights, others: _others, ...rest } = snapshot;
  const isOther = (item: { label: string }): boolean => item.label.toLowerCase() !== label.toLowerCase();
  return { ...rest, items: snapshot.items.filter(isOther), ...(snapshot.rows ? { rows: snapshot.rows.map((row) => row.filter(isOther)).filter((row) => row.length > 0) } : {}) };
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
    return { ...snapshot, say: takesMoveLine ? [first, rest.join(' ')] : [snapshot.say.join(' ')] };
  });
}

const isTogether = ({ snapshot }: CastPicture): boolean => (snapshot.reveal ?? layoutEntry(snapshot)?.defaults.reveal) === 'together';
/** It has one thing to say: a single item in the center, or all at once. */
const isOneBeat = (picture: CastPicture): boolean => isTogether(picture) || (layoutOf(picture.snapshot) === 'center' && picture.units.length <= 1);

/** A key snapshot without a say line speaks the label of the one thing that is new in it, or of what it is about. With `together` it names all its new items. A `back` to the picture as it was stays silent. */
export function withDefaultLines(spec: StoryboardSpec): StoryboardSpec {
  if (spec.scenes.every((scene) => scene.snapshots.every((snapshot) => snapshot.say.length > 0))) return spec;
  const { pictures } = castSpec(spec);
  return eachSnapshot(spec, (snapshot, scene, index) => {
    const picture = pictures[scene]?.[index];
    const line = snapshot.say.length === 0 && picture && !isPlainReturn(picture, pictures.flat()) ? defaultLine(picture) : undefined;
    return line ? { ...snapshot, say: [line] } : snapshot;
  });
}

function defaultLine(picture: CastPicture): string | undefined {
  const { title, main, items, arrivals } = picture;
  const first = [...title, ...(main ? [main] : [])];
  const added = [...first.filter((mention) => mention.isNew).map(({ item }) => item.label), ...arrivals.filter(({ isNew, children }) => isNew || children.length > 0).map(({ owner }) => owner)];
  const fresh = arrivals.filter(({ isNew }) => isNew).map(({ owner }) => owner);
  if (isTogether(picture) && fresh.length > 1) return `${fresh.slice(0, -1).join(', ')} and ${fresh.at(-1)}.`;
  return added.length > 1 ? undefined : (added[0] ?? [...first, ...items][0]?.item.label);
}
