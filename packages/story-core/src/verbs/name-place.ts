import type { Box } from './arrange';

/**
 * Where the name of a country goes when a marker of that country, or its label, stands on
 * the usual place of the name: the nearest place on the land that is free.
 */

/** A line of a label around the middle of the labels. */
export interface LabelLine {
  /** From the middle of the labels to the top of its letters, and to their bottom. */
  top: number;
  bottom: number;
  /** Of the words, which have to stay on the land. */
  words: number;
  /** Of the box, which has air beside the words and has to stay clear of the markers. */
  box: number;
}

export interface FreePlaceQuery {
  /** The usual place of the middle of the labels. */
  from: { x: number; y: number };
  lines: readonly LabelLine[];
  /** What is in the way. */
  taken: readonly Box[];
  /** Space between the letters and what is in the way. */
  gap: number;
  /** The country, and its land in strips of one height from top to bottom: left and right end, in thousandths of its width. */
  box: Box;
  land: ReadonlyArray<readonly [number, number]>;
}

interface Span {
  from: number;
  to: number;
}

const PARTS = 1000;
/** Heights are tried in steps of this share of the height of the country. At half the view that is about 4 px. */
const STEP = 1 / 128;

const boxAt = ({ top, bottom, box }: LabelLine, at: { x: number; y: number }): Box => ({ x: at.x - box / 2, y: at.y + top, width: box, height: bottom - top });
/** What is left of rounding when two boxes stand exactly a gap apart. */
const ROUNDING = 1e-6;
const isNear = (a: Box, b: Box, gap: number): boolean => {
  const space = gap - ROUNDING;
  return a.x < b.x + b.width + space && b.x - space < a.x + a.width && a.y < b.y + b.height + space && b.y - space < a.y + a.height;
};

/** Whether the labels stand on something at a place. */
export function isTaken({ lines, taken, gap }: Pick<FreePlaceQuery, 'lines' | 'taken' | 'gap'>, at: { x: number; y: number }): boolean {
  return lines.some((line) => taken.some((each) => isNear(boxAt(line, at), each, gap)));
}

/** Where the middle of the labels may be, so that the words of every line lie on the land. */
function onLand({ lines, box, land }: FreePlaceQuery, y: number): Span | undefined {
  const strip = box.height / land.length;
  return lines.reduce<Span | undefined>(
    (span, { top, bottom, words }) => {
      const [first, last] = [Math.floor((y + top - box.y) / strip), Math.ceil((y + bottom - box.y) / strip) - 1];
      if (!span || first < 0 || last >= land.length) return undefined;
      const strips = land.slice(first, last + 1);
      const left = box.x + (Math.max(...strips.map(([start]) => start)) / PARTS) * box.width + words / 2;
      const right = box.x + (Math.min(...strips.map(([, end]) => end)) / PARTS) * box.width - words / 2;
      const next = { from: Math.max(span.from, left), to: Math.min(span.to, right) };
      return next.from <= next.to ? next : undefined;
    },
    { from: -Infinity, to: Infinity },
  );
}

/** The free place at one height that is nearest to the usual one, from left to right. */
function freeAt(query: FreePlaceQuery, y: number): { x: number; y: number } | undefined {
  const span = onLand(query, y);
  if (!span) return undefined;
  const within = (x: number): number => Math.min(span.to, Math.max(span.from, x));
  const beside = query.taken.flatMap((each) => query.lines.flatMap(({ box }) => [each.x - query.gap - box / 2, each.x + each.width + query.gap + box / 2]));
  return [query.from.x, ...beside]
    .map((x) => ({ x: within(x), y }))
    .filter((at) => !isTaken(query, at))
    .reduce<{ x: number; y: number } | undefined>((best, at) => (best && Math.abs(best.x - query.from.x) <= Math.abs(at.x - query.from.x) ? best : at), undefined);
}

/** The free place on the land that is nearest to the usual one, also when that is free. Undefined when there is none. */
export function freePlace(query: FreePlaceQuery): { x: number; y: number } | undefined {
  const { from, box } = query;
  const step = box.height * STEP;
  const steps = Math.ceil(box.height / step);
  const heights = [from.y, ...Array.from({ length: steps }, (_, index) => [from.y - (index + 1) * step, from.y + (index + 1) * step]).flat()];
  const away = (at: { x: number; y: number }): number => Math.hypot(at.x - from.x, at.y - from.y);
  return heights.reduce<{ x: number; y: number } | undefined>((best, y) => {
    if (best && Math.abs(y - from.y) >= away(best)) return best;
    const at = freeAt(query, y);
    return at && (!best || away(at) < away(best)) ? at : best;
  }, undefined);
}
