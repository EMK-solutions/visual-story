import { cameraOrFrame, isCloseUp, mapZoom, regionLabelsFit, type Camera, type Element, type ElementState, type Frame, type PlacedBox, type Project, type Snapshot } from '@visual-flow/story-core';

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

/**
 * How far the labels of a region fit its land now, 0 to 1. Between two stills it goes from the
 * answer of one to that of the other along with the camera, so the ink of a name never jumps.
 */
export function labelsFitNow(project: Project, regionId: string, mapId: string, stills: readonly SeenStill[], zoomNow: number): number | undefined {
  const views = stills.flatMap((still) => {
    const zoom = stillZoom(project.frame, still, mapId);
    return zoom === undefined ? [] : [{ zoom, fits: regionLabelsFit(project, regionId, zoom, isCloseUp(still.world[regionId], still.world[mapId], zoom)) ? 1 : 0 }];
  });
  const [from, to = from] = views;
  if (from === undefined || to === undefined) return undefined;
  return from.fits + (to.fits - from.fits) * moveShare(from.zoom, to.zoom, zoomNow);
}

/** Whether a still shows a map wider than the frame: the story then goes close to it. */
export function goesClose(project: Project, stills: readonly SeenStill[]): boolean {
  const maps = project.story.elements.filter(({ content }) => content.kind === 'map');
  return maps.some(({ id }) => stills.some((still) => (stillZoom(project.frame, still, id) ?? 0) > 1));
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
/** An edge this far inside the view, as a share of the view, has the whole fade. Nearer to the edge of the view it grows, so it does not jump while a map moves. */
const FULL_EDGE_AT = 0.05;

/** How much of a map fades at each of its sides, as a share of its width or height. */
export interface EdgeFades {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** A side of the map fades when it lies inside the view, where the map would look cut off. */
export function edgeFades(map: Box, camera: Camera): EdgeFades {
  const fade = (gap: number, length: number, view: number): number => {
    const width = EDGE_SHARE * Math.min(length, view) * Math.min(1, Math.max(0, gap) / (FULL_EDGE_AT * view));
    return length > 0 ? width / length : 0;
  };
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
