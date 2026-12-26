import type { ShownFlag } from '../MapRegionFace';
import { useMemo } from 'react';
import { RAISE, getMap, tiltPlane, type Camera, type ElementState, type Frame, type MapIndex, type OutlineDetail, type RegionPaint, type TiltPlane } from '@visual-flow/story-core';
import { bordersOf, outlinesOf, ringsOf, sharedBorders, type MapOutlines } from '@visual-flow/story-maps';
import { RAISED_LEAST, raisedOutline, type RaisedCountry } from './raised-paths';
import { lyingAt, photoPlace, tiltedPath, type Box, type DrawnMap } from './tilted-path';

/** The shapes of a whole map as a view sees them. Each is found when it is drawn, and kept while nothing moves. */

/** A region of the story in its place on the map. */
export interface DrawnRegion {
  id: string;
  code: string;
  paint: RegionPaint;
  flag?: ShownFlag;
  highlight: number;
  /** How much of it shows on its map, 0 to 1. */
  share: number;
  /** How high it stands, in pixels as seen from the side. 0: it lies on the map. */
  raise: number;
}

export interface TiltedPaths {
  plane: TiltPlane;
  land: () => string;
  region: (code: string) => string;
  /** The borders between regions, without those of the regions of the story. */
  sharedBorders: (own: ReadonlySet<string>) => string;
  /** The borders of a region with other land, at a height above the map in pixels. Omitted: on it. */
  bordersAt: (code: string, height?: number) => string;
  /** The transform from map units to the frame around a region: the lines of its hatch lie on the map, too. */
  hatchOf: (code: string, height?: number) => string | undefined;
  /** Where a region is seen on the frame, for a photo in it, in the units of the paths. */
  photoBoxOf: (code: string, height?: number) => Box | undefined;
  /** The outline of a country that rises and where its height is measured. Undefined for an unknown one. */
  raisedPlace: (code: string) => Pick<RaisedCountry, 'outline' | 'anchor'> | undefined;
}

/** The paths of a map in its box in the world. Undefined while it has no outlines or no box. */
export function useTiltedPaths(mapId: string, detail: OutlineDetail, box: ElementState | undefined, camera: Camera, frame: Frame): TiltedPaths | undefined {
  const [map, outlines] = [getMap(mapId), outlinesOf(mapId, detail)];
  return useMemo(
    () => (map && outlines && box ? tiltedPaths({ map, outlines, world: box }, tiltPlane(camera, frame, box.tilt ?? 0, box.half), frame, camera) : undefined),
    // By their values: box, camera and frame are new objects in every picture, also while nothing moves.
    [map, outlines, box?.x, box?.y, box?.width, box?.height, box?.tilt, box?.half, camera.x, camera.y, camera.width, camera.height, frame.designWidth, frame.designHeight],
  );
}

function tiltedPaths({ map, outlines, world }: { map: MapIndex; outlines: MapOutlines; world: ElementState }, plane: TiltPlane, frame: Frame, camera: Camera): TiltedPaths {
  const place: DrawnMap = { units: { x: 0, y: 0, width: map.width, height: map.height }, world };
  const drawn = kept((path: string, isClosed: boolean) => tiltedPath(ringsOf(path), place, plane, frame, { isClosed }));
  const regionOf = (code: string) => map.regions.find((region) => region.code === code);
  const anchorOf = (code: string) => regionOf(code)?.anchor;
  const raised = kept((code: string) => {
    const [anchor, outline] = [anchorOf(code), outlines.regions[code]];
    if (!anchor || outline === undefined) return undefined;
    const at = { x: world.x + (anchor.x * world.width) / map.width, y: world.y + (anchor.y * world.height) / map.height };
    return { anchor: at, outline: raisedOutline(ringsOf(outline), place, plane, frame, plane.heightFor(at, RAISE.most)) };
  });
  /** The borders of a country that rises change with every picture, so only the last ones are kept. */
  const last = new Map<string, { height: number; path: string }>();
  return {
    plane,
    land: () => drawn(outlines.land, true),
    region: (code) => drawn(outlines.regions[code] ?? '', true),
    sharedBorders: (own) => drawn(sharedBorders(outlines, own), false),
    bordersAt(code, height = 0) {
      const path = bordersOf(outlines, code);
      if (height === 0) return drawn(path, false);
      const known = last.get(code);
      if (known?.height === height) return known.path;
      const found = tiltedPath(ringsOf(path), place, plane, frame, { isClosed: false, height, least: RAISED_LEAST });
      last.set(code, { height, path: found });
      return found;
    },
    hatchOf(code, height = 0) {
      const anchor = anchorOf(code);
      return anchor && lyingAt(anchor, place, plane, frame, camera, height);
    },
    photoBoxOf(code, height = 0) {
      const region = regionOf(code);
      return region && photoPlace(region.box, place, plane, height);
    },
    raisedPlace: raised,
  };
}

/** The function with its answers kept, by its arguments. */
function kept<A extends Array<string | boolean>, T>(find: (...args: A) => T): (...args: A) => T {
  const known = new Map<string, T>();
  return (...args) => {
    const key = args.join('|');
    const answer = known.get(key) ?? find(...args);
    known.set(key, answer);
    return answer;
  };
}
