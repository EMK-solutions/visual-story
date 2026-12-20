import { relativeLuminance } from './maps/colors';
import type { Project, ToneRole } from './types';

/** Palette used when a project has no theme, or its theme leaves a role out. Tuned for the dark stage. */
export const DEFAULT_PALETTE: Record<ToneRole, string> = {
  primary: '#2563eb',
  accent: '#f59e0b',
  neutral: '#475569',
  surface: '#f8fafc',
  ink: '#0f172a',
  positive: '#059669',
  warning: '#d97706',
  negative: '#be123c',
};

/** The dark stage, for a project whose theme sets no background. The stylesheets of the players have the same value. */
export const DEFAULT_BACKGROUND = '#0b1220';

/** From this relative luminance on, dark words have more contrast on a background than light ones. */
const LIGHT_FROM = 0.18;

export const stageBackground = (project: Pick<Project, 'theme'>): string => project.theme?.background ?? DEFAULT_BACKGROUND;

/** Which of its two looks the stage has: dark words on a light background, or light words on a dark one. */
export const stageLook = (project: Pick<Project, 'theme'>): 'light' | 'dark' => (relativeLuminance(stageBackground(project)) >= LIGHT_FROM ? 'light' : 'dark');

/**
 * The tones a drawing may use: the eight roles, and besides them the theme's near-white (`light`), its near-black
 * (`dark`) and the colour of the stage (`stage`). They are the theme's own colours, so a drawing follows the theme.
 */
export type DrawingTone = ToneRole | 'light' | 'dark' | 'stage';

/**
 * The colour of a drawing's `tone:<name>`: a role of the palette (the default palette fills a role the theme leaves out),
 * `light` (the palette's `surface`, the near-white of paper), `dark` (its `ink`, the near-black of words on paper), or `stage` (the background).
 * Nothing is chosen for the drawing: `ink` stays the palette's ink, dark, and `surface` its paper.
 */
export function drawingToneColour(tone: DrawingTone, palette: Partial<Record<ToneRole, string>> | undefined, stage: string): string {
  if (tone === 'stage') return stage;
  const role: ToneRole = tone === 'light' ? 'surface' : tone === 'dark' ? 'ink' : tone;
  return palette?.[role] ?? DEFAULT_PALETTE[role];
}
