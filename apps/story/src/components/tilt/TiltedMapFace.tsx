import { halfMask } from '../map-view';
import { getMap, mixColors, regionPaint, splitRegionRef, stageLook, type Camera, type ContentOf, type Element, type ElementState, type Frame, type MapColors, type OutlineDetail, type Project } from '@visual-flow/story-core';
import type { ShownFlag } from '../MapRegionFace';
import { RaisedRegions } from './RaisedRegions';
import { tiltedEdgeMask } from './tilted-edges';
import { pathViewBox } from './tilted-path';
import { TILTED_STROKE, TiltedRegionOnMap } from './TiltedRegionOnMap';
import { useTiltedPaths, type DrawnRegion } from './use-tilted-paths';

const LAYER = { position: 'absolute', inset: 0, display: 'block', width: '100%', height: '100%' } as const;

/**
 * A map that is tipped back, in a box as large as what the camera fills: its outlines are projected for every
 * picture, as a browser's own perspective blurs them close up. Painted as `MapFace` and
 * `MapRegionFace` paint a story that goes close to its map, so nothing jumps when the tilt starts.
 * The land lies in a layer of its own, which fades at the edges; the regions of the story do not.
 */
export function TiltedMapFace({ project, mapId, content, boxes, left, flagOf, colors, detail, camera, frame, isOpening }: {
  project: Project;
  mapId: string;
  content: ContentOf<'map'>;
  /** The boxes on the flat map, in the world. */
  boxes: Readonly<Record<string, ElementState>>;
  /** Regions that leave the map or come back, which are drawn by themselves. */
  left: ReadonlySet<string>;
  /** The flag a region shows now. */
  flagOf: (element: Element) => ShownFlag | undefined;
  colors: MapColors;
  detail: OutlineDetail;
  camera: Camera;
  /** What the camera fills: the viewport of this moment. */
  frame: Frame;
  /** See `opensAlone`. */
  isOpening: boolean;
}) {
  const map = getMap(content.map);
  const box = boxes[mapId];
  const paths = useTiltedPaths(content.map, detail, box, camera, frame);
  // A map that waits or has gone stays in the picture with opacity 0: finding its shapes would cost as much as showing it.
  if (!map || !box || !paths || box.opacity === 0) return null;
  const regions = regionsOn(project, mapId, boxes, flagOf);
  const own = new Set(regions.map(({ code }) => code));
  const drawn = regions.filter(({ id }) => !left.has(id)).sort((one, other) => levelOf(one) - levelOf(other));
  const dim = box.dim ?? 0;
  const viewBox = pathViewBox(frame);
  const { designWidth, designHeight } = frame;
  const cut = halfMask({ x: 0, y: 0, width: designWidth, height: designHeight }, { x: 0, y: 0, width: designWidth, height: designHeight }, box.half);
  return (
    <div style={{ ...LAYER, ...cut }}>
      <svg viewBox={viewBox} role="img" aria-label={map.title} style={{ ...LAYER, ...tiltedEdgeMask(box, paths.plane, camera, frame, isOpening) }}>
        <g fill={mixColors(colors.border, colors.land, 1 - dim)} fillRule="evenodd">
          <path d={paths.land()} />
          {map.regions.map(({ code }) => (own.has(code) ? null : <path key={code} data-region={code} d={paths.region(code)} />))}
          <path data-borders="" d={paths.sharedBorders(own)} stroke={colors.border} {...TILTED_STROKE} />
        </g>
      </svg>
      <svg viewBox={viewBox} aria-hidden style={LAYER}>
        {drawn.filter(({ raise }) => raise === 0).map(({ id, code, paint, flag, highlight, share }) => (
          <TiltedRegionOnMap key={id} code={code} path={paths.region(code)} borders={paths.bordersAt(code)} paint={paint} {...(flag ? { flag } : {})} highlight={highlight} share={share} dim={dim} colors={colors} hatch={paths.hatchOf(code)} photoBox={paths.photoBoxOf(code)} />
        ))}
        <RaisedRegions regions={drawn.filter(({ raise }) => raise > 0)} paths={paths} colors={colors} dim={dim} stage={stageLook(project)} />
      </svg>
    </div>
  );
}

/** Among the regions that lie on the map, a lit one is above a quiet one, as on a flat map (`mapLayer`). Those that stand raised are over them all. */
const levelOf = ({ highlight }: DrawnRegion): number => Math.round(highlight * 1000);

function regionsOn(project: Project, mapId: string, boxes: Readonly<Record<string, ElementState>>, flagOf: (element: Element) => ShownFlag | undefined): DrawnRegion[] {
  const whole = boxes[mapId]?.opacity ?? 0;
  return project.story.elements.flatMap((element: Element): DrawnRegion[] => {
    const { id, parentId, content } = element;
    const code = parentId === mapId && content.kind === 'map-region' ? splitRegionRef(content.region)?.code : undefined;
    const box = boxes[id];
    if (code === undefined || !box) return [];
    const flag = flagOf(element);
    return [{ id, code, paint: regionPaint(project, id), ...(flag ? { flag } : {}), highlight: box.highlight ?? 0, share: whole > 0 ? Math.min(1, box.opacity / whole) : 0, raise: box.raise ?? 0 }];
  });
}
