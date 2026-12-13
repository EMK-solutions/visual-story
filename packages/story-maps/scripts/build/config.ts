/** `[west, south, east, north]` in degrees. */
export type DegreeBox = [number, number, number, number];
/** `[longitude, latitude]` in degrees. */
export type LonLat = [number, number];

export interface RegionConfig {
  /** ISO 3166-1 alpha-2. */
  code: string;
  /** Matched with the property `ADM0_A3` (`ISO_A2` is missing for some countries in the source). */
  adm0: string;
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

export interface MapConfig {
  id: string;
  title: string;
  /** Version and file, written into the index. */
  source: string;
  /** Text that must be shown on the map. */
  attribution?: string;
  centre: LonLat;
  width: number;
  height: number;
  margin: number;
  regions: RegionConfig[];
}

/** The file of `sources.json` that the maps are built from. */
export const COUNTRIES_FILE = 'ne_10m_admin_0_countries.geojson';

/** Over a budget: raise `MIN_TRIANGLE_AREA`, not the budget. */
export const MAX_OUTLINE_BYTES = 200_000;
/** The fine outlines, which only stories that go close to a country load. Over it: raise `MIN_FINE_TRIANGLE_AREA`. */
export const MAX_FINE_BYTES = 420_000;
export const MAX_INDEX_BYTES = 10_000;

const WESTERN_EUROPE: MapConfig = {
  id: 'western-europe',
  title: 'Western Europe',
  source: 'Natural Earth v5.1.2, ne_10m_admin_0_countries',
  centre: [4, 48.5],
  width: 1920,
  height: 1080,
  margin: 24,
  regions: [
    { code: 'PT', adm0: 'PRT', name: 'Portugal', mainPart: [-10, 36.5, -6, 42.5] },
    { code: 'ES', adm0: 'ESP', name: 'Spain', mainPart: [-10, 35.95, 4.6, 44] },
    { code: 'FR', adm0: 'FRA', name: 'France', mainPart: [-5.5, 41.2, 10, 51.3] },
    { code: 'IE', adm0: 'IRL', name: 'Ireland' },
    // The computed place is in the narrow north of England, where the name would be the smallest of all. This is the widest part.
    { code: 'GB', adm0: 'GBR', name: 'United Kingdom', mainPart: [-9, 49.5, 2, 61], anchor: [-1.7, 52.5], shownCode: 'UK' },
    { code: 'BE', adm0: 'BEL', name: 'Belgium' },
    { code: 'NL', adm0: 'NLD', name: 'Netherlands', mainPart: [3, 50.5, 7.5, 53.8] },
    { code: 'LU', adm0: 'LUX', name: 'Luxembourg', labelSide: 'below' },
    { code: 'DE', adm0: 'DEU', name: 'Germany' },
    { code: 'CH', adm0: 'CHE', name: 'Switzerland' },
    { code: 'AT', adm0: 'AUT', name: 'Austria' },
    { code: 'IT', adm0: 'ITA', name: 'Italy', mainPart: [6.4, 36.5, 18.8, 47.3] },
    { code: 'DK', adm0: 'DNK', name: 'Denmark', mainPart: [7.5, 54.4, 15.5, 58] },
  ],
};

export const MAP_CONFIGS: readonly MapConfig[] = [WESTERN_EUROPE];
