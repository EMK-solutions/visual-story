import type { MapIndex, MapProjection, MapRegion } from '@visual-flow/story-core';
import type { MapOutlines } from '../../src/types';
import type { LonLat, MapConfig, RegionConfig } from './config';
import { clippedProjection, d3Projection, fitProjection, mainPolygons, planarRings, regionShapes, type Ring, type SourceShape } from './geometry';
import { closeRoom, labelAnchor, labelRoom, narrowestRoom } from './label-anchor';
import { landStrips, landWithHoles } from './land-strips';
import { dissolvedRings, largestRing, outlinesHash, simplifyDetailed, simplifyTogether, toPath } from './outlines';

export interface BuiltMap {
  index: MapIndex;
  outlines: MapOutlines;
  /** The same map with more corners on the lines of its regions, complete, for a story that goes close. Omitted: the config wants none. */
  fine?: MapOutlines;
  /** All corners of its regions in the source, to find out where the map lies on another one. */
  corners: LonLat[];
}

const LAND = 'land';

/**
 * The close view of a region, as the story engine goes there (its tests compare the two; the
 * build can't import it, as that reads the index written here): the share of the frame
 * the region fills, the most times the map is as wide as the frame, and half the height of a
 * line of the largest type that names have there (40 px, with its descenders) and of type
 * of 24 px, in frame pixels: a small name passes a notch that cuts into a large one.
 */
const CLOSE = { share: 0.5, mostZoom: 8, letters: 18, smallLetters: 11 };

function closeZoom(box: MapRegion['box'], { width, height }: MapConfig): number {
  return Math.max(1, Math.min(CLOSE.mostZoom, CLOSE.share / Math.max(box.width / width, box.height / height)));
}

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

function outlinesOf({ id, regions }: MapConfig, detail: MapOutlines['detail'], shapes: Readonly<Record<string, readonly Ring[]>>): MapOutlines {
  const drawn = {
    regions: Object.fromEntries(regions.map(({ code }) => [code, toPath(shapes[code]!)])),
    land: toPath(shapes[LAND]!),
  };
  return { id, detail, hash: outlinesHash(drawn), ...drawn };
}

/** Turns the shapes of a source into the generated files of one map. Pure: the same input gives the same output. */
export function buildMap(source: readonly SourceShape[], config: MapConfig): BuiltMap {
  const chosen = regionShapes(source, config.regions);
  const parts = config.regions.map((region, index) => mainPolygons(chosen[index]!, region.mainPart));
  const projection = fitProjection(config, parts);
  const clipped = clippedProjection(projection, config);

  const others = source.filter((shape) => !chosen.includes(shape));
  if (config.land === 'none' && others.length > 0) throw new Error(`${config.id} has no region for ${others.map(({ key }) => key).join(', ')}`);
  const ringsOf = (part: (typeof parts)[number]): Ring[] => (config.isDissolved ? dissolvedRings(planarRings(part, clipped)) : planarRings(part, clipped));
  const drawn = {
    ...Object.fromEntries(config.regions.map(({ code }, index) => [code, ringsOf(parts[index]!)])),
    [LAND]: others.flatMap((shape) => planarRings(mainPolygons(shape), clipped)),
  };
  // Boxes, anchors and land come from the coarse outlines, so a story lies the same with both.
  const shapes = simplifyTogether(drawn, config.detail.coarse);
  const coarse = outlinesOf(config, 'coarse', shapes);
  const { detail } = config;
  const fine = detail.fine === undefined ? undefined : outlinesOf(config, 'fine', simplifyDetailed(drawn, new Set(config.regions.map(({ code }) => code)), { coarse: detail.coarse, fine: detail.fine }));
  const regions = config.regions.map((region): MapRegion => {
    const rings = shapes[region.code]!;
    const anchor = anchorOf(region, rings, projection);
    const { code, name, shownCode, labelSide } = region;
    const box = boxOf(rings);
    const zoom = round1(closeZoom(box, config));
    const close = closeRoom(largestRing(rings), anchor, CLOSE.letters / zoom);
    return { code, name, ...(shownCode === undefined ? {} : { shownCode }), box, anchor, labelRoom: round1(labelRoom(largestRing(rings), anchor)), close: { zoom, y: round1(close.y), room: round1(close.room), smallRoom: round1(narrowestRoom(largestRing(rings), { x: anchor.x, y: close.y }, CLOSE.smallLetters / zoom)) }, land: landStrips(landWithHoles(rings), box), ...(labelSide === undefined ? {} : { labelSide }) };
  });
  const { id, title, attribution, width, height } = config;
  return {
    index: { id, title, source: config.source, ...(attribution === undefined ? {} : { attribution }), hash: coarse.hash, ...(fine ? { fineHash: fine.hash } : {}), width, height, projection, regions },
    outlines: coarse,
    ...(fine ? { fine } : {}),
    corners: parts.flatMap(({ coordinates }) => coordinates.flat(2).map(([lon, lat]): LonLat => [lon!, lat!])),
  };
}
