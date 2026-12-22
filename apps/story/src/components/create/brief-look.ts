import { DEFAULT_STORYBOARD_SETTINGS, type StoryboardSettings } from '@/lib/storyboard-doc';

/** The look of a storyboard (style, pace, colours, font) against the look of a new one. Goal and model are not part of the look. No React. */

/** Style, pace, colours and font as in a new storyboard, with no own instructions. */
export function isDefaultLook(settings: StoryboardSettings): boolean {
  const { style, pace, themeId, font } = DEFAULT_STORYBOARD_SETTINGS;
  return (
    settings.style.presetId === style.presetId &&
    settings.style.text === undefined &&
    settings.pace.presetId === pace.presetId &&
    settings.pace.text === undefined &&
    settings.themeId === themeId &&
    settings.font === font
  );
}

/** The default look; goal and model kept. */
export function withDefaultLook(settings: StoryboardSettings): StoryboardSettings {
  const { style, pace, themeId, font } = DEFAULT_STORYBOARD_SETTINGS;
  return { ...settings, style: { ...style }, pace: { ...pace }, themeId, font };
}

/** The question before own instructions are dropped; null when there are none. */
export function dropQuestion(settings: StoryboardSettings): string | null {
  const own = [...(settings.style.text === undefined ? [] : ['style']), ...(settings.pace.text === undefined ? [] : ['pace'])];
  return own.length === 0 ? null : `Your own ${own.join(' and ')} instructions will be dropped. Go back to the default look?`;
}
