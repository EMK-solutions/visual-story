import type { Element } from '@visual-flow/story-core';

/**
 * Elements anchored to the view (`anchor: "view"`) are parts of the frame: a header, a nav, a footer, a pin. They and
 * their parts are drawn in a layer above every world element, so the world passes under them while the camera moves.
 * Inside each layer the order is the one the stage gives (nesting, kind, size).
 */

/** Added to the z-index of the view layer: above every world element (nesting adds 200000 a level, a kind less than 100000). */
export const VIEW_LAYER = 10_000_000;

/** The ids of the elements anchored to the view and of all their descendants. */
export function viewLayerIds(elements: readonly Element[]): ReadonlySet<string> {
  const parentOf = new Map(elements.map((element) => [element.id, element.parentId]));
  const anchored = new Set(elements.filter((element) => element.anchor === 'view').map((element) => element.id));
  const isInLayer = (id: string): boolean => {
    const seen = new Set<string>();
    for (let current: string | null | undefined = id; current != null && !seen.has(current); current = parentOf.get(current)) {
      if (anchored.has(current)) return true;
      seen.add(current);
    }
    return false;
  };
  return new Set(elements.filter((element) => isInLayer(element.id)).map((element) => element.id));
}
