import type { MapRegionFlag } from '../types';
import { getMap, splitRegionRef } from './index';

/**
 * Flags that fill the outline of a country: from the start, or when the story goes close to it
 * or takes it off its map. Drawn from bands and crosses, so nothing is loaded.
 */
export interface Flag {
  /** The size of the drawing that the shapes are made for. */
  width: number;
  height: number;
  /** `stretch`: the bands divide the country as they divide the flag. `center`: a figure in the middle keeps its shape, and `ground` fills the rest. */
  fit: 'stretch' | 'center';
  ground: string;
  /** SVG path data over the ground, from the lowest. */
  shapes: ReadonlyArray<{ path: string; color: string }>;
}

const rect = (x: number, y: number, width: number, height: number): string => `M${x} ${y}h${width}v${height}h${-width}z`;

type Band = readonly [color: string, share: number];

/** Bands side by side or under each other. The first is the ground, so no gap opens between two. */
function bands(direction: 'across' | 'down', parts: readonly Band[]): Flag {
  const whole = parts.reduce((sum, [, share]) => sum + share, 0);
  const starts = parts.map((_, index) => parts.slice(0, index).reduce((sum, [, share]) => sum + share, 0));
  const shapes = parts.slice(1).map(([color], index) => {
    const start = starts[index + 1] as number;
    return { color, path: direction === 'across' ? rect(start, 0, whole - start, 1) : rect(0, start, 1, whole - start) };
  });
  return { width: direction === 'across' ? whole : 1, height: direction === 'across' ? 1 : whole, fit: 'stretch', ground: (parts[0] as Band)[0], shapes };
}

const thirds = (direction: 'across' | 'down', colors: readonly [string, string, string]): Flag => bands(direction, colors.map((color): Band => [color, 1]));

const WHITE = '#ffffff';
const UNION = { blue: '#012169', red: '#c8102e' };

/** Maps whose regions are countries. On another one the same letters stand for something else: FR is also the canton of Fribourg. */
const COUNTRY_MAPS: readonly string[] = ['western-europe', 'europe'];

/** By country code. Countries whose flag has a coat of arms or a fine figure, such as Portugal, have none: without it, it would not be their flag. */
const FLAGS: Readonly<Record<string, Flag>> = {
  AT: thirds('down', ['#c8102e', WHITE, '#c8102e']),
  BE: thirds('across', ['#000000', '#fdda24', '#ef3340']),
  // In the middle of the country from west to east. A little above the middle and of this size, as a notch in the south would else cut off the lower arm.
  CH: { width: 41.45, height: 41.45, fit: 'center', ground: '#da291c', shapes: [{ color: WHITE, path: `${rect(17.725, 7.35, 6, 20)}${rect(10.725, 14.35, 20, 6)}` }] },
  DE: thirds('down', ['#000000', '#dd0000', '#ffcc00']),
  DK: { width: 37, height: 28, fit: 'stretch', ground: '#c8102e', shapes: [{ color: WHITE, path: `${rect(12, 0, 4, 28)}${rect(0, 12, 37, 4)}` }] },
  // The civil flag, which has no coat of arms.
  ES: bands('down', [['#aa151b', 1], ['#f1bf00', 2], ['#aa151b', 1]]),
  FR: thirds('across', ['#000091', WHITE, '#e1000f']),
  GB: {
    width: 60,
    height: 30,
    fit: 'stretch',
    ground: UNION.blue,
    shapes: [
      { color: WHITE, path: 'M-1.342 2.683L58.658 32.683L61.342 27.317L1.342 -2.683ZM1.342 32.683L61.342 2.683L58.658 -2.683L-1.342 27.317Z' },
      { color: UNION.red, path: 'M0 0L30 15L29.106 16.789L-0.894 1.789ZM60 30L30 15L30.894 13.211L60.894 28.211ZM0 30L30 15L30.894 16.789L0.894 31.789ZM60 0L30 15L29.106 13.211L59.106 -1.789Z' },
      { color: WHITE, path: `${rect(25, 0, 10, 30)}${rect(0, 10, 60, 10)}` },
      { color: UNION.red, path: `${rect(27, 0, 6, 30)}${rect(0, 12, 60, 6)}` },
    ],
  },
  BG: thirds('down', [WHITE, '#00966e', '#d62612']),
  CZ: { width: 3, height: 2, fit: 'stretch', ground: WHITE, shapes: [{ color: '#d7141a', path: rect(0, 1, 3, 1) }, { color: '#11457e', path: 'M0 0L1.5 1L0 2z' }] },
  EE: thirds('down', ['#0072ce', '#000000', WHITE]),
  FI: { width: 18, height: 11, fit: 'stretch', ground: WHITE, shapes: [{ color: '#002f6c', path: `${rect(5, 0, 3, 11)}${rect(0, 4, 18, 3)}` }] },
  HU: thirds('down', ['#ce2939', WHITE, '#477050']),
  IS: { width: 25, height: 18, fit: 'stretch', ground: '#02529c', shapes: [{ color: WHITE, path: `${rect(7, 0, 4, 18)}${rect(0, 7, 25, 4)}` }, { color: '#dc1e35', path: `${rect(8, 0, 2, 18)}${rect(0, 8, 25, 2)}` }] },
  LT: thirds('down', ['#ffb81c', '#046a38', '#be3a34']),
  LV: bands('down', [['#9d2235', 2], [WHITE, 1], ['#9d2235', 2]]),
  NO: { width: 22, height: 16, fit: 'stretch', ground: '#ba0c2f', shapes: [{ color: WHITE, path: `${rect(6, 0, 4, 16)}${rect(0, 6, 22, 4)}` }, { color: '#00205b', path: `${rect(7, 0, 2, 16)}${rect(0, 7, 22, 2)}` }] },
  PL: bands('down', [[WHITE, 1], ['#dc143c', 1]]),
  RO: thirds('across', ['#002b7f', '#fcd116', '#ce1126']),
  SE: { width: 16, height: 10, fit: 'stretch', ground: '#006aa7', shapes: [{ color: '#fecc02', path: `${rect(5, 0, 2, 10)}${rect(0, 4, 16, 2)}` }] },
  UA: bands('down', [['#0057b7', 1], ['#ffd700', 1]]),
  IE: thirds('across', ['#169b62', WHITE, '#ff883e']),
  IT: thirds('across', ['#008c45', '#f4f5f0', '#cd212a']),
  LU: thirds('down', ['#ed2939', WHITE, '#00a1de']),
  NL: thirds('down', ['#ae1c28', WHITE, '#21468b']),
};

/** The flag of a region, such as `western-europe/FR`. Undefined for one that has none here. */
export function getFlag(region: string): Flag | undefined {
  const { mapId, code } = splitRegionRef(region) ?? {};
  return mapId !== undefined && code !== undefined && COUNTRY_MAPS.includes(mapId) ? FLAGS[code] : undefined;
}

/** The regions of a map that have a flag. */
const flagged = (mapId: string): string[] => (COUNTRY_MAPS.includes(mapId) ? (getMap(mapId)?.regions ?? []).flatMap(({ code }) => (FLAGS[code] ? [`"${mapId}/${code}"`] : [])) : []);

interface FlagWish {
  region: string;
  flag?: MapRegionFlag;
  photo?: string;
  value?: number | null;
}

/** What is wrong with the flag a region asks for. Undefined when it asks for none. */
export function flagIssue({ region, flag, photo, value }: FlagWish): string | undefined {
  if (flag === undefined) return undefined;
  if (photo !== undefined) return 'it has a "flag" and a "photo", and both would fill it; leave one of them out';
  if (!getFlag(region)) {
    const others = flagged(splitRegionRef(region)?.mapId ?? '');
    return `there is no flag for "${region}"; ${others.length > 0 ? `there is one for ${others.join(', ')}` : `only countries have one, on the maps ${COUNTRY_MAPS.map((each) => `"${each}"`).join(' and ')}`}`;
  }
  return flag === true && value !== undefined ? 'its "flag" would hide the colour of its "value"; use "flag": "close", which shows the flag in a zoom and in a corner' : undefined;
}
