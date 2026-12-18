import type { Element } from '@visual-flow/story-core';

/**
 * An item that lies inside a backdrop is drawn above it, whatever the two kinds are. The stage stacks by kind and size
 * (a drawing behind a shape, a chip behind a wider shape); without this rule a panel a model writes first, as the
 * backdrop of its scene, hides the drawing and the chips it then puts on the panel.
 */

/** Added to the z-index for each backdrop an item lies inside. Below a level of nesting (200000) for up to three backdrops. */
export const INSIDE_STEP = 30_000;

/** Backdrops deeper than this add nothing more. */
const MOST_BACKDROPS = 3;

/** Kinds whose box is a surface other items may lie on. */
const BACKDROP_KINDS: ReadonlySet<string> = new Set(['shape', 'plate', 'drawing', 'card']);

/** Design pixels an inner box may stand out of its backdrop and still count as inside. */
const SLACK = 1;

interface SeenBox {
  x: number;
  y: number;
  width: number;
  height: number;
  opacity?: number;
  visible?: boolean;
}

const isShown = (box: SeenBox): boolean => box.visible !== false && (box.opacity ?? 1) > 0 && box.width > 0 && box.height > 0;

/** Whether `inner` lies inside `outer` and is smaller: two boxes of one size are not inside each other. */
function liesInside(inner: SeenBox, outer: SeenBox): boolean {
  const within =
    inner.x >= outer.x - SLACK &&
    inner.y >= outer.y - SLACK &&
    inner.x + inner.width <= outer.x + outer.width + SLACK &&
    inner.y + inner.height <= outer.y + outer.height + SLACK;
  return within && inner.width * inner.height < outer.width * outer.height;
}

/**
 * For each shown element: how many shown backdrops of its own nesting level (same parent) its box lies inside, at most three.
 * Elements inside none are left out. Boxes are those of one moment of the stage.
 */
export function insideDepths(elements: readonly Element[], boxes: Readonly<Record<string, SeenBox | undefined>>): ReadonlyMap<string, number> {
  const shown = elements.filter((element) => {
    const box = boxes[element.id];
    return box !== undefined && isShown(box);
  });
  const backdrops = shown.filter((element) => BACKDROP_KINDS.has(element.content.kind));
  const depths = new Map<string, number>();
  for (const element of shown) {
    const box = boxes[element.id];
    if (box === undefined) continue;
    const count = backdrops.filter((backdrop) => {
      const outer = boxes[backdrop.id];
      return backdrop.id !== element.id && backdrop.parentId === element.parentId && outer !== undefined && liesInside(box, outer);
    }).length;
    if (count > 0) depths.set(element.id, Math.min(count, MOST_BACKDROPS));
  }
  return depths;
}
