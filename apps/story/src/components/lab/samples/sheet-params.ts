import { DEFAULT_FONT_ID, THEME_PRESET_IDS, isFontId, isThemePresetId, type FontId, type ThemePresetId } from '@visual-flow/story-core';
import { SAMPLE_GROUPS, type SampleGroup } from '@/lib/style-samples';

export const SHEET_SIZES = [640, 420, 180] as const;
export type SheetSize = (typeof SHEET_SIZES)[number];
const DEFAULT_SIZE: SheetSize = 420;

export type SheetSearchParams = Readonly<Record<string, string | string[] | undefined>>;

export interface SheetParams {
  groups: readonly SampleGroup[];
  themes: readonly ThemePresetId[];
  font: FontId;
  /** Width of a picture in CSS pixels. */
  size: SheetSize;
}

/** What `/lab/samples` shows: `?group=`, `?theme=`, `?font=` and `?size=`. An unknown value or a list counts as not given. */
export function parseSheetParams({ group, theme, font, size }: SheetSearchParams): SheetParams {
  const found = SAMPLE_GROUPS.filter(({ id }) => id === group);
  return {
    groups: found.length > 0 ? found : SAMPLE_GROUPS,
    themes: isThemePresetId(theme) ? [theme] : THEME_PRESET_IDS,
    font: isFontId(font) ? font : DEFAULT_FONT_ID,
    size: SHEET_SIZES.find((width) => String(width) === (Array.isArray(size) ? undefined : size)) ?? DEFAULT_SIZE,
  };
}
