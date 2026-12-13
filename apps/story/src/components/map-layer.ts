import type { Element, ElementFrameState } from '@visual-flow/story-core';

/**
 * Everything on a map lies under the strokes and all other elements, also under a box or
 * a lane, which have the lowest layers of those. So it counts from below 0. By depth, as
 * for other nested elements, a country would cover a title or the legend.
 */
const MAP_LAYER = -10000;
/** A lit region lies above a quiet one, so that its colour covers the border they share. */
const REGION = { quiet: 3000, lit: 1000 };
const LABEL = 6000;

/** The layer of a map that stands on its own, of its regions and of their labels. Undefined for all else. */
export function mapLayer(elements: readonly Element[], element: Element, highlight: ElementFrameState['highlight']): number | undefined {
  const { kind } = element.content;
  if (kind === 'map') return element.parentId == null ? MAP_LAYER : undefined;
  const parent = element.parentId == null ? undefined : elements.find(({ id }) => id === element.parentId);
  if (!parent || mapLayer(elements, parent, 0) === undefined) return undefined;
  if (kind === 'region') return MAP_LAYER + REGION.quiet + Math.round(REGION.lit * (highlight ?? 0));
  return parent.content.kind === 'region' ? MAP_LAYER + LABEL : undefined;
}
