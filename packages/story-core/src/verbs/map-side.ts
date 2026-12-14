import { getMap } from '../maps';
import { shownPart, sideOf, viewOfMap } from '../maps/half';
import type { Camera, ElementState } from '../types';
import type { Box } from './arrange';
import { isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { mapBoxIn } from './map-layout';

/**
 * A map that stands in one half of the view, beside numbers in the other one. All its regions fit
 * into the half; the land around them may reach over the middle, and the player cuts it off there
 * with a soft edge (`ElementState.half`). A step that goes close to a part of the map makes the
 * map larger in its half, where it would else move the camera: what stands beside it stays.
 */
export const MAP_SIDES = ['left', 'right'] as const;
export type MapSide = (typeof MAP_SIDES)[number];

/** How much of the half the regions may fill, across and down. */
const REGIONS_FILL = { across: 0.95, down: 0.956 } as const;

/** The box that holds all regions of a map, in map units. */
function regionsBox(mapId: string): Box & { whole: number } {
  const index = getMap(mapId);
  if (!index) throw new Error(`Unknown map "${mapId}"`);
  return { ...boxAround(index.regions.map(({ box }) => box)), whole: index.width };
}

/** The box around boxes. */
export function boxAround(boxes: readonly Box[]): Box {
  const [x, y] = [Math.min(...boxes.map((box) => box.x)), Math.min(...boxes.map((box) => box.y))];
  return { x, y, width: Math.max(...boxes.map((box) => box.x + box.width)) - x, height: Math.max(...boxes.map((box) => box.y + box.height)) - y };
}

/** The state of a map in one half of the view: as large as its regions allow there, at most as in the whole view. */
export function mapInHalf(mapId: string, view: Camera, side: MapSide): Pick<ElementState, 'x' | 'y' | 'width' | 'height'> & { half: number } {
  const half = sideOf[side];
  const [room, full, regions] = [viewOfMap(view, half), mapBoxIn(view), regionsBox(mapId)];
  const scale = Math.min(full.width / regions.whole, (room.width * REGIONS_FILL.across) / regions.width, (room.height * REGIONS_FILL.down) / regions.height);
  const [width, height] = [regions.whole * scale, regions.whole * scale * (full.height / full.width)];
  const x = room.x + room.width / 2 - (regions.x + regions.width / 2) * scale;
  const y = room.y + room.height / 2 - (regions.y + regions.height / 2) * scale;
  return { x, y, width, height, half };
}

/** The box of a map after its part `window` has come to fill `view`, which has the same shape. */
export function enlarged({ x, y, width, height }: Box, window: Box, view: Box): Box {
  const by = view.width / window.width;
  return { x: view.x + (x - window.x) * by, y: view.y + (y - window.y) * by, width: width * by, height: height * by };
}

/** The map on screen that `mapAt` sends to one half. */
export function mapToMove(draft: StoryDraft, listed: readonly string[], verb: string): string {
  const still = requireStill(draft, verb);
  const maps = Object.keys(still.states).filter((id) => isVisible(still, id) && requireElement(draft, id).content.kind === 'map');
  const [id] = maps;
  if (id === undefined || maps.length > 1) throw new Error(`"${verb}": "mapAt" moves the map on screen to one half, and there ${id === undefined ? 'is none' : `are ${maps.length}`}`);
  if (listed.includes(id)) throw new Error(`"${verb}": the picture lists the map "${id}", and "mapAt" places it; leave it out of the picture`);
  if (Math.abs(still.camera.width - draft.frame.designWidth) > 1) throw new Error(`"${verb}": the camera is close to a part of "${id}"; go "back" before "mapAt"`);
  return id;
}

/** The half in which a map of the picture on screen stands: above 0 the left one, below 0 the right one. 0: it has the whole view. */
export const halfNow = (draft: StoryDraft, mapId: string): number => draft.current?.states[mapId]?.half ?? 0;

export { shownPart, viewOfMap };
