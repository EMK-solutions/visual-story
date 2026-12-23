import { relativeLuminance } from './maps/colors';
import { DEFAULT_BACKGROUND, DEFAULT_PALETTE } from './theme';
import { TONE_ROLES, type Project, type Theme, type ToneRole } from './types';

export const THEME_PRESET_IDS = ['midnight', 'daylight', 'slate', 'ocean', 'forest', 'sunset'] as const;
export type ThemePresetId = (typeof THEME_PRESET_IDS)[number];

/** The tones that carry a colour of their own; `surface` (paper) and `ink` (words on paper) are the other two roles. */
export type ColourTone = Exclude<ToneRole, 'surface' | 'ink'>;
export const COLOUR_TONES: readonly ColourTone[] = ['primary', 'accent', 'neutral', 'positive', 'warning', 'negative'];

export interface ThemePreset {
  id: ThemePresetId;
  title: string;
  /** One line, for screen readers: the studio shows a picture in the theme. */
  description: string;
  /** `#rrggbb`, lower case. */
  background: string;
  /** All eight roles, `#rrggbb` lower case. */
  palette: Readonly<Record<ToneRole, string>>;
  /** Plain colour words of the tones, for the guide: primary 'blue'. */
  colourWords: Readonly<Record<ColourTone, string>>;
  /** The stage in words, for the guide: 'dark navy'. */
  stageWords: string;
}

type Words = readonly [string, string, string, string, string, string];

function preset(
  id: ThemePresetId,
  title: string,
  description: string,
  stageWords: string,
  background: string,
  palette: Record<ToneRole, string>,
  words: Words,
): ThemePreset {
  const [primary, accent, neutral, positive, warning, negative] = words;
  return { id, title, description, background, palette, stageWords, colourWords: { primary, accent, neutral, positive, warning, negative } };
}

export const THEME_PRESETS: Readonly<Record<ThemePresetId, ThemePreset>> = {
  midnight: preset(
    'midnight',
    'Midnight',
    'The dark navy stage of every story so far, with blue and amber.',
    'dark navy',
    DEFAULT_BACKGROUND,
    { ...DEFAULT_PALETTE },
    ['blue', 'amber', 'slate grey', 'green', 'orange', 'red'],
  ),
  daylight: preset(
    'daylight',
    'Daylight',
    'A light stage with crisp blue and violet, for bright rooms and print.',
    'near white',
    '#f8fafc',
    { primary: '#2563eb', accent: '#7c3aed', neutral: '#64748b', surface: '#ffffff', ink: '#0f172a', positive: '#059669', warning: '#d97706', negative: '#dc2626' },
    ['blue', 'violet', 'grey', 'green', 'orange', 'red'],
  ),
  slate: preset(
    'slate',
    'Slate',
    'A sober dark grey stage with blue and teal.',
    'dark grey',
    '#1f2937',
    { primary: '#3b82f6', accent: '#14b8a6', neutral: '#6b7280', surface: '#f9fafb', ink: '#111827', positive: '#10b981', warning: '#f59e0b', negative: '#ef4444' },
    ['blue', 'teal', 'grey', 'green', 'amber', 'red'],
  ),
  ocean: preset(
    'ocean',
    'Ocean',
    'A deep sea-blue stage with sky blue and aqua.',
    'deep sea blue',
    '#082f49',
    { primary: '#0284c7', accent: '#2dd4bf', neutral: '#64748b', surface: '#f0f9ff', ink: '#0c4a6e', positive: '#10b981', warning: '#fbbf24', negative: '#f43f5e' },
    ['sky blue', 'aqua', 'grey', 'green', 'yellow', 'rose'],
  ),
  forest: preset(
    'forest',
    'Forest',
    'A deep green stage with teal and yellow.',
    'deep green',
    '#0c1f17',
    { primary: '#0d9488', accent: '#facc15', neutral: '#78716c', surface: '#f7fee7', ink: '#1a2e05', positive: '#22c55e', warning: '#f97316', negative: '#ef4444' },
    ['teal', 'yellow', 'warm grey', 'green', 'orange', 'red'],
  ),
  sunset: preset(
    'sunset',
    'Sunset',
    'A warm cream stage with orange and magenta.',
    'warm cream',
    '#fff7ed',
    { primary: '#ea580c', accent: '#be185d', neutral: '#78716c', surface: '#ffffff', ink: '#1c1917', positive: '#15803d', warning: '#ca8a04', negative: '#b91c1c' },
    ['orange', 'magenta', 'warm grey', 'green', 'ochre', 'red'],
  ),
};

export const DEFAULT_THEME_PRESET: ThemePresetId = 'midnight';

export const isThemePresetId = (value: unknown): value is ThemePresetId => typeof value === 'string' && (THEME_PRESET_IDS as readonly string[]).includes(value);

/** The preset as a project theme: all eight roles and the background (a new object each call; no font). */
export function themeOfPreset(id: ThemePresetId): Theme {
  const found = THEME_PRESETS[id];
  return { palette: { ...found.palette }, background: found.background };
}

/** The project drawn in the preset: palette (all eight roles, the old palette replaced) and background set, font kept. `null`: the project as it is (the model's palette). Never mutates. */
export function withThemePreset(project: Project, id: ThemePresetId | null): Project {
  if (id === null) return project;
  const found = THEME_PRESETS[id];
  return { ...project, theme: { ...(project.theme ?? { palette: {} }), palette: { ...found.palette }, background: found.background } };
}

/** The preset a theme was set to: the one with its background and every colour of its palette. `null`: none, as for a palette of the model's own. The font does not count. */
export function themePresetOf(theme: Theme | undefined): ThemePresetId | null {
  if (!theme) return null;
  const isOf = ({ background, palette }: ThemePreset): boolean => theme.background === background && TONE_ROLES.every((role) => theme.palette[role] === palette[role]);
  return THEME_PRESET_IDS.find((id) => isOf(THEME_PRESETS[id])) ?? null;
}

/** WCAG contrast ratio of two `#rrggbb` colours, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const first = relativeLuminance(a);
  const second = relativeLuminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}
