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

/** The step of a value, from 1. A value on a limit belongs to the higher step. */
export function scaleStep({ breaks }: Pick<ColorScale, 'breaks'>, value: number): number {
  return 1 + breaks.filter((limit) => value >= limit).length;
}
