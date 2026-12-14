import { useId } from 'react';
import { mixColors, regionFill, type MapColors, type RegionPaint } from '@visual-flow/story-core';
import { BORDER_PIXELS } from '../map-border';
import { HATCH_OPACITY, HatchPattern } from '../MapHatch';
import { PhotoFill, type PhotoPlace } from '../PhotoFill';
import { readyPhoto } from '../photos';
import { PATH_UNITS } from './tilted-path';

/** The borders of a tilted map. At this width nobody sees the kind of corner, and this one is drawn fastest. */
export const TILTED_STROKE = { fill: 'none', strokeWidth: BORDER_PIXELS * PATH_UNITS, strokeLinejoin: 'bevel' } as const;

/** A region of the story in its place on a tilted map, painted as by `RegionFace` with a `share`. */
export function TiltedRegionOnMap({ code, path, borders, paint, highlight, share, dim, colors, hatch, photoBox }: {
  code: string;
  /** Its outline and its borders with other land, as seen on the frame. */
  path: string;
  borders: string;
  paint: RegionPaint;
  highlight: number;
  /** How much of it shows on its map, 0 to 1. */
  share: number;
  /** How dimmed its map is. */
  dim: number;
  colors: MapColors;
  /** Where the lines of its hatch lie. */
  hatch: string | undefined;
  /** Where it is seen on the frame, for a photo in it. */
  photoBox: PhotoPlace | undefined;
}) {
  const hatchId = useId();
  const photo = highlight > 0 && photoBox ? readyPhoto(paint) : undefined;
  const fill = regionFill(photo ? colors.land : paint.color, highlight, dim, colors.land);
  return (
    <g data-region={code}>
      <path d={path} fill={mixColors(colors.border, fill.color, Math.min(share, fill.opacity))} fillRule="evenodd" />
      {photo && photoBox ? <PhotoFill path={path} box={photoBox} photo={photo} opacity={highlight * share} /> : null}
      <path data-borders="" d={borders} stroke={colors.border} {...TILTED_STROKE} />
      {paint.isNoData && highlight > 0 && hatch ? (
        <>
          <HatchPattern id={hatchId} color={colors.border} on={hatch} />
          <path d={path} fill={`url(#${hatchId})`} fillRule="evenodd" opacity={HATCH_OPACITY * highlight * share} />
        </>
      ) : null}
    </g>
  );
}
