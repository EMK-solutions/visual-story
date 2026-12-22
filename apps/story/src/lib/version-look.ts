import { fontOf, isThemePresetId, parseAnswer, type FontId, type Project, type ThemePresetId } from '@visual-flow/story-core';
import { THEME_CHOICE_MODEL, type StoryboardSettings, type StoryboardVersion } from '@/lib/storyboard-doc';

/** The colours and the font a stored storyboard is drawn in, and the theme for a run that keeps some of it (SS P5, ADR-014). Pure and client-safe. */

export interface VersionLook {
  /** Null: the model chose the colours. */
  theme: ThemePresetId | null;
  font: FontId;
}

/** `theme`: the preset in the guide's parameters, null when the model chose; `font`: that of the project, else Inter. */
export function lookOfVersion({ input }: StoryboardVersion, project: Project): VersionLook {
  const theme = input.guide?.params.find(({ name }) => name === 'theme')?.preset;
  return { theme: isThemePresetId(theme) ? theme : null, font: fontOf(project.theme).id };
}

/** Whether the answer has a palette of its own. */
export function hasOwnPalette(answer: string | null): boolean {
  const parsed: unknown = answer === null ? null : parseAnswer(answer);
  if (typeof parsed !== 'object' || parsed === null || !('palette' in parsed)) return false;
  const { palette } = parsed;
  return typeof palette === 'object' && palette !== null && !Array.isArray(palette) && Object.keys(palette).length > 0;
}

/**
 * The theme for a storyboard that exists: the preset; for the model's choice the palette it has (null), or without one
 * the theme it was drawn in, as a new palette would colour the kept key frames anew.
 */
export function themeFor({ themeId }: Pick<StoryboardSettings, 'themeId'>, current: VersionLook, hasPalette: boolean): ThemePresetId | null {
  if (themeId !== THEME_CHOICE_MODEL) return themeId;
  return hasPalette ? null : current.theme;
}

/** The look *Apply new look* gives; null when the storyboard has it already. */
export function newLookOf(settings: StoryboardSettings, current: VersionLook, hasPalette: boolean): VersionLook | null {
  const look: VersionLook = { theme: themeFor(settings, current, hasPalette), font: settings.font };
  return look.theme === current.theme && look.font === current.font ? null : look;
}
