import { cameraOrFrame, childrenOf, getMap, isCloseUp, mapZoom, regionLabelsFit, type Camera, type Element, type ElementState, type Frame, type PlacedBox, type Project, type Snapshot } from '@visual-flow/story-core';

/** How a map is seen: how close the camera is, and how much of its edge shows. */

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A still that is held or that a move begins or ends with, with its states in the world. */
export interface SeenStill {
  snapshot: Pick<Snapshot, 'camera'>;
  world: Readonly<Record<string, ElementState>>;
}

/** How much wider than the frame the map is drawn on a still. Undefined without the map. */
export function stillZoom(frame: Frame, { snapshot, world }: SeenStill, mapId: string): number | undefined {
  const map = world[mapId];
  return map && map.width > 0 ? mapZoom(map, cameraOrFrame(frame, snapshot.camera)) : undefined;
}

/** How far a zoom has come, 0 to 1, by the width of the view over that of the map: the same curve as the camera's. 1 when both ends are equal. */
export function moveShare(from: number, to: number, now: number): number {
  const [start, end] = [1 / from, 1 / to];
  return start === end ? 1 : Math.min(1, Math.max(0, (1 / now - start) / (end - start)));
}

/** How a map is seen: how close, and how far tipped back. */
export interface MapSeen {
  zoom: number;
  tilt: number;
}

/** How far a move has come between two views of a map: with the camera, or with the tilt when only that changes. */
export function viewShare(from: MapSeen, to: MapSeen, now: MapSeen): number {
  const isTilting = Math.abs(from.zoom - to.zoom) < 1e-9 && from.tilt !== to.tilt;
  return isTilting ? Math.min(1, Math.max(0, (now.tilt - from.tilt) / (to.tilt - from.tilt))) : moveShare(from.zoom, to.zoom, now.zoom);
}

/** A still with its states as stored too: they say whether a region is in its place on its map. */
export interface RegionStill extends SeenStill {
  states: Readonly<Record<string, ElementState>>;
}

/** A region and its map, and where they are now. */
export interface RegionNow {
  regionId: string;
  mapId: string;
  /** How much wider than the frame the map is drawn now. */
  zoom: number;
  /** How far it is tipped back now. Omitted: not. */
  tilt?: number;
  /** The region in the world now. */
  box: Box | undefined;
  /** The label whose ink is asked for, in the world now. */
  labelId: string;
  label: Box | undefined;
}

/**
 * The land of a region reaches about this far from the middle of its box, as a share of half the
 * box: a bay, a cape or an island takes up the rest. A label whose middle is farther out is off it.
 */
const LAND_REACH = 0.7;
/** On a tilted map a country is drawn lower than it is. Its labels lie on it only when they leave this much of its width as air. */
const TILTED_ROOM = 0.8;
/** The least share of half a region over which the ink changes, so that it never jumps. */
const INK_CHANGE = 0.2;

/**
 * How far the labels of a region fit its land now, 0 to 1. Between two stills it goes from the
 * answer of one to that of the other along with the camera, so the ink of a name never jumps.
 * When the region leaves its map or comes back, it goes by how far the label has left the land.
 */
export function labelsFitNow(project: Project, stills: readonly RegionStill[], { regionId, mapId, zoom: zoomNow, tilt: tiltNow = 0, box, labelId, label }: RegionNow): number | undefined {
  const views = stills.flatMap((still): Array<MapSeen & { own: boolean; at: Box | undefined; label: Box | undefined; fits: number }> => {
    const at = still.world[regionId];
    const name = still.world[labelId];
    const own = at !== undefined && still.states[regionId]?.detached === true;
    if (own) return [{ zoom: 1, tilt: 0, own, at, label: name, fits: labelsLieOn(project, still, regionId) && regionLabelsFit(project, regionId) ? 1 : 0 }];
    const [zoom, tilt] = [stillZoom(project.frame, still, mapId), still.world[mapId]?.tilt ?? 0];
    return zoom === undefined ? [] : [{ zoom, tilt, own, at, label: name, fits: regionLabelsFit(project, regionId, zoom, isCloseUp(at, still.world[mapId], zoom), tilt > 0 ? TILTED_ROOM : 1) ? 1 : 0 }];
  });
  const [from, to = from] = views;
  if (from === undefined || to === undefined) return undefined;
  if (from.own === to.own) return from.fits + (to.fits - from.fits) * (from.own ? wayShare(from.at, to.at, box) : viewShare(from, to, { zoom: zoomNow, tilt: tiltNow }));
  const [onMap, alone] = from.own ? [to, from] : [from, to];
  return onMap.fits + (alone.fits - onMap.fits) * offLand(onMap, { at: box, label });
}

/** How far a label has left the land of its region, 0 to 1: 0 where it is on the map, 1 when its middle is off the land. Across and down, whichever is more. */
function offLand(start: { at: Box | undefined; label: Box | undefined }, now: { at: Box | undefined; label: Box | undefined }): number {
  if (!start.at || !start.label || !now.at || !now.label) return 1;
  const [from, at] = [{ region: start.at, label: start.label }, { region: now.at, label: now.label }];
  const sides = [['x', 'width'], ['y', 'height']] as const;
  return Math.max(
    ...sides.map(([place, length]) => {
      /** How far out the middle of the label is, and how large the label is, in halves of the region. */
      const out = ({ region, label }: typeof from): number => Math.abs(2 * (label[place] - region[place]) + label[length] - region[length]) / region[length];
      const begin = Math.max(out(from), LAND_REACH - at.label[length] / at.region[length]);
      const end = Math.max(begin + INK_CHANGE, LAND_REACH);
      return Math.min(1, Math.max(0, (out(at) - begin) / (end - begin)));
    }),
  );
}

/** Whether the labels of a region that stands on its own lie on it, and not beside it as in a corner of the frame. */
function labelsLieOn({ story }: Project, { world }: SeenStill, regionId: string): boolean {
  const region = world[regionId];
  return (
    region !== undefined &&
    childrenOf(story.elements, regionId).every(({ id }) => {
      const middle = world[id] ? world[id].x + world[id].width / 2 : region.x;
      return middle >= region.x && middle <= region.x + region.width;
    })
  );
}

/** How far a box has come between two others, 0 to 1, by the side that changes most. 1 when both are the same. */
function wayShare(from: Box | undefined, to: Box | undefined, now: Box | undefined): number {
  if (!from || !to || !now) return 1;
  const sides = (['x', 'y', 'width', 'height'] as const).map((side) => ({ now: now[side] - from[side], whole: to[side] - from[side] }));
  const largest = sides.reduce((most, each) => (Math.abs(each.whole) > Math.abs(most.whole) ? each : most));
  return largest.whole === 0 ? 1 : Math.min(1, Math.max(0, largest.now / largest.whole));
}

/**
 * Whether a still shows a map wider than the frame, or tipped back: the story then goes close to it.
 * The same from its first picture to its last, so that no colour or border changes when a map tips.
 */
export function goesClose(project: Project, stills: readonly SeenStill[]): boolean {
  const maps = project.story.elements.filter(({ content }) => content.kind === 'map');
  return maps.some(({ id }) => stills.some((still) => (stillZoom(project.frame, still, id) ?? 0) > 1 || (still.world[id]?.tilt ?? 0) > 0));
}

/**
 * The same place, given by the transform alone. A browser puts `left` and `top` on whole pixels
 * before the camera enlarges them, so close to a country its border and its offices would lie
 * up to 4 px beside those of the map.
 */
export function exactlyPlaced(placed: PlacedBox): PlacedBox {
  const place = `translate(${placed.left}px, ${placed.top}px)`;
  // `none` cannot stand in a list of transforms: the browser would ignore them all.
  return { ...placed, left: 0, top: 0, transform: placed.transform === 'none' ? place : `${place} ${placed.transform}` };
}

/** The outer part of a map that fades when the map ends inside the view, as a share of the map or of the view, whichever is smaller. */
const EDGE_SHARE = 0.06;
/**
 * The same for a map that opens out of another one with a different projection. It stands alone
 * for a while before it fills the view, and with a narrow fade its land would end in a straight line.
 */
const OPENING_EDGE_SHARE = 0.16;
/** An edge this far inside the view, as a multiple of its fade, has the whole of it. Nearer to the edge of the view it grows, so it does not jump while a map moves. */
const FULL_EDGE_AT = 5 / 6;

/** Whether a map lies nearly, but not exactly, on another one of the story, so that the one goes when the other comes. */
export function opensAlone(elements: readonly Element[], mapId: string): boolean {
  const place = getMap(mapId)?.place;
  return place !== undefined && !place.isExact && elements.some(({ content, parentId }) => parentId == null && content.kind === 'map' && content.map === place.map);
}

/** How much of a map fades at each of its sides, as a share of its width or height. */
export interface EdgeFades {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The share of a flat map that fades at a side inside the view. */
export const edgeShare = (isOpening: boolean): number => (isOpening ? OPENING_EDGE_SHARE : EDGE_SHARE);

/** How wide a side of the map fades, for a gap between it and the edge of the view. All in the same measure. `share`: see `edgeShare`. */
export function edgeFade(gap: number, length: number, view: number, share: number): number {
  return share * Math.min(length, view) * Math.min(1, Math.max(0, gap) / (FULL_EDGE_AT * share * view));
}

/** A side of the map fades when it lies inside the view, where the map would look cut off. `isOpening`: see `opensAlone`. */
export function edgeFades(map: Box, camera: Camera, isOpening = false): EdgeFades {
  const fade = (gap: number, length: number, view: number): number => (length > 0 ? edgeFade(gap, length, view, edgeShare(isOpening)) / length : 0);
  return {
    left: fade(map.x - camera.x, map.width, camera.width),
    right: fade(camera.x + camera.width - map.x - map.width, map.width, camera.width),
    top: fade(map.y - camera.y, map.height, camera.height),
    bottom: fade(camera.y + camera.height - map.y - map.height, map.height, camera.height),
  };
}

/**
 * The resting box of an element in a story with a map, as large as in a view of the whole
 * frame. One that first shows in a close view has a small box there, and with it type of a
 * few pixels and corners that are far too round. A map and its regions are drawn at any size.
 */
export function frameRest(element: Element, rest: ElementState, camera: Camera, frame: Frame): ElementState {
  const { kind } = element.content;
  const by = frame.designWidth / camera.width;
  if (by <= 1 || kind === 'map' || kind === 'region') return rest;
  const [width, height] = [rest.width * by, rest.height * by];
  return { ...rest, x: rest.x + (rest.width - width) / 2, y: rest.y + (rest.height - height) / 2, width, height };
}
