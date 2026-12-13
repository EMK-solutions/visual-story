/**
 * Colours of maps. The stage has one look today, dark; a light one would extend
 * `MAP_COLORS` and nothing else.
 */
export const MAP_COLORS = { land: '#2b374a', border: '#0b1220', noData: '#94a3b8' } as const;

/** A country in focus: the `highlight` of the others, the `dim` of the map and the opacity of the others' names. */
export const MAP_FOCUS = { steppedBack: 0.35, dim: 0.55, labelOpacity: 0.5 } as const;

type Rgb = readonly [number, number, number];

function channels(hex: string): Rgb {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) throw new Error(`"${hex}" is not a colour like #2b374a`);
  return [1, 2, 3].map((index) => parseInt(match[index] as string, 16)) as unknown as Rgb;
}

const toHex = (rgb: readonly number[]): string => `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;

/**
 * The fill of a region whose own colour is `color`: quiet land, as faint as the dimmed
 * map, with the colour laid over it as strongly as it is highlighted. So a region that
 * steps back moves towards the dimmed map and never looks brighter than the land around it.
 */
export function regionFill(color: string, highlight: number, dim: number): { color: string; opacity: number } {
  const land = (1 - highlight) * (1 - dim);
  const opacity = highlight + land;
  if (opacity <= 0) return { color: MAP_COLORS.land, opacity: 0 };
  const own = channels(color);
  return { color: toHex(channels(MAP_COLORS.land).map((quiet, index) => (highlight * (own[index] as number) + land * quiet) / opacity)), opacity };
}

/** How light a colour looks, 0 (black) to 1 (white), as WCAG defines it. */
export function relativeLuminance(hex: string): number {
  const [red, green, blue] = channels(hex).map((channel) => {
    const share = channel / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
