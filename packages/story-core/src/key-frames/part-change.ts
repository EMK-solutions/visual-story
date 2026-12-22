import type { Element } from '../types';
import { insideOf } from '../nesting';
import { BOX_TOLERANCE, elementsAlike, matchedElementId, type CompareOptions, type KeyFramesSide } from './compare';
import { frameParts, isBackdrop, partPath, type FramePart, type FramePartRef } from './parts';

/**
 * Whether a part of a key frame came back the same from an update (ADR-012 Decision 5): its box in the view and the
 * elements it is made of, by the rules of `frameDifferences`. What lies over the part, or beside it, does not count. Pure.
 */

const partOf = (side: KeyFramesSide, frameId: string, ref: FramePartRef): FramePart | undefined => partPath(frameParts(side, frameId), ref).at(-1);

/** Two boxes in the view within `BOX_TOLERANCE` design pixels. */
function sameBox({ project }: KeyFramesSide, a: FramePart['box'], b: FramePart['box']): boolean {
  const { designWidth, designHeight } = project.frame;
  const near = (one: number, other: number, size: number): boolean => Math.abs(one - other) * size <= BOX_TOLERANCE;
  return near(a.x, b.x, designWidth) && near(a.width, b.width, designWidth) && near(a.y, b.y, designHeight) && near(a.height, b.height, designHeight);
}

/** The box of a part, and the names and boxes of the areas inside it at any depth. */
function sameBoxes(side: KeyFramesSide, was: FramePart, is: FramePart): boolean {
  if (!sameBox(side, was.box, is.box)) return false;
  const areasOf = ({ children }: FramePart): FramePart[] => children.filter(({ kind }) => kind === 'area');
  const [wasAreas, isAreas] = [areasOf(was), areasOf(is)];
  if (wasAreas.length !== isAreas.length) return false;
  return wasAreas.every((area) => {
    const other = isAreas.find(({ id }) => id === area.id);
    return other !== undefined && sameBoxes(side, area, other);
  });
}

/** An area and the areas inside it, at any depth. */
function areasWithin(areas: ReadonlyArray<{ name: string; parent?: string }>, name: string): string[] {
  return [name, ...areas.filter(({ parent }) => parent === name).flatMap((area) => areasWithin(areas, area.name))];
}

/** The area an engine-drawn backdrop is behind. */
const areaOfBackdrop = (id: string): string => id.slice(0, id.lastIndexOf('--area'));

const withInside = (elements: readonly Element[], ids: readonly string[]): string[] => ids.flatMap((id) => [id, ...insideOf(elements, id)]);

/** The elements a part is made of, seen or not: an element with everything inside it; an area with what it and the areas inside it hold, their backdrops, and the connectors between those elements. */
function elementIdsOf({ project }: KeyFramesSide, frameId: string, part: FramePartRef): string[] {
  const { elements, snapshots } = project.story;
  if (part.kind === 'element') return withInside(elements, [part.id]);
  const areas = snapshots.find(({ id }) => id === frameId)?.areas ?? [];
  const names = areasWithin(areas, part.id);
  const held = new Set(withInside(elements, areas.filter(({ name }) => names.includes(name)).flatMap(({ ids }) => ids ?? [])));
  const drawn = elements.filter((element) => {
    const { id, content } = element;
    if (content.kind === 'connector') return held.has(content.fromId) && held.has(content.toId);
    return isBackdrop(element) && names.includes(areaOfBackdrop(id));
  });
  return [...held, ...drawn.map(({ id }) => id)];
}

/** Whether a part of a key frame is the same in both storyboards: in the same place of the view, and nothing in it changed. False when it is not in the frame before or after. */
export function partIsSame(before: KeyFramesSide, after: KeyFramesSide, frameId: string, part: FramePartRef, options: CompareOptions = {}): boolean {
  const was = partOf(before, frameId, part);
  // The engine may have given a text another number.
  const id = part.kind === 'area' ? part.id : matchedElementId(before, after, frameId, part.id);
  if (was === undefined || id === null) return false;
  const now: FramePartRef = { kind: part.kind, id };
  const is = partOf(after, frameId, now);
  if (is === undefined || !sameBoxes(before, was, is)) return false;
  return elementsAlike(before, after, frameId, { was: elementIdsOf(before, frameId, part), is: elementIdsOf(after, frameId, now) }, options);
}
