import { describe, expect, it } from 'vitest';
import { trimEnd } from '../Strokes';

describe('trimEnd', () => {
  it('stops the line short of its end along the last leg, so a head ends on the old end', () => {
    expect(trimEnd([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], 22)).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 78 }]);
  });

  it('keeps a last leg shorter than the cut', () => {
    const points = [{ x: 0, y: 0 }, { x: 10, y: 0 }];
    expect(trimEnd(points, 22)).toEqual(points);
  });
});
