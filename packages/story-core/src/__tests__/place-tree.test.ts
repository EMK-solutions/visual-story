import { describe, expect, it } from 'vitest';
import { cellSizes, placeBody } from '../verbs/place-layouts';
import type { PlaceBody } from '../verbs/place-types';
import { cards, insideArea, midX, names, noOverlap, specsOf } from './place-helpers';
import { expectNoLineOverBox, routesOf } from './place-geometry-helpers';

const AREA = { x: 96, y: 291.6, width: 1728, height: 712.8 };
const texts = (ids: readonly string[]) => ids.map((id) => ({ id, content: { kind: 'text', text: id } }) as const);

/** A tree of `count` items below `main` (card `m`), with the items as the cards of the test or as texts. */
function treeOf(count: number, more: Partial<PlaceBody> = {}, isText = false) {
  const items = names(count);
  const body: PlaceBody = { layout: 'tree', main: 'm', items, ...more };
  const elements = (isText ? texts : cards)(['m', ...items]);
  return { body, placed: placeBody(body, AREA, specsOf(elements), 1) };
}

describe('layout tree', () => {
  it.each([2, 3, 4, 5])('puts main over a row of %i items, each joined to it by an elbow', (count) => {
    const { placed } = treeOf(count);
    const { boxes } = placed;
    noOverlap(boxes);
    insideArea(boxes, AREA);
    const items = names(count).map((id) => boxes[id]!);
    expect(midX(boxes.m)).toBeCloseTo(AREA.x + AREA.width / 2);
    expect(midX(boxes.m)).toBeCloseTo((midX(items[0]) + midX(items.at(-1))) / 2);
    // Main is above the row, with room for the lines between.
    expect(Math.max(...items.map(({ y }) => y)) - (boxes.m!.y + boxes.m!.height)).toBeGreaterThanOrEqual(90);
    expect(new Set(items.map(({ y }) => y)).size).toBe(1);
    expect(items.map(({ x }) => x)).toEqual([...items.map(({ x }) => x)].sort((a, b) => a - b));
    expect(placed.links).toEqual(names(count).map((to) => ({ from: 'm', to, arrow: 'none', route: 'elbow' })));
  });

  it('holds six items too, when they are narrow enough', () => {
    const { placed } = treeOf(6, {}, true);
    noOverlap(placed.boxes);
    insideArea(placed.boxes, AREA);
    expect(placed.links).toHaveLength(6);
  });

  it('starts every line at the bottom of main and ends it at the top of its item, over no box', () => {
    for (const count of [2, 3, 4, 6]) {
      const placed = treeOf(count, {}, count === 6).placed;
      for (const { from, to, points } of routesOf(placed)) {
        const [first, last] = [points[0]!, points.at(-1)!];
        expect(first.y).toBeCloseTo(placed.boxes[from]!.y + placed.boxes[from]!.height);
        expect(last.y).toBeCloseTo(placed.boxes[to]!.y);
        expect(first.x).toBeCloseTo(midX(placed.boxes[from]));
        expect(last.x).toBeCloseTo(midX(placed.boxes[to]));
      }
      expectNoLineOverBox(placed);
    }
  });

  it('makes main larger than the items, and draws no line without lines', () => {
    const { placed } = treeOf(3, { connect: false });
    expect(placed.links).toEqual([]);
    expect(placed.boxes.m!.width / placed.boxes.i1!.width).toBeCloseTo(1.3);
  });

  it('makes main clearly larger with bigger, and the other items a little smaller', () => {
    const plain = treeOf(3).placed.boxes;
    const led = treeOf(3, { bigger: 'm' }).placed.boxes;
    expect(led.m!.width).toBeGreaterThan(plain.m!.width * 1.1);
    expect(led.i1!.width).toBeLessThanOrEqual(plain.i1!.width);
    noOverlap(led);
    insideArea(led, AREA);
  });

  it('makes one item larger with bigger, and keeps its row together', () => {
    const { placed } = treeOf(3, { bigger: 'i2' });
    const { boxes } = placed;
    expect(boxes.i2!.width).toBeGreaterThan(boxes.i1!.width * 1.15);
    expect(boxes.i1!.width).toBeCloseTo(boxes.i3!.width);
    noOverlap(boxes);
    insideArea(boxes, AREA);
    expectNoLineOverBox(placed);
  });

  it('fits a smaller area, and keeps its sizes readable', () => {
    const area = { x: 96, y: 291.6, width: 1728, height: 520 };
    const placed = placeBody({ layout: 'tree', main: 'm', items: names(3) }, area, specsOf(cards(['m', ...names(3)])), 1);
    noOverlap(placed.boxes);
    insideArea(placed.boxes, area);
  });

  it('says what to do when the row is wrong', () => {
    const place = (count: number): string => {
      try {
        treeOf(count);
        return '';
      } catch (error) {
        return String(error);
      }
    };
    expect(place(1)).toContain('"place": a tree needs at least two items below main; use column for one');
    expect(place(7)).toContain('7 items do not fit in a tree: at most 6 stand below main. Use a grid, or fewer items');
    expect(place(6)).toContain('6 items do not fit in a tree');
    expect(place(6)).toContain('Use a grid, or fewer items');
  });

  it('needs main, and reads no other field than its own', () => {
    expect(() => placeBody({ layout: 'tree', items: names(2) }, AREA, specsOf(cards(names(2))), 1)).toThrow('the layout "tree" needs a "main" element');
    expect(() => placeBody({ layout: 'tree', main: 'm', items: names(2), widths: [50, 50] }, AREA, specsOf(cards(['m', ...names(2)])), 1)).toThrow('the layout "tree" does not read "widths"; it reads "main", "items", "connect"');
  });

  it('gives each item the room of its track, and main the top', () => {
    const sizes = cellSizes({ layout: 'tree', main: 'm', items: names(3) }, { width: 1728, height: 712.8 }, 1);
    expect(sizes.i1!.width).toBeCloseTo((1728 - 80) / 3);
    expect(sizes.m!.width).toBe(1728);
    expect(sizes.m!.height + sizes.i1!.height).toBeCloseTo(712.8);
  });
});
