import type { Element, Project, ToneRole } from '@visual-flow/story-core';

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

const LEGACY_PALETTE = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#0f766e', '#be123c'];

export function toneColor(project: Project, tone: ToneRole): string {
  return project.theme?.palette[tone] ?? DEFAULT_PALETTE[tone];
}

/**
 * Colour for an element. A tone wins. Elements without one keep the early fixtures'
 * colour-by-number, so those demos look the same.
 */
export function elementColor(project: Project, element: Element, index: number): string {
  if (element.tone) return toneColor(project, element.tone);
  const match = /(?:chapter|topic)-(\d+)/.exec(element.id);
  const paletteIndex = match ? Number(match[1]) - 1 : index;
  return LEGACY_PALETTE[paletteIndex % LEGACY_PALETTE.length] ?? '#334155';
}

/** How much of its colour, made lighter, the fill and the edge of a box have. The palette is for fills with white words, and its blue is hardly seen as a thin edge on the dark stage. */
const BOX_COLOR = { light: 65, fill: 22, edge: 80 };

/** The fill and the edge of a box in its colour. */
export function boxColors(color: string): { background: string; edge: string } {
  const light = `color-mix(in srgb, ${color} ${BOX_COLOR.light}%, white)`;
  return { background: `color-mix(in srgb, ${color} ${BOX_COLOR.fill}%, transparent)`, edge: `color-mix(in srgb, ${light} ${BOX_COLOR.edge}%, transparent)` };
}

/** True for a pale hex fill, where text on it should be dark. */
export function isLightColor(hex: string): boolean {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!match?.[1]) return false;
  const value = parseInt(match[1], 16);
  const red = (value >> 16) & 255;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return 0.299 * red + 0.587 * green + 0.114 * blue > 170;
}
