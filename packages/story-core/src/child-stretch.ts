import type { Element } from './types';

/**
 * What a child of a panel does on an axis where its panel is longer than its units (TM P8, D4): it takes the room, or it
 * keeps its length. The layout (`free/panel-size.ts`) and the moves between pictures (`nesting.ts`) both read it.
 */

/** Kinds that take room on both axes of a stretched panel: paper, shapes and lanes. */
const GROWING_KINDS: ReadonlySet<string> = new Set(['plate', 'group', 'shape', 'lane']);

/**
 * Can this child take room on this axis of a stretched panel (D4)? A body on both, any other text on its width; paper,
 * shapes and lanes on both, but a circle keeps its length, so it never becomes an oval (N5). Anything else (an icon, a
 * figure, a chip, a drawing, a photo, a map) keeps its length on both.
 */
export function stretchAxes(element: Element): { width: boolean; height: boolean } {
  const { content } = element;
  if (content.kind === 'text') return { width: true, height: content.style === 'body' };
  const grows = GROWING_KINDS.has(content.kind) && !(content.kind === 'shape' && content.shape === 'circle');
  return { width: grows, height: grows };
}

/** A child that keeps its length on both axes: its size never follows its panel's shape (D4). */
export function keepsLength(element: Element): boolean {
  const axes = stretchAxes(element);
  return !axes.width && !axes.height;
}
