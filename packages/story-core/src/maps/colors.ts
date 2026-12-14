/** The two greys of a map on a dark and on a light stage, for the default `neutral`; `mapColors` gives them the tint of the theme. */
export const MAP_COLORS = {
  dark: { land: '#2b374a', noData: '#94a3b8' },
  light: { land: '#cbd5e1', noData: '#a3afc0' },
} as const;

/** A country in focus: the `highlight` of the others, the `dim` of the map and the opacity of the others' names. */
export const MAP_FOCUS = { steppedBack: 0.35, dim: 0.55, labelOpacity: 0.5 } as const;

/**
 * The `dim` of the map when the camera is close to a country, by what `others` says in the
 * zoom: `clear` for neighbours with clear contours, as on the whole map, `dim` for a country that stays in the middle and is talked about, with its neighbours
 * around it, `faint` with less of them, and `fade` for one that leaves the map next. The other
 * countries of the story are quiet then and look like the land, so they need no value.
 */
export const MAP_CLOSE = { clear: 0, dim: 0.7, faint: 0.8, fade: 0.92 } as const;
export type MapCloseLevel = keyof typeof MAP_CLOSE;

type Rgb = readonly [number, number, number];

function channels(hex: string): Rgb {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) throw new Error(`"${hex}" is not a colour like #2b374a`);
  return [1, 2, 3].map((index) => parseInt(match[index] as string, 16)) as unknown as Rgb;
}

const toHex = (rgb: readonly number[]): string => `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;

/** A colour on the way from one to another, in sRGB: `share` 0 is `from`, 1 is `to`. */
export function mixColors(from: string, to: string, share: number): string {
  const end = channels(to);
  return toHex(channels(from).map((start, index) => start + ((end[index] as number) - start) * share));
}

/**
 * The fill of a region whose own colour is `color`: quiet land, as faint as the dimmed
 * map, with the colour laid over it as strongly as it is highlighted. So a region that
 * steps back moves towards the dimmed map and never looks brighter than the land around it.
 */
export function regionFill(color: string, highlight: number, dim: number, quietLand: string): { color: string; opacity: number } {
  const land = (1 - highlight) * (1 - dim);
  const opacity = highlight + land;
  if (opacity <= 0) return { color: quietLand, opacity: 0 };
  const own = channels(color);
  return { color: toHex(channels(quietLand).map((quiet, index) => (highlight * (own[index] as number) + land * quiet) / opacity)), opacity };
}

/** How much black the sides of a raised country have, over the colour of its top. Less on a light stage, where black looks heavy. */
const WALL_BLACK = { dark: 0.45, light: 0.3 } as const;
/** Strength of the black shadow that raised countries throw on the map. */
export const RAISE_SHADOW = { dark: 0.28, light: 0.16 } as const;

/** The sides of a raised country, by the colour of its top. */
export const wallColor = (color: string, stage: keyof typeof WALL_BLACK): string => mixColors(color, '#000000', WALL_BLACK[stage]);

/** Steps of a colour scale in OKLab: lightness and strength of the first and the last step. */
const STEPS = {
  dark: { lightness: [0.86, 0.54], chroma: [0.4, 1] },
  light: { lightness: [0.79, 0.54], chroma: [0.5, 1] },
} as const;
/** A colour that the screen cannot show loses this much of its strength at a time until it can. */
const CHROMA_CUT = 0.97;

/**
 * The colours of a scale, light to dark, in the hue of `base`. Their lightness goes down
 * in even steps, so they can be told apart for every base colour, and also in greyscale.
 */
export function scaleColors(base: string, steps: number, look: keyof typeof STEPS = 'dark'): string[] {
  const [, a, b] = toOklab(channels(base));
  const { lightness, chroma } = STEPS[look];
  const along = ([from, to]: readonly [number, number], share: number): number => from + (to - from) * share;
  return Array.from({ length: steps }, (_, index) => {
    const share = steps === 1 ? 1 : index / (steps - 1);
    const strength = along(chroma, share);
    return toHex(inGamut(along(lightness, share), a * strength, b * strength));
  });
}

/**
 * A grey made for the theme colour `from`, in the tint of `to`: as light as before, its hue
 * turned and its strength changed as between the two. So a neutral grey theme has neutral land.
 */
export function retint(hex: string, from: string, to: string): string {
  const [lightness, a, b] = toOklab(channels(hex));
  const [, fromA, fromB] = toOklab(channels(from));
  const [, toA, toB] = toOklab(channels(to));
  const size = fromA ** 2 + fromB ** 2;
  const [along, across] = [(toA * fromA + toB * fromB) / size, (toB * fromA - toA * fromB) / size];
  return toHex(inGamut(lightness, a * along - b * across, a * across + b * along));
}

/** The colour as sRGB channels, 0 to 255, as strong as sRGB can show it. Grey always fits, so this ends. */
function inGamut(lightness: number, a: number, b: number): number[] {
  const rgb = fromOklab(lightness, a, b);
  const fits = rgb.every((channel) => channel >= -1e-6 && channel <= 1 + 1e-6);
  return fits ? rgb.map((channel) => Math.min(255, Math.max(0, gamma(channel) * 255))) : inGamut(lightness, a * CHROMA_CUT, b * CHROMA_CUT);
}

const linear = (share: number): number => (share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4);
const gamma = (light: number): number => (light <= 0.0031308 ? 12.92 * light : 1.055 * light ** (1 / 2.4) - 0.055);

/** sRGB to OKLab (Björn Ottosson, https://bottosson.github.io/posts/oklab/). */
function toOklab(rgb: Rgb): Rgb {
  const [red, green, blue] = rgb.map((channel) => linear(channel / 255)) as unknown as Rgb;
  const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** OKLab to linear light, 0 to 1 per channel; outside that range the screen cannot show it. */
function fromOklab(lightness: number, a: number, b: number): Rgb {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}

/** How light a colour looks, 0 (black) to 1 (white), as WCAG defines it. */
export function relativeLuminance(hex: string): number {
  const [red, green, blue] = channels(hex).map((channel) => linear(channel / 255)) as unknown as Rgb;
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
