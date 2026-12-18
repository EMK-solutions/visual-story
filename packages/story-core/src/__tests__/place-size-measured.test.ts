import { describe, expect, it } from 'vitest';
import { ESTIMATE_MEASURING, measuredSize, type Measuring } from '../measure';
import type { Element } from '../types';
import { startStory } from '../verbs/builder';
import { itemSpec, smallestScale } from '../verbs/place-size';
import { measureStat, type StatContent } from '../verbs/stat-size';
import { perCharMeasurer } from './measurer-helpers';

const m: Measuring = { measurer: perCharMeasurer(0.5), font: 'inter' };

const TITLE = 'Deliveries arrive late on Mondays';
const stat: StatContent = { kind: 'stat', value: 12500, prefix: '$', label: 'Raised this year', sizedBy: 'box' };
const elements: Element[] = [
  { id: 'title', content: { kind: 'text', text: TITLE, style: 'title' } },
  { id: 'stat', content: stat },
];
const draft = () => startStory({ id: 'items', elements });

describe('itemSpec with a measuring', () => {
  it('measures a title text with the measurer', () => {
    expect(itemSpec(draft(), 'title', 'whole', 1, m).size.width).toBe(measuredSize(m, TITLE, 'title', 64).width);
    expect(itemSpec(draft(), 'title', 'whole', 1, m).size.width).not.toBe(itemSpec(draft(), 'title', 'whole', 1).size.width);
  });

  it('measures a stat with measureStat and the measurer', () => {
    expect(itemSpec(draft(), 'stat', 'whole', 1, m).size.width).toBe(measureStat(stat, m).size.width);
  });

  it('is the estimate without a measuring', () => {
    for (const id of ['title', 'stat']) expect(itemSpec(draft(), id, 'whole', 1)).toEqual(itemSpec(draft(), id, 'whole', 1, ESTIMATE_MEASURING));
  });

  it("keeps the estimate's numbers from before P5 (computed on fe73d09)", () => {
    expect(itemSpec(draft(), 'title', 'whole', 1)).toEqual({
      size: { width: 641, height: 64 },
      min: 0.6009615384615384,
      name: TITLE,
      font: 33.28,
      isOpen: true,
      isText: true,
    });
    expect(itemSpec(draft(), 'stat', 'whole', 1)).toEqual({ size: { width: 746, height: 350 }, min: 0.35714285714285715, name: 'Raised this year', most: 2 });
    expect(smallestScale(elements[1] as Element, elements, { width: 400, height: 200 }, 1)).toBe(0.625);
  });

  it('smallestScale of a stat uses measureStat with the measurer', () => {
    const element = elements[1] as Element;
    const size = { width: 400, height: 200 };
    const natural = measureStat(stat, m);
    expect(smallestScale(element, elements, size, 1, m)).toBe((natural.min * natural.size.height) / size.height);
    expect(smallestScale(element, elements, size, 1)).toBe(smallestScale(element, elements, size, 1, ESTIMATE_MEASURING));
  });
});
