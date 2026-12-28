import { FONT_CATALOGUE, THEME_PRESETS } from '@visual-flow/story-core';
import { PACE_PRESETS, STYLE_PRESETS } from '@/lib/guide-presets';
import { editionFacts, type EditionState, type EditionSummary } from '@/lib/story-editions';
import { THEME_CHOICE_MODEL, type StoryboardDoc } from '@/lib/storyboard-doc';
import type { StoryShape } from '@/lib/story-format';
import { lookDifferences, lookOf, type StoryLook } from '@/lib/story-look';
import { presetHeading, titleOfPreset } from './preset-words';

/** The variants of a story in words, for the menu and the cards that switch between them. Pure. */

/** How a variant stands against the script and the look of now; null, each: not known. */
export type EditionStanding = Pick<EditionState, 'outdated' | 'isLookNew'>;

const themeWords = (themeId: StoryLook['themeId']): string => (themeId === THEME_CHOICE_MODEL ? 'colours chosen by the model' : THEME_PRESETS[themeId].title);

const PART_WORDS: Readonly<Record<keyof StoryLook, (look: StoryLook) => string>> = {
  style: ({ style }) => presetHeading(titleOfPreset(STYLE_PRESETS, style.presetId), style.text),
  pace: ({ pace }) => `${presetHeading(titleOfPreset(PACE_PRESETS, pace.presetId), pace.text)} pace`,
  themeId: ({ themeId }) => themeWords(themeId),
  font: ({ font }) => FONT_CATALOGUE[font].label,
};

/** The look the variants share, as one of them has it; null: none uses it. */
export const sharedLook = (editions: readonly EditionSummary[]): StoryLook | null => (editions.find(({ hasOwnLook, isArchived }) => !hasOwnLook && !isArchived) ?? editions.find(({ hasOwnLook }) => !hasOwnLook))?.look ?? null;

/** `Own look: Midnight · Lora`: only what differs from the shared look; null for a variant that uses the shared one. */
export function ownLookWords({ hasOwnLook, look }: Pick<EditionSummary, 'hasOwnLook' | 'look'>, editions: readonly EditionSummary[]): string | null {
  if (!hasOwnLook) return null;
  const shared = sharedLook(editions);
  const parts: readonly (keyof StoryLook)[] = shared === null ? ['style', 'themeId'] : lookDifferences(look, shared);
  return parts.length === 0 ? 'Own look, still the same' : `Own look: ${parts.map((part) => PART_WORDS[part](look)).join(' · ')}`;
}

/** `9:16`, or `9:16 · Own look: Midnight`. */
export const editionLook = (edition: EditionSummary, editions: readonly EditionSummary[]): string => [edition.shape, ownLookWords(edition, editions)].filter(Boolean).join(' · ');

/** `up to date`, `2 scenes out of date, new look not applied`, `no key frames yet`; null while it is not known. */
export function editionStanding({ keyFramesId }: Pick<EditionSummary, 'keyFramesId'>, standing: EditionStanding | undefined): string | null {
  if (keyFramesId === null) return 'no key frames yet';
  if (standing === undefined) return null;
  const { outdated, isLookNew } = standing;
  const open = [...(outdated === null || outdated === 0 ? [] : [`${outdated} ${outdated === 1 ? 'scene' : 'scenes'} out of date`]), ...(isLookNew === true ? ['new look not applied'] : [])];
  if (open.length > 0) return open.join(', ');
  return outdated === null ? null : 'up to date';
}

export const activeEditions = (editions: readonly EditionSummary[]): EditionSummary[] => editions.filter(({ isArchived }) => !isArchived);

/** The variants with the open one as it is on the page: a run or a change of the format counts at once, and a change of the shared look in all that use it. */
export function withOpenEdition(editions: readonly EditionSummary[], editionId: string, { settings, versions, currentVersionId }: Pick<StoryboardDoc, 'settings' | 'versions' | 'currentVersionId'>): EditionSummary[] {
  const isShared = editions.find(({ id }) => id === editionId)?.hasOwnLook === false;
  const look = lookOf(settings);
  return editions.map((edition) => {
    if (edition.id === editionId) return { ...edition, look, ...editionFacts(settings, versions, currentVersionId) };
    return isShared && !edition.hasOwnLook ? { ...edition, look } : edition;
  });
}

/** How the look of the open variant is shared, among the active ones. */
export interface LookSharing {
  hasOwnLook: boolean;
  /** Active variants that use the shared look. */
  sharing: number;
  active: number;
  /** The shared look; null: no variant uses it. */
  shared: StoryLook | null;
}

export function lookSharing(editions: readonly EditionSummary[], editionId: string): LookSharing {
  const active = activeEditions(editions);
  return {
    hasOwnLook: editions.find(({ id }) => id === editionId)?.hasOwnLook ?? false,
    sharing: active.filter(({ hasOwnLook }) => !hasOwnLook).length,
    active: active.length,
    shared: sharedLook(active),
  };
}

/** `Same in all variants`, `Used by 2 of 3 variants`, `Only this variant`. */
export function sharingWords({ hasOwnLook, sharing, active }: LookSharing): string {
  if (hasOwnLook || sharing <= 1) return 'Only this variant';
  return sharing === active ? 'Same in all variants' : `Used by ${sharing} of ${active} variants`;
}

export const hasSeveral = (editions: readonly EditionSummary[]): boolean => activeEditions(editions).length > 1;

const SHAPE_NAMES: Readonly<Record<StoryShape, string>> = { '16:9': 'Wide', '9:16': 'Tall' };

/** What a new variant is for (ADR-025): the same content on another screen, or other pictures for the same script. */
export type EditionKind = 'same-content' | 'new-visuals';

export const otherShape = (shape: StoryShape): StoryShape => (shape === '16:9' ? '9:16' : '16:9');

/** A name nobody has yet: by the shape for the same content, else "New visuals"; with a number when it is taken. */
export function suggestedName(editions: readonly EditionSummary[], kind: EditionKind, shape: StoryShape): string {
  const name = kind === 'new-visuals' ? 'New visuals' : SHAPE_NAMES[shape];
  const taken = new Set(editions.map((edition) => edition.name));
  if (!taken.has(name)) return name;
  let number = 2;
  while (taken.has(`${name} ${number}`)) number += 1;
  return `${name} ${number}`;
}

/** Why the content of `from` cannot be adapted; null: it can. */
export const adaptProblem = (from: EditionSummary): string | null => (from.keyFramesId === null ? `"${from.name}" has no key frames yet, so there is nothing to lay out again.` : null);

/** What the pictures of a variant are made from, when it adapts another one: `Key frames of "Original" (v2), laid out for 9:16`; null: from the script alone. */
export function adaptedWords(editions: readonly EditionSummary[], editionId: string): string | null {
  const edition = editions.find(({ id }) => id === editionId);
  const source = editions.find(({ id }) => id === edition?.adaptedFrom);
  if (edition === undefined || source === undefined) return null;
  if (source.keyFramesId === null) return `"${source.name}" has no key frames now, so new ones are made from the script alone.`;
  return `Key frames of "${source.name}" (${source.keyFramesName ?? source.keyFramesId}), laid out for ${edition.shape}`;
}
