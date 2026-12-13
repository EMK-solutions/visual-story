import type { MapIndex, MapProjection, MapRegion } from '@visual-flow/story-core';
import type { MapOutlines } from '../../src/types';
import type { MapConfig, RegionConfig } from './config';
import { clippedProjection, d3Projection, fitProjection, mainPolygons, planarRings, regionFeatures, type CountryFeature, type Ring } from './geometry';
import { labelAnchor, labelRoom } from './label-anchor';
import { largestRing, outlinesHash, simplifyTogether, toPath } from './outlines';

export interface BuiltMap {
  index: MapIndex;
  outlines: MapOutlines;
}

const LAND = 'land';

const round1 = (value: number): number => Math.round(value * 10) / 10;

function boxOf(rings: readonly Ring[]): MapRegion['box'] {
  const points = rings.flat();
  // Not Math.min(...xs): an outline can have more points than a call takes arguments.
  const [left, top, right, bottom] = points.reduce(
    ([minX, minY, maxX, maxY], [x, y]) => [Math.min(minX, x), Math.min(minY, y), Math.max(maxX, x), Math.max(maxY, y)] as const,
    [Infinity, Infinity, -Infinity, -Infinity] as const,
  );
  return { x: left, y: top, width: round1(right - left), height: round1(bottom - top) };
}

function anchorOf(region: RegionConfig, rings: readonly Ring[], projection: MapProjection): MapRegion['anchor'] {
  const [x, y] = region.anchor ? d3Projection(projection)(region.anchor)! : labelAnchor(largestRing(rings));
  return { x: round1(x), y: round1(y) };
}

/** Turns source features into the two generated files of one map. Pure: the same input gives the same output. */
export function buildMap(features: readonly CountryFeature[], config: MapConfig): BuiltMap {
  const chosen = regionFeatures(features, config.regions);
  const parts = config.regions.map((region, index) => mainPolygons(chosen[index]!, region.mainPart));
  const projection = fitProjection(config, parts);
  const clipped = clippedProjection(projection, config);

  const others = features.filter((feature) => !chosen.includes(feature));
  const shapes = simplifyTogether({
    ...Object.fromEntries(config.regions.map(({ code }, index) => [code, planarRings(parts[index]!, clipped)])),
    [LAND]: others.flatMap((feature) => planarRings(mainPolygons(feature), clipped)),
  });

  const drawn = {
    regions: Object.fromEntries(config.regions.map(({ code }) => [code, toPath(shapes[code]!)])),
    land: toPath(shapes[LAND]!),
  };
  const hash = outlinesHash(drawn);
  const regions = config.regions.map((region): MapRegion => {
    const rings = shapes[region.code]!;
    const anchor = anchorOf(region, rings, projection);
    const { code, name, shownCode, labelSide } = region;
    return { code, name, ...(shownCode === undefined ? {} : { shownCode }), box: boxOf(rings), anchor, labelRoom: round1(labelRoom(largestRing(rings), anchor)), ...(labelSide === undefined ? {} : { labelSide }) };
  });
  const { id, title, source, attribution, width, height } = config;
  return {
    index: { id, title, source, ...(attribution === undefined ? {} : { attribution }), hash, width, height, projection, regions },
    outlines: { id, detail: 'coarse', hash, ...drawn },
  };
}
