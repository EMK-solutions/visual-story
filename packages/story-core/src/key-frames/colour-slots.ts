import type { Project } from '../types';

/**
 * The player colours an element without a tone by its position in `story.elements` (`apps/story`
 * `theme.ts`). An update of an animated draft may add or remove elements, so every element it keeps
 * is given the position it had as its `colorSlot`, and is drawn as before. Pure; `to` itself when nothing moved.
 */
export function withColourSlots(from: Project, to: Project): Project {
  const slots = new Map(from.story.elements.flatMap((element, index) => (element.tone === undefined ? [[element.id, element.colorSlot ?? index] as const] : [])));
  let isMoved = false;
  const elements = to.story.elements.map((element, index) => {
    const slot = element.tone === undefined ? slots.get(element.id) : undefined;
    if (slot === undefined || slot === (element.colorSlot ?? index)) return element;
    isMoved = true;
    return { ...element, colorSlot: slot };
  });
  return isMoved ? { ...to, story: { ...to.story, elements } } : to;
}
