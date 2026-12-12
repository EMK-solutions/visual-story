import { describe, expect, it } from 'vitest';
import { bodyIds, cellSizes, placeBody } from '../verbs/place-layouts';
import type { PlaceBody } from '../verbs/place-types';
import { cards, insideArea, midX, midY, names, noOverlap, specsOf } from './place-helpers';
import { expectNoLineOverBox, routesOf } from './place-geometry-helpers';

const AREA = { x: 96, y: 76, width: 1728, height: 928 };
const texts = (ids: readonly string[]) => ids.map((id) => ({ id, content: { kind: 'text', text: `A longer ${id}` } }) as const);

/** `count` inputs (`i1` …) and outputs (`o1` …) around the card `m`. */
function sidesOf(inputs: number, outputs: number, more: Partial<PlaceBody> = {}, area = AREA, elements: typeof cards | typeof texts = cards) {
  const columns = [names(inputs), names(outputs, 'o')];
  return placeBody({ layout: 'sides', main: 'm', columns, ...more }, area, specsOf(elements(['m', ...columns.flat()])), 1);
}

describe('layout sides', () => {
  it.each([[3, 2], [1, 5], [3, 3], [5, 5], [1, 1]])('puts main in the middle of %i inputs and %i outputs', (inputs, outputs) => {
    const placed = sidesOf(inputs, outputs);
    const { m, ...items } = placed.boxes;
    noOverlap(placed.boxes);
    insideArea(placed.boxes, AREA);
    expect(midX(m)).toBeCloseTo(AREA.x + AREA.width / 2);
    expect(midY(m)).toBeCloseTo(AREA.y + AREA.height / 2);
    expect(new Set(Object.values(items).map(({ width }) => Math.round(width * 100))).size).toBe(1);
    expect(m!.width / items.i1!.width).toBeGreaterThanOrEqual(1.3 - 1e-6);
    const [left, right] = [names(inputs), names(outputs, 'o')].map((ids) => ids.map((id) => items[id]!));
    for (const { x, width } of left!) expect(x + width).toBeLessThan(m!.x);
    for (const { x } of right!) expect(x).toBeGreaterThan(m!.x + m!.width);
    // Each side stands in the middle of its height.
    for (const side of [left!, right!]) expect((midY(side[0]) + midY(side.at(-1))) / 2).toBeCloseTo(AREA.y + AREA.height / 2);
  });

  it('draws an arrow from each input to main, then from main to each output', () => {
    expect(sidesOf(2, 1).links).toEqual([{ from: 'i1', to: 'm', arrow: 'end' }, { from: 'i2', to: 'm', arrow: 'end' }, { from: 'm', to: 'o1', arrow: 'end' }]);
    expect(sidesOf(2, 1, { connect: false }).links).toEqual([]);
  });

  it.each([[3, 2], [1, 5], [3, 3], [5, 5]])('keeps the arrows of %i | %i off every other box, each with a start and an end of its own', (inputs, outputs) => {
    for (const elements of [cards, texts]) {
      const placed = sidesOf(inputs, outputs, {}, AREA, elements);
      expectNoLineOverBox(placed);
      const routes = routesOf(placed);
      const ends = routes.flatMap(({ points }) => [points[0]!, points.at(-1)!]).map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`);
      expect(new Set(ends).size).toBe(ends.length);
      for (const { points: [start, end] } of routes) expect(Math.hypot(end!.x - start!.x, end!.y - start!.y)).toBeGreaterThanOrEqual(60);
    }
  });

  it('stands in the room under a title', () => {
    const area = { ...AREA, y: 291.6, height: 712.8 };
    const placed = sidesOf(5, 5, {}, area);
    insideArea(placed.boxes, area);
    noOverlap(placed.boxes);
    expectNoLineOverBox(placed);
  });

  it.each(['m', 'i2', 'o1'])('makes %s larger, and leaves main in the middle', (bigger) => {
    const placed = sidesOf(3, 2, { bigger });
    const scale = (id: string) => placed.boxes[id]!.width;
    expect(scale(bigger)).toBeGreaterThan(scale(bigger === 'm' ? 'i1' : 'i3') * (bigger === 'm' ? 1.5 : 1.19));
    expect(scale('i1')).toBeCloseTo(scale('o2'));
    expect(midX(placed.boxes.m)).toBeCloseTo(AREA.x + AREA.width / 2);
    noOverlap(placed.boxes);
    insideArea(placed.boxes, AREA);
    expectNoLineOverBox(placed);
  });

  it('lists the inputs, main and the outputs, and lets main come with the first output', () => {
    const body: PlaceBody = { layout: 'sides', main: 'm', columns: [['i1', 'i2'], ['o1']] };
    expect(bodyIds(body).items).toEqual(['i1', 'i2', 'm', 'o1']);
    const sizes = cellSizes(body, { width: 1728, height: 928 }, 1);
    expect(sizes.i1!.width).toBeCloseTo(sizes.o1!.width);
    expect(sizes.m!.width / sizes.i1!.width).toBeCloseTo(4 / 3);
    expect(sizes.i1!.height).toBeLessThan(sizes.o1!.height / 2);
  });

  it('says what to do when the sides are wrong', () => {
    const place = (columns: string[][] | undefined, more: Partial<PlaceBody> = {}) => () => placeBody({ layout: 'sides', main: 'm', ...(columns ? { columns } : {}), ...more }, AREA, specsOf(cards(['m', ...(columns ?? []).flat()])), 1);
    for (const columns of [[['a']], [['a'], []], [[], ['a']], [['a'], ['b'], ['c']], undefined]) expect(place(columns)).toThrow('"place": sides needs columns: inputs | outputs');
    expect(place([names(6), ['o']])).toThrow('6 items do not fit on one side: at most 5. Use fewer inputs and outputs, or shorter labels');
    expect(place([['a'], ['b']], { main: undefined })).toThrow('the layout "sides" needs a "main" element');
    expect(place([['a'], ['b']], { widths: [30, 40, 30] })).toThrow('the layout "sides" does not read "widths"; it reads "main", "columns", "connect"');
    expect(() => sidesOf(5, 5, {}, { ...AREA, height: 320 })).toThrow(/do not fit in sides.*Use fewer inputs and outputs, or shorter labels/);
  });
});
