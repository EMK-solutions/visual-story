import { useId, useMemo } from 'react';
import { RAISE_SHADOW, getRegion, regionFill, splitRegionRef, tiltPlane, wallColor, type Camera, type ContentOf, type ElementState, type Frame, type MapColors, type OutlineDetail, type RegionPaint } from '@visual-flow/story-core';
import { outlinesOf, ringsOf } from '@visual-flow/story-maps';
import { BORDER_PIXELS } from '../map-border';
import { HATCH_OPACITY, HatchPattern } from '../MapHatch';
import { raisedOutline, raisedParts, raisedShadow } from './raised-paths';
import { PATH_UNITS, lyingAt, pathViewBox, tiltedPath } from './tilted-path';

/**
 * A region on its way off a tilted map or back to it, in a box as large as the frame. It has a tilt
 * of its own, which ends at 0 where the region stands upright; there `RegionFace` draws it. When it
 * stood raised, it still has sides and a shadow, which go as it straightens. Painted
 * as by `RegionFace` for a region that lies elsewhere, perhaps over other things.
 */
export function TiltedRegionFace({ content, box, paint, colors, detail, dim, camera, frame, stage }: {
  content: ContentOf<'region'>;
  /** Its box as if its map lay flat, in the world, with its own tilt. */
  box: ElementState;
  paint: RegionPaint;
  colors: MapColors;
  detail: OutlineDetail;
  /** How dimmed its map is. */
  dim: number;
  camera: Camera;
  frame: Frame;
  stage: 'dark' | 'light';
}) {
  const hatchId = useId();
  const ref = splitRegionRef(content.region);
  const region = getRegion(content.region);
  const outline = ref && outlinesOf(ref.mapId, detail)?.regions[ref.code];
  const { x, y, width, height, tilt = 0, raise = 0 } = box;
  const seen = useMemo(() => {
    if (!region || !outline) return undefined;
    const [place, plane] = [{ units: region.box, world: { x, y, width, height } }, tiltPlane(camera, frame, tilt)];
    const anchor = { x: x + ((region.anchor.x - region.box.x) * width) / region.box.width, y: y + ((region.anchor.y - region.box.y) * height) / region.box.height };
    const high = plane.heightFor(anchor, raise);
    const hatch = lyingAt(region.anchor, place, plane, frame, camera, high);
    if (raise === 0) return { path: tiltedPath(ringsOf(outline), place, plane, frame, { isClosed: true }), hatch };
    const country = { code: '', raise, anchor, outline: raisedOutline(ringsOf(outline), place, plane, frame, high) };
    const [side, top] = raisedParts([country], plane);
    return { path: top?.path ?? '', hatch, side: side?.path, shadow: raisedShadow([country], plane) };
    // By their values: box and camera are new objects in every picture.
  }, [region, outline, x, y, width, height, tilt, raise, camera.x, camera.y, camera.width, camera.height, frame]);
  if (!seen) return null;
  const highlight = box.highlight ?? 0;
  const fill = regionFill(paint.color, highlight, dim, colors.land);
  return (
    <svg viewBox={pathViewBox(frame)} aria-hidden style={{ display: 'block', width: '100%', height: '100%' }}>
      {seen.side ? (
        <g opacity={fill.opacity}>
          <path data-shadow="" d={seen.shadow} opacity={RAISE_SHADOW[stage]} />
          <path data-side="" d={seen.side} fill={wallColor(fill.color, stage)} />
        </g>
      ) : null}
      <path d={seen.path} fill={fill.color} fillRule="evenodd" stroke={colors.border} strokeWidth={BORDER_PIXELS * PATH_UNITS} strokeLinejoin="round" opacity={fill.opacity} />
      {paint.isNoData && highlight > 0 ? (
        <>
          <HatchPattern id={hatchId} color={colors.border} on={seen.hatch} />
          <path d={seen.path} fill={`url(#${hatchId})`} fillRule="evenodd" opacity={HATCH_OPACITY * highlight} />
        </>
      ) : null}
    </svg>
  );
}
