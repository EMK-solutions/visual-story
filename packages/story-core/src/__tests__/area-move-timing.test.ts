import { describe, expect, it } from 'vitest';
import { AREA_MOVE_WINDOWS, areaMoveTiming } from '../areas/move-timing';
import type { ElementState } from '../types';

const state = (x: number, opacity = 1): ElementState => ({ x, y: 100, width: 200, height: 100, opacity });

describe('areaMoveTiming', () => {
  it('times what leaves, enters, moves; what stays gets no window', () => {
    const before = { gone: state(0), moved: state(0), still: state(500) };
    const after = { moved: state(300), still: state(500), come: state(900) };
    expect(areaMoveTiming(before, after)).toEqual({
      gone: AREA_MOVE_WINDOWS.leaving,
      moved: AREA_MOVE_WINDOWS.moving,
      come: AREA_MOVE_WINDOWS.entering,
    });
  });

  it('counts an element at opacity 0 as unseen', () => {
    expect(areaMoveTiming({ a: state(0, 0) }, { a: state(0) })).toEqual({ a: AREA_MOVE_WINDOWS.entering });
    expect(areaMoveTiming({ a: state(0) }, { a: state(40, 0) })).toEqual({ a: AREA_MOVE_WINDOWS.leaving });
  });

  it('gives no window to an element unseen at both ends', () => {
    expect(areaMoveTiming({ a: state(0, 0) }, { a: state(400, 0) })).toEqual({});
  });

  it('counts a box changed by less than 1 as unchanged', () => {
    expect(areaMoveTiming({ a: state(0) }, { a: state(0.5) })).toEqual({});
    expect(areaMoveTiming({ a: state(0) }, { a: { ...state(0), height: 101 } })).toEqual({ a: AREA_MOVE_WINDOWS.moving });
  });
});
