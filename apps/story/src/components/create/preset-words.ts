import type { GuidePreset } from '@/lib/guide-presets';
import type { PresetChoice } from '@/lib/storyboard-doc';

/** How the Brief names a style or pace preset, with and without the author's own instructions. No React. */

export const titleOfPreset = <Id extends string>(presets: readonly GuidePreset<Id>[], id: Id): string => presets.find((preset) => preset.id === id)?.title ?? id;

/** 'Editorial', or 'Editorial (custom)' with own instructions. */
export const presetHeading = (title: string, ownText: string | undefined): string => (ownText === undefined ? title : `${title} (custom)`);

/** What the chosen preset means. Own instructions may mean something else: then only where they come from. */
export function presetMeaning<Id extends string>(presets: readonly GuidePreset<Id>[], { presetId, text }: PresetChoice<Id>): string {
  if (text !== undefined) return `Your own instructions, based on ${titleOfPreset(presets, presetId)}.`;
  return presets.find((preset) => preset.id === presetId)?.description ?? '';
}
