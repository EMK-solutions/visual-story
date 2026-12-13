import { describe, expect, it } from 'vitest';
import { getDataSet, naturalBreaks, resolveScale, roundLimit, scaleStep, type ScaleSteps } from '../index';

const REVENUE = (getDataSet('sales-by-country')?.rows ?? []).map((row) => row['revenue'] as number | null);

/** Lists with at least five different values: equal ones, negative ones, decimals, large and lopsided ones. */
const LISTS: readonly number[][] = [
  [1, 2, 3, 4, 5],
  [5, 4, 3, 2, 1, 1, 1, 1],
  [0, 10, 20, 30, 40, 50],
  [-5, -3, -1, 0, 2, 4],
  [-100, -99, -98, -97, -96],
  [-0.4, -0.2, 0.1, 0.2, 0.4],
  [0.01, 0.02, 0.03, 0.04, 0.05],
  [1.5, 1.6, 1.7, 1.8, 1.9, 1.9],
  [99.99, 100, 100.01, 100.02, 100.03],
  [1, 1, 1, 1, 2, 3, 4, 1000000],
  [1, 10, 100, 1000, 10000, 100000],
  [12400000, 8100000, 560000, 3200000, 90000],
  [0.0001, 0.5, 30, 2000, 7],
  [6, 6, 6, 7, 7, 8, 9, 10],
  [-2.4, 1.5, 3.2, 3.9, 4.1, 4.8, 5.9, 6.4, 7.3, 8.2, 9.7, 38],
  [13.4, 14.1, 15.8, 16.2, 17.1, 17.6, 18, 18.2, 19.6, 20.3, 21.9, 27.5],
  [2019, 2020, 2021, 2022, 2023, 2024],
  [0, 0, 0, 0, 1, 2, 3, 4],
  [3, 14, 15, 92, 65, 35, 89, 79, 32, 38],
  [1e-9, 2e-9, 3e-9, 4e-9, 1],
];

describe('the limits of a colour scale', () => {
  it('lie in the natural gaps of the revenue data, rounded', () => {
    expect(naturalBreaks(REVENUE.filter((value) => value !== null), 4)).toEqual([[6, 41, 45, 52], [74, 88, 121], [176, 187, 214], [368, 412]]);
    expect(resolveScale(REVENUE)).toEqual({ min: 6, max: 412, breaks: [60, 150, 300] });
    expect(resolveScale(REVENUE, { steps: 3, tone: 'accent' })).toEqual({ min: 6, max: 412, breaks: [100, 300], tone: 'accent' });
    expect(resolveScale(REVENUE, { steps: 5 })).toEqual({ min: 6, max: 412, breaks: [20, 80, 150, 300] });
  });

  it.each(LISTS.map((list) => [list]))('use every step, for %j', (list) => {
    for (const steps of [3, 4, 5] satisfies ScaleSteps[]) {
      const scale = resolveScale(list, { steps });
      expect(new Set(list.map((value) => scaleStep(scale, value))).size).toBe(steps);
      expect(scale.breaks).toEqual([...scale.breaks].sort((a, b) => a - b));
    }
  });

  it('keep equal values together and take the first split on a tie', () => {
    expect(naturalBreaks([2, 1, 1, 1, 3], 3)).toEqual([[1, 1, 1], [2], [3]]);
    expect(naturalBreaks([1, 2, 3, 4], 3)).toEqual([[1], [2], [3, 4]]);
  });

  it('are the roundest number above one group and up to the next', () => {
    expect(roundLimit(52, 74)).toBe(60);
    expect(roundLimit(121, 176)).toBe(150);
    expect(roundLimit(214, 368)).toBe(300);
    expect(roundLimit(0.2, 0.4)).toBe(0.4);
    expect(roundLimit(-3, 2)).toBe(0);
    expect(roundLimit(-212, -187)).toBe(-200);
    expect(roundLimit(99.99, 100.01)).toBe(100);
  });

  it('can be your own', () => {
    expect(resolveScale(REVENUE, { breaks: [50, 100] })).toEqual({ min: 6, max: 412, breaks: [50, 100] });
    expect(() => resolveScale(REVENUE, { breaks: [50, 100], steps: 3 })).toThrow('"steps" or "breaks", not both');
  });

  it('need enough different values', () => {
    expect(resolveScale([1, 5, 9, 9]).breaks).toHaveLength(2);
    expect(() => resolveScale([4, 4, 7, null])).toThrow('at least 3 different values, not 2; light the regions without values');
    expect(() => resolveScale([null, null])).toThrow('not 0');
    expect(() => resolveScale([1, 2, 3], { steps: 4 })).toThrow('4 steps needs 4 different values, not 3');
  });
});

describe('the step of a value', () => {
  it('starts at 1, and a value on a limit belongs to the higher step', () => {
    const scale = { breaks: [60, 150, 300] };
    expect([6, 59.9, 60, 149, 150, 300, 412].map((value) => scaleStep(scale, value))).toEqual([1, 1, 2, 2, 3, 4, 4]);
  });
});
