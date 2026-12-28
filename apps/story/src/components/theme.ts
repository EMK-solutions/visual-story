import { DEFAULT_PALETTE, stageLook, type Element, type Project, type ToneRole } from '@visual-flow/story-core';

export { DEFAULT_PALETTE };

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
  const paletteIndex = match ? Number(match[1]) - 1 : (element.colorSlot ?? index);
  return LEGACY_PALETTE[paletteIndex % LEGACY_PALETTE.length] ?? '#334155';
}

/** Words without a tone, and quieter ones, in the two looks of the stage. Paper has the ink of a light stage. */
export const INK = {
  dark: { strong: '#f8fafc', muted: '#e2e8f0' },
  light: { strong: '#0f172a', muted: '#334155' },
} as const;

/** The ink of words that lie on the stage. */
export const stageInk = (project: Project) => INK[stageLook(project)];

/** A palette colour is for fills. As words on the stage it keeps this much of itself and goes towards the ink, to read well. */
const TONED_WORDS = 70;

/** A palette colour for words on the stage. */
export const wordColor = (project: Project, color: string): string => `color-mix(in srgb, ${color} ${TONED_WORDS}%, ${stageLook(project) === 'light' ? 'black' : 'white'})`;

/** The same for words on light paper, whatever the stage. */
export const wordColorOnPaper = (color: string): string => `color-mix(in srgb, ${color} ${TONED_WORDS}%, black)`;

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
