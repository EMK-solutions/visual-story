import { STYLE_PRESETS } from '@/lib/guide-presets';
import { editionFacts, type EditionSummary, type NewEdition } from '@/lib/story-editions';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import type { StoryShape } from '@/lib/story-format';
import { titleOfPreset } from './preset-words';

/** The variants of a story in words, for the menu that switches between them. Pure. */

/** `9:16 · Editorial`. */
export const editionLook = ({ shape, style }: Pick<EditionSummary, 'shape' | 'style'>): string => `${shape} · ${titleOfPreset(STYLE_PRESETS, style)}`;

/** `up to date`, `2 scenes out of date`, `no key frames yet`; null while it is not known. */
export function editionStanding({ keyFramesId }: Pick<EditionSummary, 'keyFramesId'>, outdated: number | null | undefined): string | null {
  if (keyFramesId === null) return 'no key frames yet';
  if (outdated === undefined || outdated === null) return null;
  return outdated === 0 ? 'up to date' : `${outdated} ${outdated === 1 ? 'scene' : 'scenes'} out of date`;
}

export const activeEditions = (editions: readonly EditionSummary[]): EditionSummary[] => editions.filter(({ isArchived }) => !isArchived);

/** The variants with the open one as it is on the page: a run or a change of the format counts at once. */
export const withOpenEdition = (editions: readonly EditionSummary[], editionId: string, { settings, versions, currentVersionId }: Pick<StoryboardDoc, 'settings' | 'versions' | 'currentVersionId'>): EditionSummary[] =>
  editions.map((edition) => (edition.id === editionId ? { ...edition, ...editionFacts(settings, versions, currentVersionId) } : edition));

export const hasSeveral = (editions: readonly EditionSummary[]): boolean => activeEditions(editions).length > 1;

const SHAPE_NAMES: Readonly<Record<StoryShape, string>> = { '16:9': 'Wide', '9:16': 'Tall' };

/** A name nobody has yet: by the shape when it is a new one, else "New look"; with a number when it is taken. */
export function suggestedName(editions: readonly EditionSummary[], from: EditionSummary, shape: StoryShape): string {
  const name = shape === from.shape ? 'New look' : SHAPE_NAMES[shape];
  const taken = new Set(editions.map((edition) => edition.name));
  if (!taken.has(name)) return name;
  let number = 2;
  while (taken.has(`${name} ${number}`)) number += 1;
  return `${name} ${number}`;
}

/** Why the key frames of `from` cannot come along; null: they can. */
export function copyProblem(from: EditionSummary, shape: NewEdition['shape']): string | null {
  if (from.keyFramesId === null) return `"${from.name}" has no key frames yet.`;
  return shape === from.keyFramesShape ? null : 'Pictures are made for one shape, so another shape starts without them.';
}
