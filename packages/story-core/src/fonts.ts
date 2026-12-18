/**
 * The catalogue of project fonts: pure data, no DOM. The font files are
 * `@fontsource-variable/*` packages shipped by `apps/story`; the player draws
 * a project in `fontOf(project.theme)`. Text-and-fonts doc: `story/text-and-fonts.md`.
 */
import type { Project, Theme } from './types';

export const FONT_IDS = ['inter', 'roboto', 'open-sans', 'source-sans-3', 'ibm-plex-sans', 'manrope', 'noto-sans', 'montserrat', 'nunito', 'source-serif-4', 'lora', 'jetbrains-mono'] as const;
export type FontId = (typeof FONT_IDS)[number];
export type FontCategory = 'sans' | 'display' | 'serif' | 'mono';
export type FontScript = 'latin' | 'latin-ext' | 'cyrillic' | 'cyrillic-ext' | 'greek' | 'greek-ext' | 'vietnamese' | 'devanagari' | 'hebrew';

export interface FontWeights {
  min: number;
  max: number;
}

export interface ProjectFont {
  id: FontId;
  /** Shown to people: "Source Sans 3". */
  label: string;
  /** The `font-family` the package's `@font-face` rules declare: "Source Sans 3 Variable". */
  family: string;
  /** "@fontsource-variable/source-sans-3". */
  package: string;
  category: FontCategory;
  /** Range of the variable `wght` axis in the package's files. */
  weights: FontWeights;
  scripts: readonly FontScript[];
  /** CSS fallback stack after `family`, by category. */
  fallback: string;
}

export const DEFAULT_FONT_ID: FontId = 'inter';

/** The weights the player's stage draws text in; sorted. */
export const STAGE_FONT_WEIGHTS: readonly number[] = [400, 450, 500, 600, 650, 700, 750];

const SANS_FALLBACK = "ui-sans-serif, system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const SERIF_FALLBACK = "ui-serif, Georgia, 'Times New Roman', serif";
const MONO_FALLBACK = "ui-monospace, 'Cascadia Mono', Menlo, Consolas, monospace";
const FALLBACKS: Record<FontCategory, string> = { sans: SANS_FALLBACK, display: SANS_FALLBACK, serif: SERIF_FALLBACK, mono: MONO_FALLBACK };

const WIDE: readonly FontScript[] = ['latin', 'latin-ext', 'cyrillic', 'cyrillic-ext', 'greek', 'greek-ext', 'vietnamese'];
const NO_GREEK_EXT: readonly FontScript[] = ['latin', 'latin-ext', 'cyrillic', 'cyrillic-ext', 'greek', 'vietnamese'];
const NO_GREEK: readonly FontScript[] = ['latin', 'latin-ext', 'cyrillic', 'cyrillic-ext', 'vietnamese'];

function font(id: FontId, label: string, category: FontCategory, min: number, max: number, scripts: readonly FontScript[]): ProjectFont {
  return { id, label, family: `${label} Variable`, package: `@fontsource-variable/${id}`, category, weights: { min, max }, scripts, fallback: FALLBACKS[category] };
}

export const FONT_CATALOGUE: Readonly<Record<FontId, ProjectFont>> = {
  inter: font('inter', 'Inter', 'sans', 100, 900, WIDE),
  roboto: font('roboto', 'Roboto', 'sans', 100, 900, WIDE),
  'open-sans': font('open-sans', 'Open Sans', 'sans', 300, 800, [...WIDE.slice(0, 6), 'hebrew', 'vietnamese']),
  'source-sans-3': font('source-sans-3', 'Source Sans 3', 'sans', 200, 900, WIDE),
  'ibm-plex-sans': font('ibm-plex-sans', 'IBM Plex Sans', 'sans', 100, 700, NO_GREEK_EXT),
  manrope: font('manrope', 'Manrope', 'sans', 200, 800, NO_GREEK_EXT),
  'noto-sans': font('noto-sans', 'Noto Sans', 'sans', 100, 900, [...WIDE.slice(0, 6), 'devanagari', 'vietnamese']),
  montserrat: font('montserrat', 'Montserrat', 'display', 100, 900, NO_GREEK),
  nunito: font('nunito', 'Nunito', 'display', 200, 1000, NO_GREEK),
  'source-serif-4': font('source-serif-4', 'Source Serif 4', 'serif', 200, 900, NO_GREEK_EXT),
  lora: font('lora', 'Lora', 'serif', 400, 700, NO_GREEK),
  'jetbrains-mono': font('jetbrains-mono', 'JetBrains Mono', 'mono', 100, 800, NO_GREEK_EXT),
};

export function isFontId(value: unknown): value is FontId {
  return typeof value === 'string' && (FONT_IDS as readonly string[]).includes(value);
}

/** The font of a theme: its `font` when that is a catalogue id (exact, lower-case match), else Inter. */
export function fontOf(theme: Theme | undefined): ProjectFont {
  const id = theme?.font;
  return FONT_CATALOGUE[isFontId(id) ? id : DEFAULT_FONT_ID];
}

/** CSS `font-family` value: `'<family>', <fallback>`. */
export function fontStack(font: ProjectFont): string {
  return `'${font.family}', ${font.fallback}`;
}

/** The weight the browser draws for an asked weight: clamped to the font's axis (Lora draws 750 as 700). */
export function drawnWeight(font: ProjectFont, weight: number): number {
  return Math.min(font.weights.max, Math.max(font.weights.min, weight));
}

/** Advice, never a validation error: one message when `theme.font` is set and is not a catalogue id. */
export function fontIssues(project: Pick<Project, 'theme'>): string[] {
  const value = project.theme?.font;
  if (value === undefined || isFontId(value)) return [];
  return [`theme.font: unknown font "${value}"; the story is drawn in ${FONT_CATALOGUE[DEFAULT_FONT_ID].label}. Known fonts: ${FONT_IDS.join(', ')}`];
}

/** The project drawn in another catalogue font; `null` gives the project back unchanged (same object). Never mutates. */
export function withFont(project: Project, id: FontId | null): Project {
  if (id === null) return project;
  return { ...project, theme: { ...(project.theme ?? { palette: {} }), font: id } };
}
