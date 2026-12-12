import { isStrokeContent } from '../kinds';
import type { Camera, ElementState } from '../types';
import { isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { partId } from './children';
import { descendants } from './regroup';

/**
 * What a camera move takes along. A carried element keeps its place on the frame:
 * its box is mapped from the window the camera leaves to the one it lands on, so
 * with the same curve (`glide`) it stands still for the audience.
 */
export interface CarryFields {
  /** Elements on screen that keep their place on the frame while the camera moves. */
  carry?: string[];
}

/** An element and its ancestors. */
export function lineage(draft: StoryDraft, id: string): string[] {
  const parent = requireElement(draft, id).parentId;
  return parent == null ? [id] : [id, ...lineage(draft, parent)];
}

/** A box at the same place on the frame in another window of the same shape. */
export function mapped(box: ElementState, from: Camera, to: Camera): ElementState {
  const by = to.width / from.width;
  return { ...box, x: to.x + (box.x - from.x) * by, y: to.y + (box.y - from.y) * by, width: box.width * by, height: box.height * by };
}

/**
 * The states of the carried elements in the window `to`: their own, and those of
 * their ancestors and descendants that stand loose on the canvas, hidden or not, so
 * a card that shows only as its icon comes along with it. Children a group lays out
 * follow by themselves. `fixed` elements stay on the canvas unless they are carried.
 */
export function carried(draft: StoryDraft, ids: readonly string[], from: Camera, to: Camera, fixed: readonly string[] = []): Record<string, ElementState> {
  const still = requireStill(draft, 'carry');
  const own = new Set([...ids, ...descendants(draft, ids)]);
  const stays = new Set(fixed);
  const family = [...own, ...ids.flatMap((id) => lineage(draft, id)).filter((id) => !stays.has(id))];
  return Object.fromEntries(
    [...new Set(family)].flatMap((id) => {
      const box = still.states[id];
      return box && !isStrokeContent(requireElement(draft, id).content) ? [[id, mapped(box, from, to)]] : [];
    }),
  );
}

/** What shows an element on the current still: the element, or the icon or title it shows as. Undefined when nothing does. */
export function shownPart(draft: StoryDraft, id: string): string | undefined {
  const element = requireElement(draft, id);
  if (isVisible(draft.current, id)) return id;
  return (['icon', 'title'] as const).map((part) => partId(draft.elements, element, part)).find((part) => part !== undefined && isVisible(draft.current, part));
}

export function assertCarried(draft: StoryDraft, ids: readonly string[], verb: string): void {
  const absent = ids.find((id) => shownPart(draft, id) === undefined);
  if (absent !== undefined) throw new Error(`"${verb}": "${absent}" in "carry" is not on screen`);
}

/** Everything that shows on its own on the current still, lines aside, except `stay` and what belongs to them. A box one of them left counts. */
export function looseOthers(draft: StoryDraft, stay: readonly string[]): string[] {
  const kept = new Set(stay);
  return Object.keys(draft.current?.states ?? {}).filter(
    (id) => isVisible(draft.current, id) && !isStrokeContent(requireElement(draft, id).content) && !lineage(draft, id).some((each) => kept.has(each)),
  );
}
