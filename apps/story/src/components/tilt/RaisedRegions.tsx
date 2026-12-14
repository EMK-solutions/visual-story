import { useMemo } from 'react';
import { RAISE_SHADOW, mixColors, regionFill, wallColor, type MapColors } from '@visual-flow/story-core';
import { raisedParts, raisedShadow, type RaisedCountry } from './raised-paths';
import { TiltedRegionOnMap } from './TiltedRegionOnMap';
import type { DrawnRegion, TiltedPaths } from './use-tilted-paths';

/**
 * The countries that stand raised on a tilted map, over its flat ones: one shadow for all, their
 * sides in a darker shade of their own colour, and their tops, painted as they are on the map.
 */
export function RaisedRegions({ regions, paths, colors, dim, stage }: {
  regions: readonly DrawnRegion[];
  paths: TiltedPaths;
  colors: MapColors;
  /** How dimmed their map is. */
  dim: number;
  stage: 'dark' | 'light';
}) {
  const heights = regions.map(({ code, raise }) => `${code} ${raise}`).join();
  const { shadow, parts } = useMemo(() => {
    const countries = regions.flatMap(({ code, raise }): RaisedCountry[] => {
      const place = paths.raisedPlace(code);
      return place ? [{ code, raise, ...place }] : [];
    });
    return { shadow: raisedShadow(countries, paths.plane), parts: raisedParts(countries, paths.plane) };
    // By their values: `regions` is a new list in every picture.
  }, [heights, paths]);
  if (parts.length === 0) return null;
  return (
    <g data-raised="">
      <path data-shadow="" d={shadow} opacity={RAISE_SHADOW[stage]} />
      {parts.map(({ kind, code, path, height, level }) => {
        const region = regions.find((each) => each.code === code);
        if (!region) return null;
        const { paint, highlight, share } = region;
        const fill = regionFill(paint.color, highlight, dim, colors.land);
        return kind === 'side' ? (
          <path key={`${code} ${level}`} data-side={code} d={path} fill={mixColors(colors.border, wallColor(fill.color, stage), Math.min(share, fill.opacity))} />
        ) : (
          <TiltedRegionOnMap key={code} code={code} path={path} borders={paths.bordersAt(code, height)} paint={paint} highlight={highlight} share={share} dim={dim} colors={colors} hatch={paths.hatchOf(code, height)} photoBox={paths.photoBoxOf(code, height)} />
        );
      })}
    </g>
  );
}
