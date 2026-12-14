import { useId } from 'react';
import { getMap, getRegion, mixColors, regionFill, splitRegionRef, type ContentOf, type MapColors, type OutlineDetail, type RegionPaint } from '@visual-flow/story-core';
import { bordersOf, outlinesOf } from '@visual-flow/story-maps';
import { borderWidth } from './map-border';
import { HATCH_OPACITY, HatchPattern } from './MapHatch';
import { PhotoFill } from './PhotoFill';
import { readyPhoto } from './photos';

/** How a region is drawn in a story that goes close to its map. */
export interface CloseRegion {
  /** Width of its resting box. The picture then gets a size in whole pixels, as a browser would round it and the border would leave its place. */
  restWidth: number;
  /**
   * How much of it shows, 0 to 1, for a region in its place on the map. It is then painted in one
   * solid colour, mixed with that of the stage, as `MapFace` paints the land: so a quiet region is
   * never darker or lighter than the land around it, and the browser mixes no layers in every frame.
   * Without a line along the coast, which would have the colour of the sea. Omitted: it lies elsewhere, perhaps over other things.
   */
  share?: number;
}

interface RegionFaceProps {
  content: ContentOf<'region'>;
  paint: RegionPaint;
  colors: MapColors;
  /** The level of the outlines, the same for the whole story. */
  detail: OutlineDetail;
  highlight: number;
  /** How dimmed its map is. */
  dim: number;
  /** Width of the region's box before the camera. */
  drawnWidth: number;
  cameraScale: number;
  /** In a story that goes close to the map, see `CloseRegion`. */
  close?: CloseRegion;
}

/** A region of a map in its own box. It shows its colour, or its photo, as far as it is highlighted, and else the land of the map, as faint as that is. */
export function RegionFace({ content, paint, colors, detail, highlight, dim, drawnWidth, cameraScale, close }: RegionFaceProps) {
  const hatchId = useId();
  const ref = splitRegionRef(content.region);
  const map = ref && getMap(ref.mapId);
  const region = getRegion(content.region);
  const outlines = ref && outlinesOf(ref.mapId, detail);
  const path = ref && outlines?.regions[ref.code];
  if (!map || !region || !outlines || !path) return null;
  const { box } = region;
  const photo = highlight > 0 ? readyPhoto(paint) : undefined;
  // Under a photo lies quiet land, so it fades in without a flash of the country's colour, and has no rim of it.
  const fill = regionFill(photo ? colors.land : paint.color, highlight, dim, colors.land);
  const mapWidth = (drawnWidth * map.width) / box.width;
  const size = close ? { width: Math.ceil(box.width), height: Math.ceil(box.height) } : box;
  const style = close ? { position: 'absolute' as const, left: 0, top: 0, ...size, transform: `scale(${close.restWidth / box.width})`, transformOrigin: '0 0' } : { width: '100%', height: '100%' };
  const strokeWidth = borderWidth(map, mapWidth, cameraScale);
  const share = close?.share;
  const strength = share === undefined ? 1 : Math.min(share, fill.opacity);
  const picture = photo ? <PhotoFill path={path} box={box} photo={photo} opacity={highlight * (share ?? 1)} /> : null;
  const border = { stroke: colors.border, strokeWidth, strokeLinejoin: 'round' } as const;
  return (
    <svg viewBox={`${box.x} ${box.y} ${size.width} ${size.height}`} aria-hidden style={{ display: 'block', ...style, overflow: 'visible' }}>
      {share === undefined ? (
        <>
          <path d={path} fill={fill.color} fillRule="evenodd" {...border} opacity={fill.opacity} />
          {picture}
          {picture ? <path data-borders="" d={path} fill="none" {...border} opacity={fill.opacity} /> : null}
        </>
      ) : (
        <>
          <path d={path} fill={mixColors(colors.border, fill.color, strength)} fillRule="evenodd" />
          {picture}
          <path data-borders="" d={bordersOf(outlines, ref.code)} fill="none" {...border} />
        </>
      )}
      {paint.isNoData && highlight > 0 ? (
        <>
          <HatchPattern id={hatchId} color={colors.border} />
          <path d={path} fill={`url(#${hatchId})`} fillRule="evenodd" opacity={HATCH_OPACITY * highlight * (share ?? 1)} />
        </>
      ) : null}
    </svg>
  );
}
