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
 * The theme for a run that keeps key frames: the preset; for the model's choice the one they were drawn in (null: the
 * model's colours), so they are never coloured anew. Also when the answer has a palette: a new look may have replaced
 * it. The answer keeps it (`checkScenesAnswer`), and *Apply new look* with the model's choice goes back to it.
 */
export function themeFor({ themeId }: Pick<StoryboardSettings, 'themeId'>, current: VersionLook): ThemePresetId | null {
  return themeId === THEME_CHOICE_MODEL ? current.theme : themeId;
}

/** The look *Apply new look* gives; null when the storyboard has it already. The model's choice is the palette of the answer, where it has one. */
export function newLookOf(settings: StoryboardSettings, current: VersionLook, hasPalette: boolean): VersionLook | null {
  const isOwn = settings.themeId === THEME_CHOICE_MODEL && hasPalette;
  const look: VersionLook = { theme: isOwn ? null : themeFor(settings, current), font: settings.font };
  return look.theme === current.theme && look.font === current.font ? null : look;
}

/** Whether a preset or its own text differs from what the version was made with; false without a guide record. */
function isPresetNew(name: 'style' | 'pace', { presetId, text }: { presetId: string; text?: string }, { input }: StoryboardVersion): boolean {
  const made = input.guide?.params.find((param) => param.name === name);
  return made !== undefined && (made.preset !== presetId || (made.text ?? '').trim() !== (text ?? '').trim());
}
export const isStyleNew = ({ style }: Pick<StoryboardSettings, 'style'>, version: StoryboardVersion): boolean => isPresetNew('style', style, version);
export const isPaceNew = ({ pace }: Pick<StoryboardSettings, 'pace'>, version: StoryboardVersion): boolean => isPresetNew('pace', pace, version);

/** Whether style or pace (preset or own text) differ from those the version was made with. */
export const isStyleOrPaceNew = (settings: Pick<StoryboardSettings, 'style' | 'pace'>, version: StoryboardVersion): boolean => isStyleNew(settings, version) || isPaceNew(settings, version);

/** Whether the look of now is not the one a storyboard was made or drawn in. Null when it cannot be told: without its answer. */
export function isLookNew(settings: StoryboardSettings, { version, project, answer }: { version: StoryboardVersion; project: Project; answer: string | null }): boolean | null {
  if (answer === null) return null;
  return newLookOf(settings, lookOfVersion(version, project), hasOwnPalette(answer)) !== null || isStyleOrPaceNew(settings, version);
}
