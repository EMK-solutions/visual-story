import { chaptersPreset } from './fixtures/chapters';
import { pointsPreset } from './fixtures/points';
import { fourCardsPreset } from './fixtures/four-cards';
import { gatherPreset, shrinkRailPreset, slideOnPreset } from './fixtures/travel';
import { twoScenePreset } from './fixtures/two-scenes';

/** Every motion recipe the preview can fill with slot content. */
export const STORY_PRESETS = [
  fourCardsPreset,
  slideOnPreset,
  shrinkRailPreset,
  chaptersPreset,
  pointsPreset,
  gatherPreset,
  twoScenePreset,
] as const;

export function presetById(id: string) {
  return STORY_PRESETS.find((preset) => preset.id === id);
}
