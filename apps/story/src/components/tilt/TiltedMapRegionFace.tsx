import { useId, useMemo } from 'react';
import { RAISE_SHADOW, getRegion, regionFill, splitRegionRef, tiltPlane, wallColor, type Camera, type ContentOf, type ElementState, type Frame, type MapColors, type OutlineDetail, type RegionPaint } from '@visual-flow/story-core';
import { outlinesOf, ringsOf } from '@visual-flow/story-maps';
import { BORDER_PIXELS } from '../map-border';
import { HATCH_OPACITY, HatchPattern } from '../MapHatch';
import { FlagFill } from '../FlagFill';
import { FLAG_EDGE, type ShownFlag } from '../MapRegionFace';
import { PhotoFill } from '../PhotoFill';
import { readyPhoto } from '../photos';
import { raisedOutline, raisedParts, raisedShadow } from './raised-paths';
import { PATH_UNITS, lyingAt, pathViewBox, photoPlace, tiltedPath, type Box } from './tilted-path';

/**
 * A region on its way off a tilted map or back to it, in a box as large as the frame. It has a tilt
 * of its own, which ends at 0 where the region stands upright; there `MapRegionFace` draws it. When it
 * stood raised, it still has sides and a shadow, which go as it straightens. Painted
 * as by `MapRegionFace` for a region that lies elsewhere, perhaps over other things.
 */
export function TiltedMapRegionFace({ content, box, paint, colors, detail, dim, camera, frame, half, stage, flag }: {
  content: ContentOf<'map-region'>;
  /** Its box as if its map lay flat, in the world, with its own tilt. */
  box: ElementState;
  paint: RegionPaint;
  colors: MapColors;
  detail: OutlineDetail;
  /** How dimmed its map is. */
  dim: number;
  camera: Camera;
  frame: Frame;
  /** `ElementState.half` of its map. */
  half?: number;
  stage: 'dark' | 'light';
  flag?: ShownFlag;
}) {
  const hatchId = useId();
  const seen = useSeenRegion(content.region, detail, box, camera, frame, half);
  if (!seen) return null;
  const highlight = box.highlight ?? 0;
  const photo = highlight > 0 && seen.photoBox ? readyPhoto(paint) : undefined;
  const fill = regionFill(photo ? colors.land : paint.color, highlight, dim, colors.land);
  const border = { stroke: colors.border, strokeWidth: BORDER_PIXELS * PATH_UNITS, strokeLinejoin: 'round' } as const;
  return (
    <svg viewBox={pathViewBox(frame)} aria-hidden style={{ display: 'block', width: '100%', height: '100%' }}>
      {seen.side ? (
        <g opacity={fill.opacity}>
          <path data-shadow="" d={seen.shadow} opacity={RAISE_SHADOW[stage]} />
          <path data-side="" d={seen.side} fill={wallColor(fill.color, stage)} />
          {photo && seen.photoFoot ? <PhotoFill path={seen.side} box={seen.photoFoot} photo={photo} opacity={highlight} isSide /> : null}
          {flag && seen.photoFoot ? <FlagFill path={seen.side} box={seen.photoFoot} flag={flag.flag} opacity={flag.opacity * highlight} isSide /> : null}
        </g>
      ) : null}
      <path d={seen.path} fill={fill.color} fillRule="evenodd" {...border} opacity={fill.opacity} />
      {photo && seen.photoBox ? (
        <>
          <PhotoFill path={seen.path} box={seen.photoBox} photo={photo} opacity={highlight} />
          <path data-borders="" d={seen.path} fill="none" {...border} opacity={fill.opacity} />
        </>
      ) : null}
      {flag && seen.photoBox ? (
        <>
          <FlagFill path={seen.path} box={seen.photoBox} flag={flag.flag} opacity={flag.opacity * fill.opacity} />
          <path data-flag-edge="" d={seen.path} {...border} fill="none" stroke={flag.edge} strokeWidth={border.strokeWidth * FLAG_EDGE.width} opacity={flag.opacity * fill.opacity * FLAG_EDGE.opacity} />
        </>
      ) : null}
      {paint.isNoData && highlight > 0 ? (
        <>
          <HatchPattern id={hatchId} color={colors.border} on={seen.hatch} />
          <path d={seen.path} fill={`url(#${hatchId})`} fillRule="evenodd" opacity={HATCH_OPACITY * highlight} />
        </>
      ) : null}
    </svg>
  );
}

interface SeenRegion {
  path: string;
  hatch: string;
  /** Where it is seen, for a photo in it. */
  photoBox: Box | undefined;
  /** The same at its foot, for its sides. */
  photoFoot: Box | undefined;
  /** Of a region that stands raised. */
  side?: string;
  shadow?: string;
}

/** The shapes of a region as they are seen on the frame. Undefined for an unknown one. */
function useSeenRegion(regionRef: string, detail: OutlineDetail, box: ElementState, camera: Camera, frame: Frame, half = 0): SeenRegion | undefined {
  const ref = splitRegionRef(regionRef);
  const region = getRegion(regionRef);
  const outline = ref && outlinesOf(ref.mapId, detail)?.regions[ref.code];
  const { x, y, width, height, tilt = 0, raise = 0 } = box;
  return useMemo(() => {
    if (!region || !outline) return undefined;
    const [place, plane] = [{ units: region.box, world: { x, y, width, height } }, tiltPlane(camera, frame, tilt, half)];
    const anchor = { x: x + ((region.anchor.x - region.box.x) * width) / region.box.width, y: y + ((region.anchor.y - region.box.y) * height) / region.box.height };
    const high = plane.heightFor(anchor, raise);
    const lying = { hatch: lyingAt(region.anchor, place, plane, frame, camera, high), photoBox: photoPlace(region.box, place, plane, high), photoFoot: photoPlace(region.box, place, plane) };
    if (raise === 0) return { ...lying, path: tiltedPath(ringsOf(outline), place, plane, frame, { isClosed: true }) };
    const country = { code: '', raise, anchor, outline: raisedOutline(ringsOf(outline), place, plane, frame, high) };
    const [side, top] = raisedParts([country], plane);
    return { ...lying, path: top?.path ?? '', ...(side ? { side: side.path } : {}), shadow: raisedShadow([country], plane) };
    // By their values: box, camera and frame are new objects in every picture.
  }, [region, outline, x, y, width, height, tilt, raise, camera.x, camera.y, camera.width, camera.height, frame.designWidth, frame.designHeight, half]);
}
