import { describe, expect, it } from 'vitest';
import { ESTIMATE_MEASURING, estimateMeasurer, measureStyle, type Measuring } from '../measure';
import { TWO_LINE_BOX } from '../text-styles';
import {
  BODY_LINE,
  BODY_WIDTH,
  bodyBox,
  bodyHeight,
  bodyLines,
  bodyWidth,
  cutTolerance,
  hasContentHeights,
  labelFits,
  labelRule,
  oneLineNeed,
  twoLineFits,
  wrappedBodyLines,
} from '../text-lines';
import type { Element } from '../types';
import { naturalSize } from '../verbs/children';
import { perCharMeasurer, recordingMeasurer, scaledMeasurer } from './measurer-helpers';

const m: Measuring = { measurer: perCharMeasurer(0.5), font: 'inter' };
/** Sixty characters: 15 px a letter at 30 px and 0.5 em, so 900 wide on one line. */
const LONG = 'Revenue grew in every region we serve, quarter after quarter';
const bodyElement: Element = { id: 'b', content: { kind: 'text', text: LONG, style: 'body' } };

describe('body lines (TM P6.1)', () => {
  it('draws a line of a body 40.5 high and keeps its natural width', () => {
    expect(BODY_LINE).toBe(40.5);
    expect(BODY_WIDTH).toBe(naturalSize(bodyElement, [bodyElement]).width);
    expect(BODY_WIDTH).toBe(560);
  });

  it('counts the whole lines a box holds: a line is held when its letters fit (2.25 below its line box, TM P6.fix)', () => {
    expect(bodyLines(40.5)).toBe(1);
    expect(bodyLines(40)).toBe(1);
    expect(bodyLines(38.25)).toBe(1);
    expect(bodyLines(38)).toBe(0);
    expect(bodyLines(78)).toBe(1);
    expect(bodyLines(80)).toBe(2); // before P6.fix: 1
    expect(bodyLines(81)).toBe(2);
    expect(bodyLines(119.4)).toBe(3);
    expect(bodyLines(120)).toBe(3); // before P6.fix: 2 (the decompose demo's card bodies, 272 × 120)
    expect(bodyLines(121.5)).toBe(3);
    expect(bodyLines(0)).toBe(0);
    expect(bodyLines(20)).toBe(0);
  });

  it('gives content heights to real measurers only', () => {
    expect(hasContentHeights(ESTIMATE_MEASURING)).toBe(false);
    expect(hasContentHeights({ measurer: estimateMeasurer, font: 'lora' })).toBe(false);
    expect(hasContentHeights(m)).toBe(true);
    expect(hasContentHeights({ measurer: scaledMeasurer(1), font: 'inter' })).toBe(true);
  });

  it('gives a body the height of its wrapped lines', () => {
    expect(bodyHeight(m, LONG, 560)).toBe(81);
    expect(bodyHeight(m, LONG, 10000)).toBe(40.5);
    expect(bodyHeight(m, '', 560)).toBe(40.5);
    expect(wrappedBodyLines(m, LONG, 300)).toBe(4);
  });

  it('gives a body its one-line width, at most 560', () => {
    expect(bodyWidth(m, 'Short words')).toBe(165);
    expect(bodyWidth(m, LONG)).toBe(560);
  });

  it('places a body across its cell', () => {
    const cell = { x: 0, y: 0, width: 560, height: 300 };
    expect(bodyBox(cell, 81)).toEqual({ x: 0, y: 109.5, width: 560, height: 81 });
    expect(bodyBox(cell, 81, 'start')).toEqual({ x: 0, y: 0, width: 560, height: 81 });
    expect(bodyBox(cell, 81, 'end')).toEqual({ x: 0, y: 219, width: 560, height: 81 });
    expect(bodyBox(cell, 500)).toEqual({ x: 0, y: 0, width: 560, height: 300 });
  });

  it('wraps a body at 30 px with the rule { slack: 1 } and no room', () => {
    const { measurer, styles } = recordingMeasurer();
    bodyHeight({ measurer, font: 'inter' }, LONG, 560);
    expect(styles).toHaveLength(1);
    expect(styles[0]).toMatchObject({ kind: 'body', size: 30, estimate: { slack: 1 }, room: 0 });
  });
});

/** 84 characters on two lines: needs a third in a box 1080 wide until its box is 0.75 of 180. */
const T2 = 'The change, the date, and what the team does next for every customer in every region';
const real: Measuring = { measurer: perCharMeasurer(0.507), font: 'inter' };
const title = (words: string, lines?: 2): Element => ({ id: 't', content: { kind: 'text', text: words, style: 'title', ...(lines ? { lines } : {}) } });

describe('the cut measure of a label (TM P6.3)', () => {
  it('measures a one-line text as the design checks did before the move', () => {
    // What `designFaults`' `neededWidth` measured on base (7843e3b) for this title at a box 88 high.
    expect(oneLineNeed(ESTIMATE_MEASURING, 'Weekend cleanup', 88, 'title')).toBeCloseTo(394.9088, 6);
    expect(labelRule('caption')).toEqual({ slack: 0.94, font: 'box' });
    expect(labelRule('title')).toEqual({ slack: 1, font: 'box' });
  });

  it('lets two lines of a real measurer exceed their width by less than the cut tolerance (TM P6.fix, N3)', () => {
    const measurer = perCharMeasurer(0.5);
    const style = measureStyle('title', 'inter', { box: 135 / TWO_LINE_BOX }, labelRule('title'));
    const line = measurer.wrap('aaaa', style, 10000).width;
    // Each line ("aaaa", "bbbb") is half a pixel wider than the box: within the 1 px of `cutTolerance`.
    expect(twoLineFits({ measurer, font: 'inter' }, 'aaaa bbbb', 135, 'title', undefined, line - 0.5)).toBe(true);
    expect(twoLineFits({ measurer, font: 'inter' }, 'aaaa bbbb', 135, 'title', undefined, line - 1.5)).toBe(false);
  });

  it('allows a real measurer one pixel and the estimate none', () => {
    expect(cutTolerance(estimateMeasurer)).toBe(0);
    expect(cutTolerance(perCharMeasurer(0.5))).toBe(1);
  });

  it.each([
    ['the estimate', ESTIMATE_MEASURING],
    ['a per-character measurer', real],
  ])('says whether two lines hold a text, with %s', (_name, measuring) => {
    expect(twoLineFits(measuring, T2, 180, 'title', undefined, 1080)).toBe(false);
    expect(twoLineFits(measuring, T2, 135, 'title', undefined, 1080)).toBe(true);
    expect(twoLineFits(measuring, T2, 144, 'title', undefined, 1080)).toBe(false);
  });

  it('says whether a label fits its box', () => {
    expect(labelFits(ESTIMATE_MEASURING, bodyElement, { width: 10, height: 10 })).toBe(true);
    expect(labelFits(ESTIMATE_MEASURING, title('Regional team leads'), { width: 440, height: 90 })).toBe(false);
    expect(labelFits(ESTIMATE_MEASURING, title('Regional team leads'), { width: 440, height: 81 })).toBe(true);
    expect(labelFits(ESTIMATE_MEASURING, title(T2, 2), { width: 1080, height: 135 })).toBe(true);
  });
});
