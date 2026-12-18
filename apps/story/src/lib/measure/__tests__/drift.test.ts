import { describe, expect, it } from 'vitest';
import { DRIFT_KINDS, drawnLines, driftSummary, sortDrifts, textDrift } from '../drift';
import type { DrawnText, TextDrift, TextRect } from '../drift';

const rect = (left: number, right: number, top = 0, height = 36): TextRect => ({ left, top, width: right - left, height });

function drawn(rects: readonly TextRect[], clipped = { x: 0, y: 0 }): DrawnText {
  return { elementId: 'a', kind: 'title', text: 'Words', box: { width: 400, height: 60 }, room: { width: 400, height: 60 }, roomAt: { left: 0, top: 0 }, rects, lineHeight: 40, clipped };
}

/** A room of 300 × 40 at (50, 10) in a box of 400 × 60, as a padded article gives it. */
const padded = (rects: readonly TextRect[]): DrawnText => ({ ...drawn(rects), room: { width: 300, height: 40 }, roomAt: { left: 50, top: 10 } });

function drift(fit: TextDrift['fit'], amount: number, elementId = 'x'): TextDrift {
  return {
    elementId,
    kind: 'title',
    text: elementId,
    box: { width: 400, height: 60 },
    room: { width: 400, height: 60 },
    lines: 1,
    wordsWidth: 0,
    wordsHeight: 0,
    overflowX: fit === 'overflow' ? amount : 0,
    overflowY: 0,
    slack: fit === 'fits' ? amount : 0,
    fit,
  };
}

describe('drawnLines', () => {
  it('puts rects on different lines apart', () => {
    expect(drawnLines([rect(0, 300, 0), rect(0, 200, 40)], 40)).toEqual([
      { left: 0, right: 300, top: 0, bottom: 36 },
      { left: 0, right: 200, top: 40, bottom: 76 },
    ]);
  });

  it('joins overlapping rects of one line, a marker and its words', () => {
    expect(drawnLines([rect(0, 20), rect(18, 300)], 40)).toEqual([{ left: 0, right: 300, top: 0, bottom: 36 }]);
  });

  it('leaves out a rect of width 0', () => {
    expect(drawnLines([rect(0, 300), rect(310, 310, 40)], 40)).toHaveLength(1);
  });

  it('has no lines without rects', () => {
    expect(drawnLines([], 40)).toEqual([]);
  });
});

describe('textDrift', () => {
  it('fits words narrower than the room, with the rest as slack', () => {
    const result = textDrift(drawn([rect(0, 300)]));
    expect(result).toMatchObject({ overflowX: 0, slack: 100, fit: 'fits', lines: 1, wordsWidth: 300 });
  });

  it('overflows words wider than the room', () => {
    expect(textDrift(drawn([rect(0, 430)]))).toMatchObject({ overflowX: 30, slack: 0, fit: 'overflow' });
  });

  it('adds the spill on both sides', () => {
    expect(textDrift(drawn([rect(-10, 410)])).overflowX).toBe(20);
  });

  it('overflows a line below the room', () => {
    expect(textDrift(drawn([rect(0, 300, 34)]))).toMatchObject({ overflowY: 10, fit: 'overflow' });
  });

  it('takes what the browser clips', () => {
    expect(textDrift(drawn([rect(0, 300)], { x: 12, y: 0 }))).toMatchObject({ overflowX: 12, fit: 'overflow' });
  });

  it('keeps sub-pixel overflow unrounded, within the tolerance', () => {
    const result = textDrift(drawn([rect(0, 400.8)]));
    expect(result.overflowX).toBeCloseTo(0.8, 10);
    expect(result).toMatchObject({ fit: 'fits', slack: 0 });
  });

  it('measures the spill against the box, not the room: words past the room inside the box fit (TM P5.4)', () => {
    const result = textDrift(padded([rect(-20, 330, -5, 48)]));
    expect(result).toMatchObject({ overflowX: 0, overflowY: 0, fit: 'fits' });
  });

  it('overflows words that leave the box, on each side', () => {
    expect(textDrift(padded([rect(-60, 360, -15, 70)]))).toMatchObject({ overflowX: 20, overflowY: 10, fit: 'overflow' });
  });

  it('has the whole room as slack without words', () => {
    expect(textDrift(drawn([]))).toMatchObject({ lines: 0, wordsWidth: 0, slack: 400, fit: 'fits' });
  });
});

describe('driftSummary', () => {
  it('counts overflows and averages the slack of the texts that fit', () => {
    expect(driftSummary([drift('overflow', 12), drift('fits', 10), drift('fits', 30)])).toEqual({ texts: 3, overflowing: 1, maxOverflow: 12, meanSlack: 20 });
  });

  it('is all zero without texts', () => {
    expect(driftSummary([])).toEqual({ texts: 0, overflowing: 0, maxOverflow: 0, meanSlack: 0 });
  });
});

describe('sortDrifts', () => {
  it('lists the largest overflow first, then the largest slack', () => {
    const sorted = sortDrifts([drift('overflow', 5, 'o5'), drift('fits', 10, 's10'), drift('overflow', 12, 'o12'), drift('fits', 30, 's30')]);
    expect(sorted.map((each) => each.elementId)).toEqual(['o12', 'o5', 's30', 's10']);
  });

  it('keeps the order of equal keys', () => {
    const sorted = sortDrifts([drift('fits', 10, 'first'), drift('fits', 10, 'second')]);
    expect(sorted.map((each) => each.elementId)).toEqual(['first', 'second']);
  });
});

describe('DRIFT_KINDS', () => {
  it('holds the two parts of a stat', () => {
    expect(DRIFT_KINDS).toContain('stat-number');
    expect(DRIFT_KINDS).toContain('stat-label');
  });
});
