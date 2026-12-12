import { layoutEntry, type SpecFieldKey } from '../layouts/catalogue';
import { bodyLists, layoutOf, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import { castSpec, type CastPicture } from './spec-cast';

/**
 * Slips of a drafted spec that need no second try: a field that does nothing where
 * it stands, and a key snapshot without a say line that has one thing to say. A
 * field that carries content or asks for a place is not dropped: the model has to
 * hear that the layout cannot do it.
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
  const checks: Array<[SpecFieldKey, boolean]> = [
    ['gridColumns', (isUnread('gridColumns') && snapshot.gridColumns === columnsOf(snapshot)) || longest > (snapshot.gridColumns ?? Infinity)],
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

/** A key snapshot without a say line speaks the label of the one thing that is new in it, or of what it is about. */
export function withDefaultLines(spec: StoryboardSpec): StoryboardSpec {
  if (spec.scenes.every((scene) => scene.snapshots.every((snapshot) => snapshot.say.length > 0))) return spec;
  const { pictures } = castSpec(spec);
  return eachSnapshot(spec, (snapshot, scene, index) => {
    const line = snapshot.say.length === 0 ? defaultLine(pictures[scene]?.[index]) : undefined;
    return line ? { ...snapshot, say: [line] } : snapshot;
  });
}

function defaultLine(picture: CastPicture | undefined): string | undefined {
  if (!picture || picture.snapshot.pattern === 'rail-detail') return undefined;
  const { title, main, items, arrivals, snapshot } = picture;
  if (snapshot.pattern === 'zoom-into') return main?.item.label;
  const first = [...title, ...(main ? [main] : [])];
  const added = [...first.filter((mention) => mention.isNew).map(({ item }) => item.label), ...arrivals.filter(({ isNew, children }) => isNew || children.length > 0).map(({ owner }) => owner)];
  return added.length > 1 ? undefined : (added[0] ?? [...first, ...items][0]?.item.label);
}
