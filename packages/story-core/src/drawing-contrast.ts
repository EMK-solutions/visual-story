import { toneOfColour, type DrawingNode } from './drawing';
import { relativeLuminance } from './maps/colors';
import { DEFAULT_PALETTE, stageBackground } from './theme';
import type { Element, Project } from './types';

/** Least WCAG contrast ratio of the words in a drawing against what they stand on. Below it they hardly show. */
export const DRAWING_CONTRAST = 3;

/** SVG draws a text without a fill in black. */
const SVG_DEFAULT_FILL = '#000000';

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** `#rgb` or `#rrggbb` as `#rrggbb`; anything else (a gradient, a name) is not judged. */
function hexOf(value: string): string | null {
  if (!HEX.test(value)) return null;
  return value.length === 4 ? `#${[...value.slice(1)].map((digit) => digit + digit).join('')}` : value.toLowerCase();
}

const ratio = (a: string, b: string): number => {
  const [first, second] = [relativeLuminance(a), relativeLuminance(b)];
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
};

/**
 * Whether a drawing stands on the stage: no parent, a parent that is a group (a tinted box over
 * the stage) or a panel without paper. The paper colour of a panel with paper is not known in
 * the engine (the renderer decides it), so a drawing on paper is not checked; only drawings on the stage are.
 */
function standsOnStage(element: Element, elements: readonly Element[]): boolean {
  if (element.parentId === undefined) return true;
  const parent = elements.find((item) => item.id === element.parentId);
  if (!parent || parent.content.kind === 'group') return true;
  const { content, look } = parent;
  return look?.surface === 'none' || ((content.kind === 'card' || content.kind === 'list') && content.surface === 'none');
}

/** The words of the parts, with the fill each has (its own, else the nearest group's, else SVG's black). */
function wordsOf(parts: readonly DrawingNode[], inherited: string | undefined): Array<{ text: string; fill: string | undefined }> {
  return parts.flatMap((part) => {
    const fill = part.attrs?.fill ?? inherited;
    if (part.tag === 'text') return [{ text: part.text ?? '', fill }];
    return part.tag === 'g' ? wordsOf(part.children ?? [], fill) : [];
  });
}

/**
 * Words in a drawing that hardly show on the stage behind them: a WCAG contrast ratio under
 * `DRAWING_CONTRAST`. `tone:ink` is never one: the renderer makes it the ink of what the
 * drawing stands on. Other `tone:<role>` colours are the theme's colour of the role. Fills that
 * are not a plain hex colour or a tone (gradients) are not judged.
 */
export function drawingContrastFaults(project: Project): string[] {
  const background = hexOf(stageBackground(project));
  if (!background) return [];
  const { elements } = project.story;
  return elements.flatMap((element) => {
    if (element.content.kind !== 'drawing' || !standsOnStage(element, elements)) return [];
    return wordsOf(element.content.parts, undefined).flatMap(({ text, fill }) => {
      const value = fill ?? SVG_DEFAULT_FILL;
      const tone = toneOfColour(value);
      if (tone === 'ink') return [];
      const colour = hexOf(tone ? project.theme?.palette[tone as keyof typeof DEFAULT_PALETTE] ?? DEFAULT_PALETTE[tone as keyof typeof DEFAULT_PALETTE] : value);
      if (!colour) return [];
      const contrast = ratio(colour, background);
      return contrast < DRAWING_CONTRAST ? [`${element.id}: the words "${text}" in the drawing hardly show on the stage (contrast ${contrast.toFixed(1)}); use tone:ink`] : [];
    });
  });
}
