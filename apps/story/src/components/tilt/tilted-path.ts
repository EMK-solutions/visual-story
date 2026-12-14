import type { Camera, Frame, TiltPlane } from '@visual-flow/story-core';
import type { OutlineRing } from '@visual-flow/story-maps';

/** The outlines of a map that is tipped back, as SVG path data on the frame. */

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where a part of a map is drawn: a box in map units, and where it lies in the world now. */
export interface DrawnMap {
  units: Box;
  world: Box;
}

/** Paths are in whole tenths of a design pixel, which is as exact as a screen shows and short. */
export const PATH_UNITS = 10;
/** Corners nearer to the last one than this are left out, in pixels: nobody sees them, and half of all corners are. */
const LEAST = 0.6;
/** A ring this far outside the frame is left out, in pixels. Room for the border. */
const MARGIN = 4;

/** The view box of a picture as large as the frame, in the units of the paths. */
export const pathViewBox = ({ designWidth, designHeight }: Frame): string => `0 0 ${designWidth * PATH_UNITS} ${designHeight * PATH_UNITS}`;

/** The transform from map units to the picture around a point: the lines of a hatch lie on the map, too, or at this height above it. */
export function lyingAt(point: { x: number; y: number }, place: DrawnMap, plane: TiltPlane, { designWidth }: Frame, camera: Camera, height = 0): string {
  const at = plane.toFrame({ x: worldX(point.x, place), y: worldY(point.y, place) }, height);
  const by = ((place.world.width / place.units.width) * designWidth * at.scale * PATH_UNITS) / camera.width;
  return `translate(${at.x * PATH_UNITS} ${at.y * PATH_UNITS}) scale(${by} ${by * Math.cos((plane.tilt * Math.PI) / 180)}) translate(${-point.x} ${-point.y})`;
}

interface PathOptions {
  /** Rings are closed, borders are lines with two ends. */
  isClosed: boolean;
  /** Height above the map, in pixels. Omitted: 0. */
  height?: number;
  least?: number;
}

/** The rings as they are seen on the plane. What lies below its near edge is cut off, as it would come behind the viewer. */
export function tiltedPath(rings: readonly OutlineRing[], place: DrawnMap, plane: TiltPlane, frame: Frame, { isClosed, height = 0, least = LEAST }: PathOptions): string {
  const parts = isClosed ? closedParts(rings, place, plane, frame, height) : openParts(rings, place, plane, frame, height);
  return parts.map((part) => drawn(part, plane, { isClosed, height, least })).join('');
}

/** The rings in the world that are seen on the plane, on the map or up to this height above it, without their part below its near edge. */
export function closedParts(rings: readonly OutlineRing[], place: DrawnMap, plane: TiltPlane, frame: Frame, height: number): Float64Array[] {
  return rings
    .filter(({ box }) => isInView(box, place, plane, frame, 0) || isInView(box, place, plane, frame, height))
    .map(({ points, box }) => {
      const world = worldPoints(points, place);
      return worldY(box.y + box.height, place) > plane.nearEdge ? cutRing(world, plane.nearEdge) : world;
    });
}

/** The same for lines: they are cut into pieces. */
function openParts(rings: readonly OutlineRing[], place: DrawnMap, plane: TiltPlane, frame: Frame, height: number): Float64Array[] {
  return rings
    .filter(({ box }) => isInView(box, place, plane, frame, height))
    .flatMap(({ points, box }) => {
      const world = worldPoints(points, place);
      return worldY(box.y + box.height, place) > plane.nearEdge ? cutLine(world, plane.nearEdge) : [world];
    });
}

const worldX = (x: number, { units, world }: DrawnMap): number => world.x + ((x - units.x) * world.width) / units.width;
const worldY = (y: number, { units, world }: DrawnMap): number => world.y + ((y - units.y) * world.height) / units.height;

function worldPoints(points: Float64Array, { units, world }: DrawnMap): Float64Array {
  const [across, down] = [world.width / units.width, world.height / units.height];
  const moved = new Float64Array(points.length);
  for (let index = 0; index < points.length; index += 2) {
    moved[index] = world.x + (points[index]! - units.x) * across;
    moved[index + 1] = world.y + (points[index + 1]! - units.y) * down;
  }
  return moved;
}

/**
 * The upright box on the frame, in pixels, around a box on the map, or at this height above it.
 * A box stays a four-sided shape on the plane, so its corners tell where everything in it is.
 * Undefined when all of it lies below the near edge of the plane.
 */
export function boxOnFrame({ x, y, width, height: tall }: Box, place: DrawnMap, plane: TiltPlane, height = 0): Box | undefined {
  const [left, right, top] = [worldX(x, place), worldX(x + width, place), worldY(y, place)];
  if (top > plane.nearEdge) return undefined;
  const bottom = Math.min(plane.nearEdge, worldY(y + tall, place));
  const corners = [left, right].flatMap((cornerX) => [top, bottom].map((cornerY) => plane.toFrame({ x: cornerX, y: cornerY }, height)));
  const [across, down] = [corners.map((corner) => corner.x), corners.map((corner) => corner.y)];
  const [seenLeft, seenTop] = [Math.min(...across), Math.min(...down)];
  return { x: seenLeft, y: seenTop, width: Math.max(...across) - seenLeft, height: Math.max(...down) - seenTop };
}

/** The same in the units of the paths: where a photo in a region lies. It stays upright while the outline lies down, as names do, so it is never squeezed. */
export function photoPlace(box: Box, place: DrawnMap, plane: TiltPlane, height = 0): Box | undefined {
  const seen = boxOnFrame(box, place, plane, height);
  return seen && { x: seen.x * PATH_UNITS, y: seen.y * PATH_UNITS, width: seen.width * PATH_UNITS, height: seen.height * PATH_UNITS };
}

function isInView(box: Box, place: DrawnMap, plane: TiltPlane, frame: Frame, height: number): boolean {
  const seen = boxOnFrame(box, place, plane, height);
  return seen !== undefined && seen.x + seen.width > -MARGIN && seen.x < frame.designWidth + MARGIN && seen.y + seen.height > -MARGIN && seen.y < frame.designHeight + MARGIN;
}

/** Where the line between two corners meets the edge. */
const meets = (x: number, y: number, nextX: number, nextY: number, edge: number): number => x + ((nextX - x) * (edge - y)) / (nextY - y);

/** A ring without its part below the edge. It stays closed, along the edge. */
function cutRing(points: Float64Array, edge: number): Float64Array {
  const kept: number[] = [];
  for (let index = 0; index < points.length; index += 2) {
    const next = (index + 2) % points.length;
    const [x, y, nextX, nextY] = [points[index]!, points[index + 1]!, points[next]!, points[next + 1]!];
    if (y <= edge) kept.push(x, y);
    if (y <= edge !== nextY <= edge) kept.push(meets(x, y, nextX, nextY, edge), edge);
  }
  return Float64Array.from(kept);
}

/** The pieces of an open line above the edge. */
function cutLine(points: Float64Array, edge: number): Float64Array[] {
  const pieces: number[][] = [[]];
  for (let index = 0; index < points.length; index += 2) {
    const [x, y, nextX, nextY] = [points[index]!, points[index + 1]!, points[index + 2], points[index + 3]];
    const isAbove = y <= edge;
    if (isAbove) pieces.at(-1)!.push(x, y);
    if (nextX === undefined || nextY === undefined || isAbove === nextY <= edge) continue;
    if (!isAbove) pieces.push([]);
    pieces.at(-1)!.push(meets(x, y, nextX, nextY, edge), edge);
  }
  return pieces.filter(({ length }) => length > 2).map((piece) => Float64Array.from(piece));
}

function drawn(points: Float64Array, plane: TiltPlane, { isClosed, height, least }: Required<PathOptions>): string {
  const last = points.length - 2;
  if (last < 0) return '';
  const path: string[] = [];
  let [lastX, lastY] = [Infinity, Infinity];
  for (let index = 0; index <= last; index += 2) {
    const { x, y } = plane.toFrame({ x: points[index]!, y: points[index + 1]! }, height);
    // A small ring keeps its corners, and a line its end, where others go on.
    const isNeeded = isClosed ? last <= 4 : index === last;
    if (!isNeeded && Math.abs(x - lastX) < least && Math.abs(y - lastY) < least) continue;
    path.push(`${Math.round(x * PATH_UNITS)} ${Math.round(y * PATH_UNITS)}`);
    [lastX, lastY] = [x, y];
  }
  return `M${path.join('L')}${isClosed ? 'Z' : ''}`;
}
