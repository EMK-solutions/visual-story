import type { ColorScale, ToneRole } from '../types';

/** How many colours an audience can still tell apart, and how few make a scale. */
export type ScaleSteps = 3 | 4 | 5;

export interface ScaleWish {
  /** Omitted: 4, or 3 when there are only three different values. */
  steps?: ScaleSteps;
  /** Your own lower limits of the steps from the second on, instead of the ones found in the data. */
  breaks?: number[];
  tone?: ToneRole;
}

const DEFAULT_STEPS = 4;
const FEWEST_STEPS = 3;

const distinct = (values: readonly number[]): number[] => [...new Set(values)].sort((a, b) => a - b);

/**
 * The values, sorted and split into groups with the least spread inside them (Jenks
 * natural breaks). Exact, by trying every end of the first group and the best split of
 * the rest. Equal values stay together. On a tie, the split with the smallest first groups.
 */
export function naturalBreaks(values: readonly number[], steps: number): number[][] {
  const sorted = [...values].sort((a, b) => a - b);
  const different = distinct(sorted);
  if (steps < 1 || steps > different.length) throw new Error(`cannot split ${different.length} different values into ${steps} groups`);
  const spread = (from: number, to: number): number => {
    const group = sorted.filter((value) => value >= (different[from] as number) && value <= (different[to - 1] as number));
    const mean = group.reduce((sum, value) => sum + value / group.length, 0);
    return group.reduce((sum, value) => sum + (value - mean) ** 2, 0);
  };
  interface Split {
    cost: number;
    /** Index of the first different value after each group. */
    ends: number[];
  }
  // best[i]: the split of the different values from i on, for the number of groups reached so far.
  let best: Array<Split | undefined> = different.map((_, from) => ({ cost: spread(from, different.length), ends: [different.length] }));
  for (let groups = 2; groups <= steps; groups += 1) {
    const rest = best;
    best = different.map((_, from) =>
      different.slice(from + 1).reduce<Split | undefined>((found, _value, offset) => {
        const end = from + 1 + offset;
        const tail = rest[end];
        if (!tail) return found;
        const cost = spread(from, end) + tail.cost;
        return !found || cost < found.cost ? { cost, ends: [end, ...tail.ends] } : found;
      }, undefined),
    );
  }
  const ends = best[0]?.ends ?? [];
  return ends.map((end, group) => sorted.filter((value) => value >= (different[ends[group - 1] ?? 0] as number) && value <= (different[end - 1] as number)));
}

/** Round numbers are multiples of these, times a power of ten. */
const ROUND_DIGITS = [5, 2, 1];
/** More decimals than a number holds. */
const SMALLEST_POWER = -300;

/** The roundest number above `below` and up to `above`; of several, the one nearest the middle. */
export function roundLimit(below: number, above: number): number {
  if (!(below < above)) throw new Error(`no limit fits between ${below} and ${above}`);
  const middle = below / 2 + above / 2;
  const largest = Math.ceil(Math.log10(Math.max(Math.abs(below), Math.abs(above)))) + 1;
  for (let power = largest; power > SMALLEST_POWER; power -= 1) {
    for (const digit of ROUND_DIGITS) {
      const size = Number(`${digit}e${power}`);
      const first = Math.floor(below / size);
      const last = Math.ceil(above / size);
      // A step size that fits often was preceded by a larger one that fits, so there are only a few to try.
      const found = Array.from({ length: last - first + 1 }, (_, index) => Number(`${(first + index) * digit}e${power}`))
        .filter((value) => value > below && value <= above)
        .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
      if (found[0] !== undefined) return found[0];
    }
  }
  return above;
}

/** The colour scale for some values: the author's limits, or rounded ones in the natural gaps of the data. `null` (no data) is left out. */
export function resolveScale(values: readonly (number | null)[], wish: ScaleWish = {}): ColorScale {
  const known = values.filter((value) => value !== null);
  const different = distinct(known);
  const [min, max] = [different[0], different.at(-1)];
  if (min === undefined || max === undefined || different.length < FEWEST_STEPS) {
    throw new Error(`a colour scale needs at least ${FEWEST_STEPS} different values, not ${different.length}; light the regions without values instead`);
  }
  const tone = wish.tone ? { tone: wish.tone } : {};
  if (wish.breaks) {
    if (wish.steps !== undefined) throw new Error('a colour scale takes "steps" or "breaks", not both');
    return { min, max, breaks: [...wish.breaks], ...tone };
  }
  const steps = wish.steps ?? Math.min(DEFAULT_STEPS, different.length);
  if (steps > different.length) throw new Error(`a colour scale of ${steps} steps needs ${steps} different values, not ${different.length}`);
  const groups = naturalBreaks(known, steps);
  const breaks = groups.slice(1).map((group, index) => roundLimit(groups[index]!.at(-1)!, group[0]!));
  return { min, max, breaks, ...tone };
}

/** A difference this small, as a share of the number itself, is left over from calculating (0.1 + 0.2). */
const NOISE = 1e-12;
/** The lowest and highest value are the author's data, which may be long. They are rounded to this, unless two numbers would read the same. */
const MOST_END_DECIMALS = 3;
/** As many as a legend may have (`decimals`). */
const MOST_DECIMALS = 6;

/** A number with so many decimals; never a negative zero. */
export const roundTo = (value: number, decimals: number): number => Number(value.toFixed(decimals)) + 0;
const isSame = (one: number, other: number): boolean => Math.abs(one - other) <= NOISE * Math.max(Math.abs(one), Math.abs(other));

/** The numbers at the edges of the steps: the lowest value, the limits, the highest value. */
export const scaleEdges = ({ min, max, breaks }: ColorScale): number[] => [min, ...breaks, max];

/** Two different numbers at the edges of the steps that are written the same. */
function twins(scale: ColorScale, decimals: number): [number, number] | undefined {
  const edges = scaleEdges(scale);
  return edges.slice(1).flatMap((value, index): Array<[number, number]> => {
    const before = edges[index] as number;
    return !isSame(before, value) && roundTo(before, decimals) === roundTo(value, decimals) ? [[before, value]] : [];
  })[0];
}

/** How many decimals the numbers of a scale need: every limit as it is, and no two the same. At most 6; `decimalsIssue` says when that is too few. */
export function scaleDecimals(scale: ColorScale): number {
  const needed = (value: number, most: number): number => {
    for (let decimals = 0; decimals < most; decimals += 1) if (isSame(roundTo(value, decimals), value)) return decimals;
    return most;
  };
  let decimals = Math.max(...scale.breaks.map((limit) => needed(limit, MOST_DECIMALS)), needed(scale.min, MOST_END_DECIMALS), needed(scale.max, MOST_END_DECIMALS));
  while (decimals < MOST_DECIMALS && twins(scale, decimals)) decimals += 1;
  return decimals;
}

/** What reads wrong with so many decimals: a limit as another number, or two numbers as the same. */
function misreading(scale: ColorScale, decimals: number): string | undefined {
  const written = (value: number): string => roundTo(value, decimals).toFixed(decimals);
  const wrong = scale.breaks.find((limit) => !isSame(roundTo(limit, decimals), limit));
  if (wrong !== undefined) return `the limit ${wrong} as ${written(wrong)}`;
  const same = twins(scale, decimals);
  return same && `both ${same[0]} and ${same[1]} as ${written(same[0])}`;
}

/** What is wrong with the numbers of a legend for this scale. `decimals`: the author's own; omitted, as many as needed. */
export function decimalsIssue(scale: ColorScale, decimals?: number): string | undefined {
  const needed = scaleDecimals(scale);
  const atBest = misreading(scale, needed);
  if (atBest) return `even with ${needed} decimals, the most there are, it writes ${atBest}; round the limits in the "breaks" of the scale, or give the values in another unit`;
  const issue = decimals === undefined ? undefined : misreading(scale, decimals);
  return issue && `"decimals": ${decimals} writes ${issue}; use ${needed}, or leave "decimals" out`;
}

/** The step of a value, from 1. A value on a limit belongs to the higher step. */
export function scaleStep({ breaks }: Pick<ColorScale, 'breaks'>, value: number): number {
  return 1 + breaks.filter((limit) => value >= limit).length;
}
