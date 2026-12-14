import { useId, useMemo } from 'react';
import { getMap, mixColors, regionFill, regionPaint, splitRegionRef, tiltPlane, type Camera, type ContentOf, type Element, type ElementState, type Frame, type MapColors, type OutlineDetail, type Project, type RegionPaint, type TiltPlane } from '@visual-flow/story-core';
import { bordersOf, outlinesOf, ringsOf, sharedBorders, type MapOutlines } from '@visual-flow/story-maps';
import { BORDER_PIXELS } from '../map-border';
import { HATCH_OPACITY, HatchPattern } from '../MapHatch';
import { tiltedEdgeMask } from './tilted-edges';
import { PATH_UNITS, tiltedPath, type DrawnMap } from './tilted-path';

const LAYER = { position: 'absolute', inset: 0, display: 'block', width: '100%', height: '100%' } as const;
const STROKE = { fill: 'none', strokeWidth: BORDER_PIXELS * PATH_UNITS, strokeLinejoin: 'round' } as const;

/** A region of the story in its place on the map. */
interface DrawnRegion {
  id: string;
  code: string;
  paint: RegionPaint;
  highlight: number;
  /** How much of it shows on its map, 0 to 1. */
  share: number;
}

/**
 * A map that is tipped back, in a box as large as the frame: its outlines are projected for every
 * picture, as a browser's own perspective blurs them close up. Painted as `MapFace` and
 * `RegionFace` paint a story that goes close to its map, so nothing jumps when the tilt starts.
 * The land lies in a layer of its own, which fades at the edges; the regions of the story do not.
 */
export function TiltedMapFace({ project, mapId, content, boxes, left, colors, detail, camera, isOpening }: {
  project: Project;
  mapId: string;
  content: ContentOf<'map'>;
  /** The boxes on the flat map, in the world. */
  boxes: Readonly<Record<string, ElementState>>;
  /** Regions that leave the map or come back, which are drawn by themselves. */
  left: ReadonlySet<string>;
  colors: MapColors;
  detail: OutlineDetail;
  camera: Camera;
  /** See `opensAlone`. */
  isOpening: boolean;
}) {
  const hatchId = useId();
  const map = getMap(content.map);
  const outlines = outlinesOf(content.map, detail);
  const box = boxes[mapId];
  const paths = useTiltedPaths(outlines, map && box ? { units: { x: 0, y: 0, width: map.width, height: map.height }, world: box } : undefined, { tilt: box?.tilt ?? 0, camera, frame: project.frame });
  if (!map || !outlines || !box || !paths) return null;
  const regions = regionsOn(project, mapId, boxes);
  const own = new Set(regions.map(({ code }) => code));
  const drawn = regions.filter(({ id }) => !left.has(id)).sort((one, other) => levelOf(one) - levelOf(other));
  const dim = box.dim ?? 0;
  const { designWidth, designHeight } = project.frame;
  const viewBox = `0 0 ${designWidth * PATH_UNITS} ${designHeight * PATH_UNITS}`;
  return (
    <>
      <svg viewBox={viewBox} role="img" aria-label={map.title} style={{ ...LAYER, ...tiltedEdgeMask(box, paths.plane, camera, project.frame, isOpening) }}>
        <g fill={mixColors(colors.border, colors.land, 1 - dim)} fillRule="evenodd">
          <path d={paths.closed(outlines.land)} />
          {map.regions.map(({ code }) => (own.has(code) ? null : <path key={code} data-region={code} d={paths.closed(outlines.regions[code] ?? '')} />))}
          <path data-borders="" d={paths.open(sharedBorders(outlines, own))} stroke={colors.border} {...STROKE} />
        </g>
      </svg>
      <svg viewBox={viewBox} aria-hidden style={LAYER}>
        {drawn.map(({ id, code, paint, highlight, share }) => {
          const fill = regionFill(paint.color, highlight, dim, colors.land);
          const path = paths.closed(outlines.regions[code] ?? '');
          const anchor = map.regions.find((region) => region.code === code)?.anchor;
          return (
            <g key={id} data-region={code}>
              <path d={path} fill={mixColors(colors.border, fill.color, Math.min(share, fill.opacity))} fillRule="evenodd" />
              <path data-borders="" d={paths.open(bordersOf(outlines, code))} stroke={colors.border} {...STROKE} />
              {paint.isNoData && highlight > 0 && anchor ? (
                <>
                  <HatchPattern id={`${hatchId}-${code}`} color={colors.border} on={paths.hatchOn(anchor)} />
                  <path d={path} fill={`url(#${hatchId}-${code})`} fillRule="evenodd" opacity={HATCH_OPACITY * highlight * share} />
                </>
              ) : null}
            </g>
          );
        })}
      </svg>
    </>
  );
}

/** A lit region lies above a quiet one, as on a flat map (`mapLayer`). */
const levelOf = ({ highlight }: DrawnRegion): number => Math.round(highlight * 1000);

function regionsOn(project: Project, mapId: string, boxes: Readonly<Record<string, ElementState>>): DrawnRegion[] {
  const whole = boxes[mapId]?.opacity ?? 0;
  return project.story.elements.flatMap(({ id, parentId, content }: Element): DrawnRegion[] => {
    const code = parentId === mapId && content.kind === 'region' ? splitRegionRef(content.region)?.code : undefined;
    const box = boxes[id];
    if (code === undefined || !box) return [];
    return [{ id, code, paint: regionPaint(project, id), highlight: box.highlight ?? 0, share: whole > 0 ? Math.min(1, box.opacity / whole) : 0 }];
  });
}

interface TiltedPaths {
  plane: TiltPlane;
  closed: (path: string) => string;
  open: (path: string) => string;
  /** The transform from map units to the frame around a point: the lines of a hatch lie on the map, too. */
  hatchOn: (anchor: { x: number; y: number }) => string;
}

/** The outlines as they are seen from this view. Each is found when it is drawn, and kept while nothing moves. */
function useTiltedPaths(outlines: MapOutlines | undefined, place: DrawnMap | undefined, { tilt, camera, frame }: { tilt: number; camera: Camera; frame: Frame }): TiltedPaths | undefined {
  const { x, y, width, height } = place?.world ?? { x: 0, y: 0, width: 0, height: 0 };
  return useMemo(
    () => (outlines && place ? tiltedPaths(place, tiltPlane(camera, frame, tilt), frame, camera) : undefined),
    // By their values: boxes and camera are new objects in every picture, also while nothing moves.
    [outlines, x, y, width, height, tilt, camera.x, camera.y, camera.width, camera.height, frame],
  );
}

function tiltedPaths(place: DrawnMap, plane: TiltPlane, frame: Frame, camera: Camera): TiltedPaths {
  const known = new Map<string, string>();
  const seen = (path: string, isClosed: boolean): string => {
    const drawn = known.get(path) ?? tiltedPath(ringsOf(path), place, plane, frame, { isClosed });
    known.set(path, drawn);
    return drawn;
  };
  const { units, world } = place;
  return {
    plane,
    closed: (path) => seen(path, true),
    open: (path) => seen(path, false),
    hatchOn(anchor) {
      const at = plane.toFrame({ x: world.x + (anchor.x * world.width) / units.width, y: world.y + (anchor.y * world.height) / units.height });
      const by = ((world.width / units.width) * frame.designWidth * at.scale * PATH_UNITS) / camera.width;
      return `translate(${at.x * PATH_UNITS} ${at.y * PATH_UNITS}) scale(${by} ${by * Math.cos((plane.tilt * Math.PI) / 180)}) translate(${-anchor.x} ${-anchor.y})`;
    },
  };
}
