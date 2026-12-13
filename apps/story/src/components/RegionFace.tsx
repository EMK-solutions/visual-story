import { useId } from 'react';
import { MAP_COLORS, getMap, getRegion, regionFill, splitRegionRef, type ContentOf, type RegionPaint } from '@visual-flow/story-core';
import { outlinesOf } from '@visual-flow/story-maps';
import { borderWidth } from './map-border';

/** Diagonal lines over a region without data, in map units. */
const HATCH = { gap: 12, width: 4, opacity: 0.45 };

/** A region of a map in its own box. It shows its colour as far as it is highlighted, and else the land of the map, as faint as that is. */
export function RegionFace({
  content,
  paint,
  highlight,
  dim,
  drawnWidth,
  cameraScale,
}: {
  content: ContentOf<'region'>;
  paint: RegionPaint;
  highlight: number;
  /** How dimmed its map is. */
  dim: number;
  /** Width of the region's box before the camera. */
  drawnWidth: number;
  cameraScale: number;
}) {
  const hatchId = useId();
  const ref = splitRegionRef(content.region);
  const map = ref && getMap(ref.mapId);
  const region = getRegion(content.region);
  const path = ref && outlinesOf(ref.mapId)?.regions[ref.code];
  if (!map || !region || !path) return null;
  const { box } = region;
  const fill = regionFill(paint.color, highlight, dim);
  const mapWidth = (drawnWidth * map.width) / box.width;
  return (
    <svg viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} aria-hidden style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }}>
      <path d={path} fill={fill.color} fillRule="evenodd" stroke={MAP_COLORS.border} strokeWidth={borderWidth(map, mapWidth, cameraScale)} strokeLinejoin="round" opacity={fill.opacity} />
      {paint.isNoData && highlight > 0 ? (
        <>
          <pattern id={hatchId} width={HATCH.gap} height={HATCH.gap} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={HATCH.width} height={HATCH.gap} fill={MAP_COLORS.border} />
          </pattern>
          <path d={path} fill={`url(#${hatchId})`} fillRule="evenodd" opacity={HATCH.opacity * highlight} />
        </>
      ) : null}
    </svg>
  );
}
