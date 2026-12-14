import type { Box } from '../verbs/arrange';

/**
 * The light part of a map: what layout and `stateAt` need, without outlines.
 * Written by the map build in `packages/story-maps`. All lengths are map units.
 */
export interface MapIndex {
  id: string;
  title: string;
  /** Data source with its version. */
  source: string;
  /** Text that must be shown on the map, when the source asks for it. */
  attribution?: string;
  /** Identity of the outlines this index was built with: first 16 hex digits of their SHA-256. */
  hash: string;
  /** The same for the fine outlines of a close view. Omitted: the map has none. */
  fineHash?: string;
  width: number;
  height: number;
  projection: MapProjection;
  regions: MapRegion[];
  /** Where this map lies on the map of one of its regions' parents, so that a story can open the one into the other. Omitted: on none. */
  place?: MapPlace;
}

export interface MapPlace {
  /** The outer map and the region on it that this map shows in detail. */
  map: string;
  region: string;
  /** This whole map, in units of the outer map; same shape as this map. */
  box: Box;
  /** Both maps have the same projection, so every place lies on itself. False: nearly. */
  isExact: boolean;
}

/** Both on a sphere, with true areas: Lambert for a part of the world, Equal Earth for all of it. */
export interface MapProjection {
  type: 'lambert-azimuthal-equal-area' | 'equal-earth';
  /** Longitude, latitude. Equal Earth uses the longitude; its latitude is 0. */
  centre: [number, number];
  scale: number;
  translate: [number, number];
}

export interface MapRegion {
  /** For countries ISO 3166-1 alpha-2, for the regions of a country ISO 3166-2 without the country, for continents two letters. */
  code: string;
  name: string;
  box: Box;
  /** Where the label is centred; always inside the region. */
  anchor: { x: number; y: number };
  /** Width of the land around the anchor, over the height of a line of letters. The size of the name follows it. */
  labelRoom: number;
  /** The view in which the region fills half of the frame, the closest a zoom goes by itself: how many times as wide as the frame the map then is, the height of its name there, and the width of the land at its narrowest along that line of letters, in map units: for type of 40 px, and for type of up to 24 px (`smallRoom`). Omitted: names count on `labelRoom` there too. */
  close?: { zoom: number; y: number; room: number; smallRoom: number };
  /** The land in strips of one height from the top of `box` to its bottom: left and right end of the widest piece that is land over the whole height of the strip, in thousandths of the width of `box`; `[0, 0]` without one. There a name finds another place when a marker stands in its way. Omitted: names stay on their place. */
  land?: Array<[number, number]>;
  /** `below`: its labels stand under it, for a region that they would cover. Omitted: on the region. */
  labelSide?: 'below';
  /** Its two-letter name on a picture. Omitted: `code`. The United Kingdom is `GB` in the standard and `UK` to readers. */
  shownCode?: string;
}
