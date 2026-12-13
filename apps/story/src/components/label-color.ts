import type { Element, Project, Snapshot } from '@visual-flow/story-core';
import { toneColor } from './theme';

/** What is drawn now: how visible each element is, and the stills it is drawn from (two during a move). */
export interface Drawn {
  elements: readonly { elementId: string; opacity: number }[];
  stills: readonly Snapshot[];
}

/** A card or a list drawn without its fill: only its parts show. */
export function isSurfaceless({ content }: Element): boolean {
  return (content.kind === 'card' || content.kind === 'list') && content.surface === 'none';
}

/**
 * Dark text is written for a light card. Once its card has faded (the text left
 * it, or the card is leaving), the text sits on the dark stage and turns light.
 */
export function onPaper(project: Project, drawn: Drawn, element: Element): boolean {
  if (element.parentId == null) return true;
  const parent = parentOf(project, element);
  if (!parent || parent.content.kind === 'group') return true;
  // The label of a region lies on a map, whose land is dark.
  if (parent.content.kind === 'region') return false;
  if (isSurfaceless(parent)) return false;
  const box = drawn.elements.find((item) => item.elementId === parent.id);
  return (box?.opacity ?? 0) >= 0.5;
}

/** Tones that mean something. The others are backgrounds and plain ink. */
const TELLING_TONES: ReadonlySet<string> = new Set(['primary', 'accent', 'positive', 'warning', 'negative']);
/** A palette colour for fills is this much lighter as text, to read well on the dark stage. */
const TONED_TEXT = 70;

/** The colour of words that carry a tone: their own, or that of the card they have left. Words in a card, also a faded one, keep its ink. */
export function labelColor(project: Project, drawn: Drawn, element: Element): string | undefined {
  const parent = parentOf(project, element);
  if (parent && parent.content.kind !== 'group' && onPaper(project, drawn, element)) return undefined;
  const hasLeft = drawn.stills.some(({ states }) => states[element.id]?.detached === true);
  const tone = element.tone ?? (parent?.content.kind === 'card' && hasLeft ? parent.tone : undefined);
  return tone && TELLING_TONES.has(tone) ? `color-mix(in srgb, ${toneColor(project, tone)} ${TONED_TEXT}%, white)` : undefined;
}

const parentOf = (project: Project, { parentId }: Element): Element | undefined => (parentId == null ? undefined : project.story.elements.find((item) => item.id === parentId));
