import type { Camera, Element, ElementState } from '../types';

/** A map in one half of the view. Its own camera stands still: the map moves and grows in the half, and is cut off at the middle. */

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** `ElementState.half` of a map at rest in each half. */
export const sideOf = { left: 1, right: -1 } as const;

const VISIBLE = 0.01;

/** The part of the view in which a map shows. `half`: see `ElementState.half`; on the way there it goes from 0 to 1 or -1. */
export function viewOfMap({ x, y, width, height }: Camera, half = 0): Box {
  const off = (Math.abs(half) * width) / 2;
  return { x: half < 0 ? x + off : x, y, width: width - off, height };
}

/** What shows of a map in this view. */
export function shownPart(map: Pick<ElementState, 'x' | 'y' | 'width' | 'height' | 'half'>, camera: Camera): Box {
  const view = viewOfMap(camera, map.half);
  const [left, top] = [Math.max(map.x, view.x), Math.max(map.y, view.y)];
  return { x: left, y: top, width: Math.max(0, Math.min(map.x + map.width, view.x + view.width) - left), height: Math.max(0, Math.min(map.y + map.height, view.y + view.height) - top) };
}

/** The half that the maps of a picture share. 0: they have the whole view, or there is none. */
export function pictureHalf(elements: readonly Element[], states: Readonly<Record<string, ElementState>>): number {
  const halves = elements.flatMap(({ id, parentId, content }) => (content.kind === 'map' && parentId == null && (states[id]?.opacity ?? 0) > VISIBLE ? [states[id]?.half ?? 0] : []));
  return halves.reduce((most, half) => (Math.abs(half) > Math.abs(most) ? half : most), 0);
}
