import type { MapProjection } from '@visual-flow/story-core';

/** `[west, south, east, north]` in degrees. */
export type DegreeBox = [number, number, number, number];
/** `[longitude, latitude]` in degrees. */
export type LonLat = [number, number];

export interface RegionConfig {
  /** For countries ISO 3166-1 alpha-2, for the regions of a country ISO 3166-2 without the country. */
  code: string;
  /** The key of its shape in the map's source (`from`). */
  match: string;
  name: string;
  /** Its two-letter name on a picture, when that is not `code`. */
  shownCode?: string;
  /** Only polygons whose box centre lies in here are drawn. Omitted: all. */
  mainPart?: DegreeBox;
  /**
   * Where the middle of the name goes, set by hand. Omitted: computed (`labelAnchor`).
   * Only for a country where the computed place looks wrong, with a comment saying why.
   */
  anchor?: LonLat;
  /** `below`: the name stands under the country. Only for one so small that its name would cover it. */
  labelSide?: 'below';
}

/** Where the shapes of a map come from, and what their key is: countries `ADM0_A3` (`ISO_A2` is missing for some), cantons and the states of Germany `iso_3166_2`, continents their two letters (`continents.ts`). */
export type MapSource = 'countries' | 'cantons' | 'laender' | 'continents';

export interface MapConfig {
  id: string;
  title: string;
  from: MapSource;
  projection: MapProjection['type'];
  /** What is drawn besides the regions: every other shape of the source, or nothing. With `none`, a shape of the source that is no region is an error. */
  land: 'others' | 'none';
  /** Draws each region as one shape, without the lines between the pieces it is made of. */
  isDissolved?: true;
  /** The map and its region that this map shows in detail. The build finds out where it lies there. */
  place?: { map: string; region: string };
  /** Square map units. A corner whose triangle is smaller is left out. `fine`: on the lines of the regions, for a camera close to one. Omitted: the map has no fine outlines. */
  detail: { coarse: number; fine?: number };
  /** Over a budget: raise `detail`, not the budget. */
  maxBytes: { index: number; coarse: number; fine?: number };
  /** Version and file, written into the index. */
  source: string;
  /** Text that must be shown on the map. */
  attribution?: string;
  /** Equal Earth uses the longitude only: its latitude is 0. */
  centre: LonLat;
  width: number;
  height: number;
  margin: number;
  regions: RegionConfig[];
}

/**
 * The six continents. Centred on 11° E, so that the map ends in the Bering Strait and cuts no
 * country. Only coarse: a camera is close to it only until the map of its countries has taken over.
 */
const WORLD: MapConfig = {
  id: 'world',
  title: 'World',
  from: 'continents',
  projection: 'equal-earth',
  land: 'none',
  isDissolved: true,
  detail: { coarse: 0.4 },
  maxBytes: { index: 5_000, coarse: 200_000 },
  source: 'Natural Earth v5.1.2, ne_10m_admin_0_countries',
  centre: [11, 0],
  width: 1920,
  height: 1080,
  margin: 24,
  regions: [
    { code: 'AF', match: 'AF', name: 'Africa' },
    { code: 'AS', match: 'AS', name: 'Asia' },
    // The computed place is in Belarus, as Russia up to the Urals belongs to it.
    { code: 'EU', match: 'EU', name: 'Europe', anchor: [19, 50] },
    { code: 'NA', match: 'NA', name: 'North America' },
    { code: 'OC', match: 'OC', name: 'Oceania' },
    { code: 'SA', match: 'SA', name: 'South America' },
  ],
};

const WESTERN_EUROPE: MapConfig = {
  id: 'western-europe',
  title: 'Western Europe',
  from: 'countries',
  projection: 'lambert-azimuthal-equal-area',
  land: 'others',
  place: { map: 'world', region: 'EU' },
  // 0.8 is what the budget allows. With 0.05, a corner left out is under 2 px high at 8 times the size.
  detail: { coarse: 0.8, fine: 0.05 },
  maxBytes: { index: 10_000, coarse: 200_000, fine: 420_000 },
  source: 'Natural Earth v5.1.2, ne_10m_admin_0_countries',
  centre: [4, 48.5],
  width: 1920,
  height: 1080,
  margin: 24,
  regions: [
    { code: 'PT', match: 'PRT', name: 'Portugal', mainPart: [-10, 36.5, -6, 42.5] },
    { code: 'ES', match: 'ESP', name: 'Spain', mainPart: [-10, 35.95, 4.6, 44] },
    { code: 'FR', match: 'FRA', name: 'France', mainPart: [-5.5, 41.2, 10, 51.3] },
    { code: 'IE', match: 'IRL', name: 'Ireland' },
    // The computed place is in the narrow north of England, where the name would be the smallest of all. This is the widest part.
    { code: 'GB', match: 'GBR', name: 'United Kingdom', mainPart: [-9, 49.5, 2, 61], anchor: [-1.7, 52.5], shownCode: 'UK' },
    { code: 'BE', match: 'BEL', name: 'Belgium' },
    { code: 'NL', match: 'NLD', name: 'Netherlands', mainPart: [3, 50.5, 7.5, 53.8] },
    { code: 'LU', match: 'LUX', name: 'Luxembourg', labelSide: 'below' },
    { code: 'DE', match: 'DEU', name: 'Germany' },
    { code: 'CH', match: 'CHE', name: 'Switzerland' },
    { code: 'AT', match: 'AUT', name: 'Austria' },
    { code: 'IT', match: 'ITA', name: 'Italy', mainPart: [6.4, 36.5, 18.8, 47.3] },
    { code: 'DK', match: 'DNK', name: 'Denmark', mainPart: [7.5, 54.4, 15.5, 58] },
  ],
};

/**
 * All of Europe, for a story that goes from its west to its east or north. Its countries are
 * smaller than on `western-europe`, which stays the better one for a story about the west. Russia,
 * Turkey, Kosovo and the smallest states are drawn as land and have no region.
 */
const EUROPE: MapConfig = {
  id: 'europe',
  title: 'Europe',
  from: 'countries',
  projection: 'lambert-azimuthal-equal-area',
  land: 'others',
  place: { map: 'world', region: 'EU' },
  detail: { coarse: 1, fine: 0.2 },
  maxBytes: { index: 26_000, coarse: 200_000, fine: 420_000 },
  source: 'Natural Earth v5.1.2, ne_10m_admin_0_countries',
  centre: [13, 53],
  width: 1920,
  height: 1080,
  // Crete and Norway stay clear of the edges, which fade where the map ends inside the view.
  margin: 60,
  regions: [
    ...WESTERN_EUROPE.regions,
    { code: 'IS', match: 'ISL', name: 'Iceland' },
    // The computed place is in the narrow middle. This is the widest part.
    { code: 'NO', match: 'NOR', name: 'Norway', mainPart: [4, 57.5, 32, 71.5], anchor: [8.9, 61] },
    { code: 'SE', match: 'SWE', name: 'Sweden' },
    { code: 'FI', match: 'FIN', name: 'Finland' },
    { code: 'EE', match: 'EST', name: 'Estonia' },
    { code: 'LV', match: 'LVA', name: 'Latvia' },
    { code: 'LT', match: 'LTU', name: 'Lithuania' },
    { code: 'PL', match: 'POL', name: 'Poland' },
    { code: 'CZ', match: 'CZE', name: 'Czechia' },
    { code: 'SK', match: 'SVK', name: 'Slovakia' },
    { code: 'HU', match: 'HUN', name: 'Hungary' },
    { code: 'RO', match: 'ROU', name: 'Romania' },
    { code: 'BG', match: 'BGR', name: 'Bulgaria' },
    { code: 'MD', match: 'MDA', name: 'Moldova' },
    { code: 'UA', match: 'UKR', name: 'Ukraine' },
    { code: 'BY', match: 'BLR', name: 'Belarus' },
    { code: 'SI', match: 'SVN', name: 'Slovenia' },
    { code: 'HR', match: 'HRV', name: 'Croatia' },
    { code: 'BA', match: 'BIH', name: 'Bosnia and Herzegovina' },
    { code: 'RS', match: 'SRB', name: 'Serbia' },
    { code: 'ME', match: 'MNE', name: 'Montenegro' },
    { code: 'MK', match: 'MKD', name: 'North Macedonia' },
    { code: 'AL', match: 'ALB', name: 'Albania' },
    { code: 'GR', match: 'GRC', name: 'Greece' },
    { code: 'CY', match: 'CYP', name: 'Cyprus', labelSide: 'below' },
    { code: 'MT', match: 'MLT', name: 'Malta', labelSide: 'below' },
  ],
};

/**
 * The 26 cantons, with the names of the data set `customers-by-canton`. The neighbours of
 * Switzerland are drawn by the map below. Only a name that would hide its canton stands
 * under it: where the canton next to it begins right there, a name under it would seem to
 * be that of the neighbour.
 */
const CH_CANTONS: MapConfig = {
  id: 'ch/cantons',
  title: 'Cantons of Switzerland',
  from: 'cantons',
  projection: 'lambert-azimuthal-equal-area',
  land: 'none',
  place: { map: 'western-europe', region: 'CH' },
  detail: { coarse: 0.8, fine: 0.05 },
  maxBytes: { index: 17_000, coarse: 200_000, fine: 420_000 },
  source: 'Natural Earth v5.1.2, ne_10m_admin_1_states_provinces',
  // That of `western-europe`, so Switzerland has the same outline on both maps, only larger.
  centre: WESTERN_EUROPE.centre,
  width: 1920,
  height: 1080,
  margin: 60,
  regions: [
    { code: 'ZH', match: 'CH-ZH', name: 'Zurich' },
    { code: 'BE', match: 'CH-BE', name: 'Bern' },
    { code: 'LU', match: 'CH-LU', name: 'Lucerne' },
    { code: 'UR', match: 'CH-UR', name: 'Uri' },
    { code: 'SZ', match: 'CH-SZ', name: 'Schwyz' },
    { code: 'OW', match: 'CH-OW', name: 'Obwalden' },
    { code: 'NW', match: 'CH-NW', name: 'Nidwalden' },
    { code: 'GL', match: 'CH-GL', name: 'Glarus' },
    { code: 'ZG', match: 'CH-ZG', name: 'Zug' },
    { code: 'FR', match: 'CH-FR', name: 'Fribourg' },
    // Solothurn has the shape of a hook. The computed place is in the bend, where the name would lie over two neighbours; this is its widest part.
    { code: 'SO', match: 'CH-SO', name: 'Solothurn', anchor: [7.694, 47.31] },
    { code: 'BS', match: 'CH-BS', name: 'Basel-Stadt', labelSide: 'below' },
    { code: 'BL', match: 'CH-BL', name: 'Basel-Landschaft' },
    { code: 'SH', match: 'CH-SH', name: 'Schaffhausen' },
    { code: 'AR', match: 'CH-AR', name: 'Appenzell Ausserrhoden', labelSide: 'below' },
    { code: 'AI', match: 'CH-AI', name: 'Appenzell Innerrhoden', labelSide: 'below' },
    { code: 'SG', match: 'CH-SG', name: 'St. Gallen' },
    { code: 'GR', match: 'CH-GR', name: 'Graubünden' },
    { code: 'AG', match: 'CH-AG', name: 'Aargau' },
    { code: 'TG', match: 'CH-TG', name: 'Thurgau' },
    { code: 'TI', match: 'CH-TI', name: 'Ticino' },
    { code: 'VD', match: 'CH-VD', name: 'Vaud' },
    { code: 'VS', match: 'CH-VS', name: 'Valais' },
    { code: 'NE', match: 'CH-NE', name: 'Neuchâtel' },
    { code: 'GE', match: 'CH-GE', name: 'Geneva' },
    { code: 'JU', match: 'CH-JU', name: 'Jura' },
  ],
};

/**
 * The 16 states of Germany, with the names of the data set `sales-by-state`. Like the cantons it
 * draws no neighbours. Berlin and Hamburg keep their name on them, though it reaches over the
 * border a little: under them begins another state, whose name it would seem to be.
 */
const DE_LAENDER: MapConfig = {
  id: 'de/laender',
  title: 'States of Germany',
  from: 'laender',
  projection: 'lambert-azimuthal-equal-area',
  land: 'none',
  place: { map: 'western-europe', region: 'DE' },
  detail: { coarse: 0.8, fine: 0.05 },
  maxBytes: { index: 12_000, coarse: 100_000, fine: 200_000 },
  source: 'Natural Earth v5.1.2, ne_10m_admin_1_states_provinces',
  // That of `western-europe`, so Germany has the same outline on both maps, only larger.
  centre: WESTERN_EUROPE.centre,
  width: 1920,
  height: 1080,
  margin: 60,
  // With the anchors set here, the names and figures of all 16 stand clear of each other. At the computed places, Brandenburg's would be on Berlin.
  regions: [
    { code: 'BW', match: 'DE-BW', name: 'Baden-Württemberg' },
    { code: 'BY', match: 'DE-BY', name: 'Bavaria' },
    { code: 'BE', match: 'DE-BE', name: 'Berlin' },
    { code: 'BB', match: 'DE-BB', name: 'Brandenburg', anchor: [12.6, 52.85] },
    { code: 'HB', match: 'DE-HB', name: 'Bremen', labelSide: 'below' },
    { code: 'HH', match: 'DE-HH', name: 'Hamburg' },
    { code: 'HE', match: 'DE-HE', name: 'Hesse' },
    { code: 'MV', match: 'DE-MV', name: 'Mecklenburg-Western Pomerania' },
    { code: 'NI', match: 'DE-NI', name: 'Lower Saxony', anchor: [9.97, 52.36] },
    { code: 'NW', match: 'DE-NW', name: 'North Rhine-Westphalia', anchor: [7.56, 51.38] },
    { code: 'RP', match: 'DE-RP', name: 'Rhineland-Palatinate', anchor: [7.22, 50.12] },
    { code: 'SL', match: 'DE-SL', name: 'Saarland' },
    { code: 'SN', match: 'DE-SN', name: 'Saxony' },
    { code: 'ST', match: 'DE-ST', name: 'Saxony-Anhalt', anchor: [11.91, 51.75] },
    { code: 'SH', match: 'DE-SH', name: 'Schleswig-Holstein', anchor: [9.73, 54.32] },
    { code: 'TH', match: 'DE-TH', name: 'Thuringia' },
  ],
};

/** A map comes after the one it has its `place` on. */
export const MAP_CONFIGS: readonly MapConfig[] = [WORLD, WESTERN_EUROPE, EUROPE, CH_CANTONS, DE_LAENDER];
