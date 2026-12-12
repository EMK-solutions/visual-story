import { describe, expect, it } from 'vitest';
import { placeBody } from '../verbs/place-layouts';
import type { PlaceBody } from '../verbs/place-types';
import { cards, insideArea, midX, midY, names, noOverlap, specsOf } from './place-helpers';
import { expectNoLineOverBox, routesOf } from './place-geometry-helpers';

const AREA = { x: 96, y: 291.6, width: 1728, height: 712.8 };
const MIDDLE = { x: AREA.x + AREA.width / 2, y: AREA.y + AREA.height / 2 };

function cycleOf(count: number, more: Partial<PlaceBody> = {}, area = AREA) {
  return placeBody({ layout: 'cycle', items: names(count), ...more }, area, specsOf(cards(names(count))), 1);
}

const lengthOf = (points: ReadonlyArray<{ x: number; y: number }>): number => points.slice(1).reduce((sum, point, index) => sum + Math.hypot(point.x - points[index]!.x, point.y - points[index]!.y), 0);

describe('layout cycle', () => {
  it.each([3, 4, 5, 8])('puts %i items on a circle with an arrow to the next, the last back to the first', (count) => {
    const placed = cycleOf(count);
    noOverlap(placed.boxes);
    insideArea(placed.boxes, AREA);
    expect(placed.links).toEqual(names(count).map((from, index) => ({ from, to: names(count)[(index + 1) % count], arrow: 'end' })));
    // Clockwise from the top: the angle of each item around the middle grows.
    const turns = names(count).map((id) => {
      const angle = Math.atan2(midY(placed.boxes[id]) - MIDDLE.y, midX(placed.boxes[id]) - MIDDLE.x) + Math.PI / 2;
      return angle < -1e-6 ? angle + 2 * Math.PI : angle;
    });
    expect(turns).toEqual([...turns].sort((a, b) => a - b));
    expect(turns[0]).toBeCloseTo(0, 1);
  });

  it('puts 4 items at exactly top, right, bottom and left, in the middle of the area', () => {
    const { boxes } = cycleOf(4);
    const [top, right, bottom, left] = names(4).map((id) => boxes[id]!);
    expect(midX(top)).toBeCloseTo(MIDDLE.x);
    expect(midX(bottom)).toBeCloseTo(MIDDLE.x);
    expect(midY(right)).toBeCloseTo(MIDDLE.y);
    expect(midY(left)).toBeCloseTo(MIDDLE.y);
    expect(midX(right) - MIDDLE.x).toBeCloseTo(MIDDLE.x - midX(left));
    expect(MIDDLE.y - midY(top)).toBeCloseTo(midY(bottom) - MIDDLE.y);
    // As high and as wide as the area allows.
    expect(top!.y).toBeCloseTo(AREA.y);
    expect(bottom!.y + bottom!.height).toBeCloseTo(AREA.y + AREA.height);
    expect(left!.x).toBeCloseTo(AREA.x);
    expect(right!.x + right!.width).toBeCloseTo(AREA.x + AREA.width);
  });

  it.each([3, 4, 5, 8])('has %i arrows that run over no box and show at least 60', (count) => {
    const placed = cycleOf(count);
    expectNoLineOverBox(placed);
    for (const { points } of routesOf(placed)) expect(lengthOf(points)).toBeGreaterThanOrEqual(60 - 1e-6);
  });

  it('draws no arrow with lines: no, and then may stand closer', () => {
    const placed = cycleOf(5, { connect: false });
    expect(placed.links).toEqual([]);
    noOverlap(placed.boxes);
  });

  it('makes one item larger and keeps the angles', () => {
    const plain = cycleOf(5).boxes;
    const led = cycleOf(5, { bigger: 'i1' });
    expect(led.boxes.i1!.width).toBeGreaterThan(led.boxes.i2!.width * 1.15);
    expect(led.boxes.i2!.width).toBeCloseTo(led.boxes.i3!.width);
    expect(midX(led.boxes.i1)).toBeCloseTo(midX(plain.i1));
    expect(Math.sign(midX(led.boxes.i2) - MIDDLE.x)).toBe(Math.sign(midX(plain.i2) - MIDDLE.x));
    noOverlap(led.boxes);
    insideArea(led.boxes, AREA);
    expectNoLineOverBox(led);
  });

  it('stands in the room under a title', () => {
    const area = { ...AREA, y: 380, height: 620 };
    const placed = cycleOf(4, {}, area);
    insideArea(placed.boxes, area);
    expectNoLineOverBox(placed);
    expect(midX(placed.boxes.i1)).toBeCloseTo(area.x + area.width / 2);
  });

  it('is smaller with size small than with large', () => {
    const [small, large] = (['small', 'large'] as const).map((size) => cycleOf(4, { size }).boxes.i1!.width);
    expect(small).toBeLessThan(large!);
  });

  it('says what to do when the circle is wrong', () => {
    const message = (run: () => unknown): string => {
      try {
        run();
        return '';
      } catch (error) {
        return String(error);
      }
    };
    expect(message(() => cycleOf(2))).toContain('"place": a cycle needs at least three items; use sequence for two');
    expect(message(() => cycleOf(9))).toContain('9 items do not fit in a cycle: at most 8 stand on it. Use fewer items, or a grid');
    expect(message(() => cycleOf(8, {}, { ...AREA, width: 640 }))).toMatch(/8 items do not fit in a cycle.* Use fewer items, or a grid$/);
  });

  it('reads items and lines only', () => {
    expect(() => placeBody({ layout: 'cycle', main: 'm', items: names(3) }, AREA, specsOf(cards(['m', ...names(3)])), 1)).toThrow('the layout "cycle" does not read "main"; it reads "items", "connect"');
  });
});
