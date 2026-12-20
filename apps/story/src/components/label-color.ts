import type { Element, Project, Snapshot } from '@visual-flow/story-core';
import { INK, stageInk, toneColor, wordColor } from './theme';

/** What is drawn now: how visible each element is, and the stills it is drawn from (two during a move). */
export interface Drawn {
  elements: readonly { elementId: string; opacity: number }[];
  stills: readonly Snapshot[];
}

/** A card or a list drawn without its fill: only its parts show. */
export function isSurfaceless({ content, look }: Element): boolean {
  return look?.surface === 'none' || ((content.kind === 'card' || content.kind === 'list') && content.surface === 'none');
}

/**
 * Dark text is written for a light card. Once its card has faded (the text left
 * it, or the card is leaving), the text sits on the stage and takes the ink of the stage.
 */
export function onPaper(project: Project, drawn: Drawn, element: Element): boolean {
  if (element.parentId == null) return true;
  const parent = parentOf(project, element);
  if (!parent || parent.content.kind === 'group') return true;
  // The label of a region or a marker lies on a map, which has the look of the stage.
  if (parent.content.kind === 'map-region' || parent.content.kind === 'map') return false;
  if (isSurfaceless(parent)) return false;
  const box = drawn.elements.find((item) => item.elementId === parent.id);
  return (box?.opacity ?? 0) >= 0.5;
}

/** Tones that mean something. The others are backgrounds and plain ink. */
const TELLING_TONES: ReadonlySet<string> = new Set(['primary', 'accent', 'positive', 'warning', 'negative']);

/** The colour of words that carry a tone: their own, or that of the card they have left. Words in a card, also a faded one, keep its ink. */
export function labelColor(project: Project, drawn: Drawn, element: Element): string | undefined {
  const parent = parentOf(project, element);
  if (parent && parent.content.kind !== 'group' && onPaper(project, drawn, element)) return undefined;
  const hasLeft = drawn.stills.some(({ states }) => states[element.id]?.detached === true);
  const tone = element.tone ?? (parent?.content.kind === 'card' && hasLeft ? parent.tone : undefined);
  return tone && TELLING_TONES.has(tone) ? wordColor(project, toneColor(project, tone)) : undefined;
}

const parentOf = (project: Project, { parentId }: Element): Element | undefined => (parentId == null ? undefined : project.story.elements.find((item) => item.id === parentId));

/**
 * The colour of words in a drawing (`tone:ink`): where the drawing stands. On the paper of a
 * panel that is seen, the dark ink of paper; on the stage, in a group's tinted box or in a panel
 * without paper, the ink of the stage (light on a dark stage).
 */
export function drawingInk(project: Project, drawn: Drawn, element: Element): string {
  const parent = parentOf(project, element);
  const onLightPaper = parent !== undefined && parent.content.kind !== 'group' && !isSurfaceless(parent) && onPaper(project, drawn, element);
  return onLightPaper ? INK.light.strong : stageInk(project).strong;
}
