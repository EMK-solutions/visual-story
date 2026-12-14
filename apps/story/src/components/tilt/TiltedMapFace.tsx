import { getMap, mixColors, regionPaint, splitRegionRef, stageLook, type Camera, type ContentOf, type Element, type ElementState, type MapColors, type OutlineDetail, type Project } from '@visual-flow/story-core';
import { RaisedRegions } from './RaisedRegions';
import { tiltedEdgeMask } from './tilted-edges';
import { pathViewBox } from './tilted-path';
import { TILTED_STROKE, TiltedRegionOnMap } from './TiltedRegionOnMap';
import { useTiltedPaths, type DrawnRegion } from './use-tilted-paths';

const LAYER = { position: 'absolute', inset: 0, display: 'block', width: '100%', height: '100%' } as const;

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
  const map = getMap(content.map);
  const box = boxes[mapId];
  const paths = useTiltedPaths(content.map, detail, box, camera, project.frame);
  // A map that waits or has gone stays in the picture with opacity 0: finding its shapes would cost as much as showing it.
  if (!map || !box || !paths || box.opacity === 0) return null;
  const regions = regionsOn(project, mapId, boxes);
  const own = new Set(regions.map(({ code }) => code));
  const drawn = regions.filter(({ id }) => !left.has(id)).sort((one, other) => levelOf(one) - levelOf(other));
  const dim = box.dim ?? 0;
  const viewBox = pathViewBox(project.frame);
  return (
    <>
      <svg viewBox={viewBox} role="img" aria-label={map.title} style={{ ...LAYER, ...tiltedEdgeMask(box, paths.plane, camera, project.frame, isOpening) }}>
        <g fill={mixColors(colors.border, colors.land, 1 - dim)} fillRule="evenodd">
          <path d={paths.land()} />
          {map.regions.map(({ code }) => (own.has(code) ? null : <path key={code} data-region={code} d={paths.region(code)} />))}
          <path data-borders="" d={paths.sharedBorders(own)} stroke={colors.border} {...TILTED_STROKE} />
        </g>
      </svg>
      <svg viewBox={viewBox} aria-hidden style={LAYER}>
        {drawn.filter(({ raise }) => raise === 0).map(({ id, code, paint, highlight, share }) => (
          <TiltedRegionOnMap key={id} code={code} path={paths.region(code)} borders={paths.bordersAt(code)} paint={paint} highlight={highlight} share={share} dim={dim} colors={colors} hatch={paths.hatchOf(code)} photoBox={paths.photoBoxOf(code)} />
        ))}
        <RaisedRegions regions={drawn.filter(({ raise }) => raise > 0)} paths={paths} colors={colors} dim={dim} stage={stageLook(project)} />
      </svg>
    </>
  );
}

/** Among the regions that lie on the map, a lit one is above a quiet one, as on a flat map (`mapLayer`). Those that stand raised are over them all. */
const levelOf = ({ highlight }: DrawnRegion): number => Math.round(highlight * 1000);

function regionsOn(project: Project, mapId: string, boxes: Readonly<Record<string, ElementState>>): DrawnRegion[] {
  const whole = boxes[mapId]?.opacity ?? 0;
  return project.story.elements.flatMap(({ id, parentId, content }: Element): DrawnRegion[] => {
    const code = parentId === mapId && content.kind === 'region' ? splitRegionRef(content.region)?.code : undefined;
    const box = boxes[id];
    if (code === undefined || !box) return [];
    return [{ id, code, paint: regionPaint(project, id), highlight: box.highlight ?? 0, share: whole > 0 ? Math.min(1, box.opacity / whole) : 0, raise: box.raise ?? 0 }];
  });
}
