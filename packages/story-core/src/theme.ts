import type { ToneRole } from './types';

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
