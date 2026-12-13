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
