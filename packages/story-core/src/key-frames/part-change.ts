import { isCentreIn, isPlaceholderId } from '../areas/checks';
import { isDividerId, VIEW_OWNER } from '../areas/drawn';
import type { SnapshotArea } from '../areas/types';
import { isSameSize, viewportOf } from '../staging/viewport';
import type { Element, ElementState, ViewBox } from '../types';
import { insideOf, resolveWorldStates } from '../nesting';
import { BOX_TOLERANCE, STATE_TOLERANCE, elementsAlike, matchedElementId, type CompareOptions, type KeyFramesSide } from './compare';
import { frameParts, isBackdrop, partPath, type FramePart, type FramePartRef } from './parts';
import { SEEN_OPACITY } from './types';

/**
 * Whether a part of a key frame came back the same from an update (ADR-012 Decision 5): its box in the view, how
 * strongly it shows and the elements it is made of, by the rules of `frameDifferences`. What lies over the part, or beside it, does not count. Pure.
 */

const partOf = (side: KeyFramesSide, frameId: string, ref: FramePartRef): FramePart | undefined => partPath(frameParts(side, frameId), ref).at(-1);

/** Two boxes in one viewport within `BOX_TOLERANCE` design pixels. */
function sameBox({ width, height }: ViewBox, a: FramePart['box'], b: FramePart['box']): boolean {
  const near = (one: number, other: number, size: number): boolean => Math.abs(one - other) * size <= BOX_TOLERANCE;
  return near(a.x, b.x, width) && near(a.width, b.width, width) && near(a.y, b.y, height) && near(a.height, b.height, height);
}

/** The box of a part, and the names and boxes of the areas inside it at any depth. */
function sameBoxes(viewport: ViewBox, was: FramePart, is: FramePart): boolean {
  if (!sameBox(viewport, was.box, is.box)) return false;
  const areasOf = ({ children }: FramePart): FramePart[] => children.filter(({ kind }) => kind === 'area');
  const [wasAreas, isAreas] = [areasOf(was), areasOf(is)];
  if (wasAreas.length !== isAreas.length) return false;
  return wasAreas.every((area) => {
    const other = isAreas.find(({ id }) => id === area.id);
    return other !== undefined && sameBoxes(viewport, area, other);
  });
}

/** An area and the areas inside it, at any depth. */
function areasWithin(areas: ReadonlyArray<{ name: string; parent?: string }>, name: string): string[] {
  return [name, ...areas.filter(({ parent }) => parent === name).flatMap((area) => areasWithin(areas, area.name))];
}

/** The area an engine-drawn backdrop is behind. */
const areaOfBackdrop = (id: string): string => id.slice(0, id.lastIndexOf('--area'));
/** The area whose grid an engine-drawn divider is a line of. */
const areaOfDivider = (id: string): string => id.slice(0, id.lastIndexOf('--divider-'));

/** The level-1 areas a divider of the view's grid runs between: the nearest on each side, along its length. */
function areasBeside(divider: ElementState, areas: readonly SnapshotArea[]): string[] {
  const middle = divider.x + divider.width / 2;
  const along = areas.filter(({ level, box }) => level === 1 && Math.min(box.y + box.height, divider.y + divider.height) - Math.max(box.y, divider.y) > BOX_TOLERANCE);
  const gaps = along.map(({ name, box }) => ({ name, left: middle - (box.x + box.width), right: box.x - middle }));
  return (['left', 'right'] as const).flatMap((side) => {
    const onSide = gaps.filter((gap) => gap[side] >= -BOX_TOLERANCE);
    const nearest = Math.min(...onSide.map((gap) => gap[side]));
    return onSide.filter((gap) => gap[side] - nearest <= BOX_TOLERANCE).map(({ name }) => name);
  });
}

const worldOf = ({ project }: KeyFramesSide, frameId: string): Record<string, ElementState> =>
  resolveWorldStates(project.story.elements, project.story.snapshots.find(({ id }) => id === frameId)?.states ?? {});

const withInside = (elements: readonly Element[], ids: readonly string[]): string[] => ids.flatMap((id) => [id, ...insideOf(elements, id)]);

/** The elements a part is made of, seen or not: an element with everything inside it; an area with what it and the areas inside it hold and what is drawn in them: backdrops, dividers, placeholders, paths, and connectors with an end in them. */
function elementIdsOf(side: KeyFramesSide, frameId: string, part: FramePartRef): string[] {
  const { elements, snapshots } = side.project.story;
  if (part.kind === 'element') return withInside(elements, [part.id]);
  const areas = snapshots.find(({ id }) => id === frameId)?.areas ?? [];
  const names = areasWithin(areas, part.id);
  const box = areas.find(({ name }) => name === part.id)?.box;
  const world = worldOf(side, frameId);
  const held = new Set(withInside(elements, areas.filter(({ name }) => names.includes(name)).flatMap(({ ids }) => ids ?? [])));
  const drawn = elements.filter((element) => {
    const { id, content } = element;
    const state = world[id];
    if (content.kind === 'connector') return held.has(content.fromId) || held.has(content.toId);
    if (isDividerId(id)) return names.includes(areaOfDivider(id)) || (areaOfDivider(id) === VIEW_OWNER && state !== undefined && areasBeside(state, areas).some((name) => names.includes(name)));
    if (isPlaceholderId(id) || content.kind === 'path') return box !== undefined && state !== undefined && isCentreIn(state, box);
    return isBackdrop(element) && names.includes(areaOfBackdrop(id));
  });
  return [...new Set([...held, ...drawn.map(({ id }) => id)])];
}

/** Whether elements show as strongly as before. An element's own state does not tell: one in a card that is dimmed, or no longer, keeps it. */
function sameStrength(before: KeyFramesSide, after: KeyFramesSide, frameId: string, ids: readonly string[]): boolean {
  const [was, is] = [worldOf(before, frameId), worldOf(after, frameId)];
  return ids.every((id) => {
    const a = was[id]?.opacity ?? 0;
    // Never by its old id: after renumbering that can be another backdrop's.
    const nowId = matchedElementId(before, after, frameId, id);
    const b = nowId === null ? 0 : (is[nowId]?.opacity ?? 0);
    return Math.max(a, b) <= SEEN_OPACITY || Math.abs(a - b) <= STATE_TOLERANCE;
  });
}

/** The viewport a key frame has in both storyboards; null when its size changed: then nothing in it is where it was. */
function sharedViewport(before: KeyFramesSide, after: KeyFramesSide, frameId: string): ViewBox | null {
  const [was, is] = [before, after].map(({ project }) => {
    const snapshot = project.story.snapshots.find(({ id }) => id === frameId);
    return snapshot && viewportOf(project, snapshot);
  });
  return was && is && isSameSize(was, is) ? was : null;
}

/** Whether a part of a key frame is the same in both storyboards: in the same place of the view, as strong as before, and nothing in it changed. False when it is not in the frame before or after, or the frame's viewport has another size. */
export function partIsSame(before: KeyFramesSide, after: KeyFramesSide, frameId: string, part: FramePartRef, options: CompareOptions = {}): boolean {
  const was = partOf(before, frameId, part);
  // The engine may have given a text another number.
  const id = part.kind === 'area' ? part.id : matchedElementId(before, after, frameId, part.id);
  if (was === undefined || id === null) return false;
  const now: FramePartRef = { kind: part.kind, id };
  const is = partOf(after, frameId, now);
  const viewport = sharedViewport(before, after, frameId);
  if (is === undefined || viewport === null || !sameBoxes(viewport, was, is)) return false;
  const ids = { was: elementIdsOf(before, frameId, part), is: elementIdsOf(after, frameId, now) };
  return elementsAlike(before, after, frameId, ids, options) && sameStrength(before, after, frameId, ids.was);
}
