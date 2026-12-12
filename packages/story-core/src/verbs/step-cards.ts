import { layoutEntry } from '../layouts/catalogue';
import { bodyLists, layoutOf, type StoryboardSpec } from '../storyboard-spec';
import { placesOf } from './features/box-source';
import { castSpec, type CastPicture } from './spec-cast';

/**
 * Steps across, a row of four or more and a tree of five or more have the icon on top
 * when no look is written, and keep it in a later list, where such tall elements take
 * more room than cards. As cards from the start they may fit there, and are larger.
 */

const NO_FIT = /^(\d+\.\d+)\b[^:]*: \d+ items do not fit in /;

export interface StepCards {
  /** The issue that is gone with it. */
  issue: string;
  /** The key snapshots that get `look: icon-label`, as in `1.1 and 1.3`. */
  places: string;
  spec: StoryboardSpec;
}

/** The pictures that gave the items of this one the icon on top, with no look written. */
function sourcesOf(picture: CastPicture, all: readonly CastPicture[]): CastPicture[] {
  const ids = new Set(picture.items.map(({ id }) => id));
  return all.slice(0, all.indexOf(picture)).filter(({ snapshot, written, items }) => {
    const isDefault = !written && snapshot.look === undefined && layoutEntry(snapshot)?.itemLook?.(snapshot) === 'icon-top';
    return isDefault && items.some(({ id, isNew, look }) => isNew && look === 'icon-top' && ids.has(id));
  });
}

/** The spec with `look: icon-label` in the key snapshots of `sources`. */
function asCards(spec: StoryboardSpec, pictures: ReadonlyArray<readonly CastPicture[]>, sources: readonly CastPicture[]): StoryboardSpec {
  return {
    ...spec,
    scenes: spec.scenes.map((scene, sceneIndex) => ({
      ...scene,
      snapshots: scene.snapshots.map((snapshot, index) => (sources.some((source) => source === pictures[sceneIndex]?.[index]) ? { ...snapshot, look: 'icon-label' as const } : snapshot)),
    })),
  };
}

/** In one list of this many, elements with the icon on top are small. */
const LONG_LIST = 4;

const isLongList = ({ snapshot, items }: CastPicture): boolean =>
  snapshot.look === undefined && items.length >= LONG_LIST && bodyLists(snapshot).length === 1 && (layoutEntry(snapshot)?.isList === true || snapshot.direction === 'down');

/** The spec with cards from the start where the elements of a row would be small icons over tiny labels in a later list. Steps and a tree keep their icons on top as long as the list has room. Unchanged when it does not compile with cards. */
export function withListCards(spec: StoryboardSpec, compiles: (spec: StoryboardSpec) => boolean): StoryboardSpec {
  const { pictures } = castSpec(spec);
  const all = pictures.flat();
  const sources = all.filter(isLongList).flatMap((picture) => sourcesOf(picture, all)).filter(({ snapshot }) => layoutOf(snapshot) === 'row');
  if (sources.length === 0) return spec;
  const changed = asCards(spec, pictures, sources);
  return compiles(changed) ? changed : spec;
}

/** What to change for each list that has no room for its items. Only what was tried: `issuesOf` the changed spec are fewer, and none is new. */
export function stepCards(spec: StoryboardSpec, issues: readonly string[], issuesOf: (spec: StoryboardSpec) => readonly string[]): StepCards[] {
  const broken = issues.filter((issue) => NO_FIT.test(issue));
  if (broken.length === 0) return [];
  const { pictures } = castSpec(spec);
  const all = pictures.flat();
  return broken.flatMap((issue) => {
    const picture = all.find(({ label }) => label === NO_FIT.exec(issue)?.[1]);
    const sources = picture ? sourcesOf(picture, all) : [];
    if (sources.length === 0) return [];
    const changed = asCards(spec, pictures, sources);
    const left = issuesOf(changed);
    return !left.includes(issue) && left.every((each) => issues.includes(each)) ? [{ issue, places: placesOf(sources), spec: changed }] : [];
  });
}
