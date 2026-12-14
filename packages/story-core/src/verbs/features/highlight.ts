import { layoutEntry, type SpecLayoutEntry } from '../../layouts/catalogue';
import { joinLines } from '../../speech';
import { everyItem, layoutOf, type SpecKeySnapshot, type StoryboardSpec } from '../../storyboard-spec';
import { castSpec, type CastPicture } from '../spec-cast';
import type { SpecFeature } from './types';

/** Fields that place or draw elements. A spotlight leaves every element where it is and as it is. */
const IDLE_FIELDS = ['layout', 'titleLayout', 'mainLook', 'gridColumns', 'widths', 'heights', 'at', 'look', 'size', 'lines', 'direction', 'numbers'] as const;
type IdleField = (typeof IDLE_FIELDS)[number];

const PLAIN_VALUES: Partial<SpecKeySnapshot> = { titleLayout: 'row', lines: false, direction: 'across', numbers: false };

const sameLabel = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The layout a draft has to name when the key snapshot names none (`toDraft`), so it asks for nothing. */
function plainLayout({ layout: _layout, ...written }: SpecKeySnapshot): string {
  return layoutOf(written) ?? (written.main ? 'ring' : 'center');
}

/** The fields of a spotlight that ask for another picture than the one it repeats. One that says what is there already does no harm. */
function idleFields(written: SpecKeySnapshot, shown: SpecKeySnapshot): IdleField[] {
  const defaults: Partial<SpecLayoutEntry['defaults']> & Partial<SpecKeySnapshot> = layoutEntry(shown)?.defaults ?? {};
  return IDLE_FIELDS.filter((key) => {
    const value = written[key];
    if (value === undefined) return false;
    if (key === 'layout') return value !== layoutOf(shown) && value !== plainLayout(written);
    return JSON.stringify(value) !== JSON.stringify(shown[key] ?? defaults[key] ?? PLAIN_VALUES[key]);
  });
}

/** What is listed, but stays only from a picture before the one that shows again: it would go dim with the rest. */
function staleIssues({ rest }: CastPicture, written: SpecKeySnapshot, before: CastPicture | undefined): string[] {
  const stale = rest.filter(({ label, isPinned }) => !isPinned && everyItem(written).some((item) => sameLabel(item.label, label)));
  return stale.map(({ label }) => `"${label}" only stays on screen in ${before?.label ?? 'the picture before'}, so others: dim can't keep it bright; list it in ${before?.label ?? 'that picture'} too, or highlight an element listed there`);
}

function highlightIssues(picture: CastPicture, before: CastPicture | undefined): string[] {
  const { snapshot, written, main, items, dimmed } = picture;
  if (!written) return snapshot.others === 'dim' && everyItem(snapshot).length === 0 ? ['others: dim needs something that stays bright; list it in items'] : [];
  const { bigger } = written;
  const dimLead = [...(main ? [main] : []), ...items].find(({ id, item }) => bigger !== undefined && dimmed.includes(id) && sameLabel(item.label, bigger));
  return [
    ...idleFields(written, snapshot).map((key) => `others: dim keeps every element in its place, so "${key}" does nothing; leave it out`),
    ...(dimLead ? [`bigger: "${dimLead.item.label}" is dim here; list it in items too, or leave "bigger" out`] : []),
    ...staleIssues(picture, written, before),
  ];
}

/** A drafted spotlight without the fields that do nothing in it, with one line: what it says, or the label of what it is about. */
function tidyHighlight(snapshot: SpecKeySnapshot, { written, camera }: CastPicture): SpecKeySnapshot {
  const [first] = everyItem(snapshot);
  // `bigger` alone says what the picture is about.
  if (!first) return snapshot.bigger !== undefined && snapshot.via === undefined ? { ...snapshot, items: [{ label: snapshot.bigger }] } : snapshot;
  if (!written) return snapshot;
  const kept = Object.fromEntries(Object.entries(snapshot).filter(([key]) => key !== 'reveal' && !IDLE_FIELDS.some((idle) => idle === key))) as unknown as SpecKeySnapshot;
  if (camera) return kept;
  return { ...kept, say: [kept.say.length > 0 ? joinLines(kept.say) : first.label] };
}

/** What is listed stands out, the rest goes dim. */
export const HIGHLIGHT: SpecFeature = {
  name: 'others: dim',
  isUsed: (snapshot) => snapshot.others === 'dim',
  issues: highlightIssues,
  tidy: tidyHighlight,
};

/** The spec without the layouts that do nothing in a spotlight. */
export function withoutSpotlightLayouts(spec: StoryboardSpec): StoryboardSpec {
  if (!spec.scenes.some(({ snapshots }) => snapshots.some(({ others }) => others === 'dim'))) return spec;
  const { pictures } = castSpec(spec);
  return {
    ...spec,
    scenes: spec.scenes.map((scene, sceneIndex) => ({
      ...scene,
      snapshots: scene.snapshots.map((snapshot, index) => {
        const picture = pictures[sceneIndex]?.[index];
        if (!picture?.written || !idleFields(picture.written, picture.snapshot).includes('layout')) return snapshot;
        const { layout: _layout, ...rest } = snapshot;
        return rest;
      }),
    })),
  };
}

/**
 * `bigger` again where `tidied` lost it as the name of the only listed element: in a
 * spotlight the dim ones are there too, so it does something.
 */
export function withSpotlightLeads(tidied: StoryboardSpec, before: StoryboardSpec): StoryboardSpec {
  const leadOf = (scene: number, index: number): string | undefined => {
    const snapshot = before.scenes[scene]?.snapshots[index];
    return snapshot?.others === 'dim' && tidied.scenes[scene]?.snapshots[index]?.bigger === undefined ? snapshot.bigger : undefined;
  };
  if (!before.scenes.some(({ snapshots }, scene) => snapshots.some((_, index) => leadOf(scene, index) !== undefined))) return tidied;
  const { pictures } = castSpec(before);
  return {
    ...tidied,
    scenes: tidied.scenes.map((scene, sceneIndex) => ({
      ...scene,
      snapshots: scene.snapshots.map((snapshot, index) => {
        const bigger = pictures[sceneIndex]?.[index]?.written ? leadOf(sceneIndex, index) : undefined;
        return bigger === undefined ? snapshot : { ...snapshot, bigger };
      }),
    })),
  };
}
