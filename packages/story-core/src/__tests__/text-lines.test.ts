import { describe, expect, it } from 'vitest';
import { ESTIMATE_MEASURING, estimateMeasurer, type Measuring } from '../measure';
import { BODY_LINE, BODY_WIDTH, bodyBox, bodyHeight, bodyLines, bodyWidth, hasContentHeights, wrappedBodyLines } from '../text-lines';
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

  it('counts the whole lines a box holds, with half a pixel of rounding', () => {
    expect(bodyLines(40.5)).toBe(1);
    expect(bodyLines(40)).toBe(1);
    expect(bodyLines(80)).toBe(1);
    expect(bodyLines(80.9)).toBe(2);
    expect(bodyLines(81)).toBe(2);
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
