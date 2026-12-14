import { cameraView } from '../camera';
import type { Camera, Element, ElementState, Frame, FrameState, Project } from '../types';
import type { Box } from '../verbs/arrange';
import { getMap, getRegion } from './index';
import { projectLonLat } from './projection';
import type { MapIndex } from './types';

/**
 * A map tipped back, as if it lay on a table. The tilt is applied after the flat camera: all
 * stored boxes, `stateAt` and every verb stay on the flat map, and whoever draws or judges a
 * picture puts the tilt on top of them with `seenFrame` or `seenBoxes`.
 */
export const TILT = {
  /** Degrees. Beyond, the horizon would come into the frame. */
  most: 55,
  usual: 45,
  /** Distance of the eye, in pixels of a frame 1920 wide, at every zoom. */
  eye: 2200,
  /** Countries rise from this angle on. */
  leastToRaise: 20,
} as const;

const DESIGN_WIDTH = 1920;
const VISIBLE = 0.01;
/** The near edge of what is drawn lies this far below the middle, in halves of the frame's height. */
const NEAR_EDGE = 1.2;
/** Points far below the frame come behind the eye when the camera is close. They count as at least this share of its distance away, so they stay below the frame. */
const LEAST_DEPTH = 0.1;

interface Point {
  x: number;
  y: number;
}

export interface TiltPlane {
  tilt: number;
  /** A world point on the frame, in px; `height` above the map in px. `scale`: how much nearer than the middle. */
  toFrame(point: Point, height?: number): Point & { scale: number };
  /** The height at which the point stands `raise · sin(tilt)` px higher on the frame than its foot. 0 for a flat map. */
  heightFor(point: Point, raise: number): number;
  /** World y below which nothing is drawn. Infinity for a flat map. */
  nearEdge: number;
}

/** The map as a plane that this camera sees, tipped back around the middle of the frame. */
export function tiltPlane(camera: Camera, frame: Frame, tilt: number): TiltPlane {
  const angle = (tilt * Math.PI) / 180;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const eye = (TILT.eye * frame.designWidth) / DESIGN_WIDTH;
  const { scale } = cameraView(camera, frame);
  const middle = { x: frame.designWidth / 2, y: frame.designHeight / 2 };
  const flat = ({ x, y }: Point): { u: number; v: number } => ({ u: (x - camera.x) * scale - middle.x, v: (y - camera.y) * scale - middle.y });
  const nearer = (v: number, height: number): number => eye / Math.max(eye * LEAST_DEPTH, eye - v * sin - height * cos);
  const nearest = (NEAR_EDGE * middle.y * eye) / (middle.y * sin + eye * cos);
  return {
    tilt,
    toFrame(point, height = 0) {
      const { u, v } = flat(point);
      const by = nearer(v, height);
      return { x: middle.x + u * by, y: middle.y + (v * cos - height * sin) * by, scale: by };
    },
    heightFor(point, raise) {
      if (tilt === 0 || raise === 0) return 0;
      const { v } = flat(point);
      const top = v * cos * nearer(v, 0) - raise * sin;
      return (v * cos * eye - top * (eye - v * sin)) / (sin * eye - top * cos);
    },
    nearEdge: tilt === 0 ? Infinity : camera.y + (middle.y + nearest) / scale,
  };
}

/** How much nearer than the middle a map is at the lower edge of the frame, where it is drawn largest: 1.2 to 1.4 at the usual angles, 1 for a flat map. */
export function scaleAtFoot(frame: Frame, tilt: number): number {
  const angle = (tilt * Math.PI) / 180;
  const eye = (TILT.eye * frame.designWidth) / DESIGN_WIDTH;
  return 1 + (frame.designHeight / 2 / eye) * Math.tan(angle);
}

/** The tilt of a still: that of its visible maps. Undefined when it shows none. `states`: as stored, or in the world. */
export function pictureTilt(elements: readonly Element[], states: Readonly<Record<string, ElementState>>): number | undefined {
  const shown = elements.filter(({ id, parentId, content }) => content.kind === 'map' && parentId == null && (states[id]?.opacity ?? 0) > VISIBLE);
  return shown.length === 0 ? undefined : Math.max(...shown.map(({ id }) => states[id]?.tilt ?? 0));
}

/**
 * The boxes as they are seen: labels and markers of a tilted map stand upright at their place
 * on it, as large as they are. A region has the box around it as it is seen, so a line ends at
 * it; its outline the player projects from the flat box. Everything else keeps its box. The same object when nothing is tilted. `world`: the boxes of
 * a still (`resolveWorldStates`) or of a moment.
 */
export function seenBoxes<T extends ElementState>(elements: readonly Element[], world: Readonly<Record<string, T>>, camera: Camera, frame: Frame): Readonly<Record<string, T>> {
  if (!Object.values(world).some(({ tilt }) => (tilt ?? 0) > 0)) return world;
  const { scale } = cameraView(camera, frame);
  const planes = new Map<number, TiltPlane>();
  const planeAt = (tilt: number): TiltPlane => {
    const plane = planes.get(tilt) ?? tiltPlane(camera, frame, tilt);
    planes.set(tilt, plane);
    return plane;
  };
  const indexes = new Map(elements.flatMap(({ id, content }) => (content.kind === 'map' ? [[id, getMap(content.map)] as const] : [])));
  const moved = elements.flatMap((element): Array<[string, T]> => {
    const on = placeOnMap(element, world, indexes);
    return (on?.parts ?? []).flatMap((id): Array<[string, T]> => {
      const box = world[id];
      const tilt = box?.tilt ?? on?.tilt ?? 0;
      if (!box || !on || tilt === 0) return [];
      const seen = planeAt(tilt).toFrame(on.at);
      return [[id, { ...box, x: box.x + camera.x + seen.x / scale - on.at.x, y: box.y + camera.y + seen.y / scale - on.at.y }]];
    });
  });
  const regions = elements.flatMap(({ id, parentId, content }): Array<[string, T]> => {
    const box = content.kind === 'region' ? world[id] : undefined;
    const tilt = box?.tilt ?? world[parentId ?? '']?.tilt ?? 0;
    return box && tilt > 0 ? [[id, { ...box, ...aroundSeen(box, planeAt(tilt), camera, scale) }]] : [];
  });
  return { ...world, ...Object.fromEntries([...moved, ...regions]) };
}

/** The box around a flat box as it is seen on the plane, in the world. */
function aroundSeen({ x, y, width, height }: Box, plane: TiltPlane, camera: Camera, scale: number): Box {
  const corners = [x, x + width].flatMap((across) => [y, y + height].map((down) => plane.toFrame({ x: across, y: down })));
  const [across, down] = [corners.map((corner) => corner.x), corners.map((corner) => corner.y)];
  const [left, top] = [Math.min(...across), Math.min(...down)];
  return { x: camera.x + left / scale, y: camera.y + top / scale, width: (Math.max(...across) - left) / scale, height: (Math.max(...down) - top) / scale };
}

interface PlaceOnMap {
  /** The point of the map on which the parts stand, in the world. */
  at: Point;
  tilt: number;
  /** Ids of what stands there upright. */
  parts: string[];
}

/** The place of a region's labels, or of a marker and its labels. Undefined for other elements. */
function placeOnMap({ id, parentId, content }: Element, world: Readonly<Record<string, ElementState>>, indexes: ReadonlyMap<string, MapIndex | undefined>): PlaceOnMap | undefined {
  if ((content.kind !== 'region' && content.kind !== 'marker') || parentId === undefined) return undefined;
  const map = world[parentId];
  const labels = [content.nameId, content.figureId].filter((each) => each !== undefined);
  if (content.kind === 'region') {
    const [own, region] = [world[id], getRegion(content.region)];
    // A share of its box now, so it holds on the way to a corner too.
    return own && region && { at: shareOf(region.anchor, region.box, own), tilt: own.tilt ?? map?.tilt ?? 0, parts: labels };
  }
  const index = indexes.get(parentId);
  return map && index && { at: shareOf(projectLonLat(index, content.lon, content.lat), { x: 0, y: 0, width: index.width, height: index.height }, map), tilt: map.tilt ?? 0, parts: [id, ...labels] };
}

/** A point in a box of map units, at the same place in another box. */
const shareOf = (point: Point, from: Box, to: Box): Point => ({ x: to.x + ((point.x - from.x) / from.width) * to.width, y: to.y + ((point.y - from.y) / from.height) * to.height });

/** The same for a moment of the story: what a viewer sees. */
export function seenFrame(project: Project, frame: FrameState): FrameState {
  const { elements } = project.story;
  const world = Object.fromEntries(frame.elements.map((element) => [element.elementId, element]));
  const seen = seenBoxes(elements, world, frame.camera, project.frame);
  return seen === world ? frame : { ...frame, elements: frame.elements.map((element) => seen[element.elementId] ?? element) };
}
