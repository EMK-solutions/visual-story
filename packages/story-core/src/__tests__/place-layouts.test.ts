import { describe, expect, it } from 'vitest';
import { regionAreas } from '../index';
import { assertBody, placeBody } from '../verbs/place-layouts';
import { freeArea, placeTitle } from '../verbs/place-regions';
import { itemSpec, type ItemSpec } from '../verbs/place-size';
import type { GridCell, PlaceBody, PlaceSize } from '../verbs/place-types';
import { cards, draftOf, insideArea, midX, midY, names, noOverlap, specsOf } from './place-helpers';

const FRAME = { x: 0, y: 0, width: 1920, height: 1080 };
const { title: BAND, body: BODY } = regionAreas(FRAME, true);
const FULL = regionAreas(FRAME, false).body;

const place = (body: PlaceBody, area = BODY, specs = specsOf(cards(names(8)))) => placeBody(body, area, specs, 1).boxes;

describe('regionAreas', () => {
  it('gives the body more height without a title', () => {
    expect(BODY.y).toBeCloseTo(291.6);
    expect(BODY.y + BODY.height).toBeCloseTo(1004.4);
    expect(FULL.y).toBeCloseTo(75.6);
    expect(FULL.y + FULL.height).toBeCloseTo(1004.4);
  });

  it('follows the camera window', () => {
    const { title, body } = regionAreas({ x: 1000, y: -500, width: 3840, height: 2160 }, true);
    expect(body).toMatchObject({ x: expect.closeTo(1000 + BODY.x * 2), y: expect.closeTo(-500 + BODY.y * 2), width: expect.closeTo(BODY.width * 2), height: expect.closeTo(BODY.height * 2) });
    expect(title.height).toBeCloseTo(BAND.height * 2);
  });
});

describe('row', () => {
  it('centres each item in an equal cell', () => {
    const boxes = place({ layout: 'row', items: names(3) });
    expect(names(3).map((id) => midX(boxes[id]))).toEqual([expect.closeTo(370.667, 2), expect.closeTo(960), expect.closeTo(1549.333, 2)]);
    expect(boxes.i1).toMatchObject({ width: 440, height: 140, opacity: 1 });
    expect(midY(boxes.i1)).toBeCloseTo(648);
  });

  it('shrinks five items to one size', () => {
    const boxes = place({ layout: 'row', items: names(5) });
    const widths = names(5).map((id) => boxes[id]!.width);
    expect(widths[0]).toBeCloseTo(313.6);
    expect(new Set(widths).size).toBe(1);
  });

  it('refuses six cards and names a layout that fits', () => {
    expect(() => place({ layout: 'row', items: names(6) })).toThrow(/"place": 6 items do not fit in a row: "i1" would be 58% of its size, the smallest readable is 60%\. Use a grid or a column, or fewer items/);
  });
});

describe('columns', () => {
  it('scales each column on its own when the widths differ', () => {
    const boxes = place({ layout: 'columns', columns: [['i1'], ['i2', 'i3']], widths: [20, 80] });
    expect(boxes.i1!.width).toBeCloseTo(337.6);
    expect(boxes.i2!.width).toBeCloseTo(440);
    expect(boxes.i3!.width).toBeCloseTo(440);
    expect(boxes.i1!.y).toBeCloseTo(boxes.i2!.y);
  });

  it('uses one scale for equal widths', () => {
    const boxes = place({ layout: 'columns', columns: [names(6), ['i7']], widths: [50, 50] });
    expect(boxes.i1!.width).toBeLessThan(440);
    expect(boxes.i7!.width).toBeCloseTo(boxes.i1!.width);
  });

  it('aligns uneven columns at the top, centres the tallest and lines items up on the left', () => {
    const specs: Record<string, ItemSpec> = { ...specsOf(cards(names(6))), i3: { size: { width: 300, height: 100 }, min: 0.5, name: 'i3' } };
    const boxes = place({ layout: 'columns', columns: [['i1'], ['i2', 'i3', 'i4'], ['i5', 'i6']] }, BODY, specs);
    expect(boxes.i1!.y).toBeCloseTo(boxes.i2!.y);
    expect(boxes.i5!.y).toBeCloseTo(boxes.i2!.y);
    expect((boxes.i2!.y + boxes.i4!.y + boxes.i4!.height) / 2).toBeCloseTo(648);
    expect(boxes.i3!.x).toBeCloseTo(boxes.i2!.x);
    expect(midX(boxes.i2)).toBeCloseTo(960);
    expect(boxes.i6!.y - boxes.i5!.y).toBeCloseTo(boxes.i3!.y - boxes.i2!.y);
  });
});

describe('column', () => {
  it('spaces three items and centres the block', () => {
    const boxes = place({ layout: 'column', items: names(3) });
    expect(boxes.i2!.y - boxes.i1!.y - 140).toBeCloseTo(64);
    expect(midY(boxes.i2)).toBeCloseTo(648);
    expect(midX(boxes.i1)).toBeCloseTo(960);
  });

  it('holds six cards under a title, not seven', () => {
    const boxes = place({ layout: 'column', items: names(6) });
    insideArea(boxes, BODY);
    expect(boxes.i2!.y - boxes.i1!.y - boxes.i1!.height).toBeCloseTo(24);
    expect(() => place({ layout: 'column', items: names(7) })).toThrow('"place": 7 items do not fit in a column: "i1" would be 58% of its size, the smallest readable is 60%. Use a grid or columns, or fewer items');
  });

  it('gives a row track its share of the height', () => {
    const boxes = place({ layout: 'column', items: names(3), heights: [50, 25, 25] });
    // Tracks share 712.8 less two gaps of 40.
    expect(midY(boxes.i1)).toBeCloseTo(291.6 + 632.8 / 4);
    expect(midY(boxes.i2)).toBeCloseTo(291.6 + 632.8 / 2 + 40 + 632.8 / 8);
    expect(midY(boxes.i3)! - midY(boxes.i2)!).toBeCloseTo(632.8 / 4 + 40);
    expect(boxes.i1!.x).toBeCloseTo(boxes.i3!.x);
  });
});

describe('grid', () => {
  /** Items in the first row. */
  const columnsOf = (body: PlaceBody): number => {
    const boxes = Object.values(place(body));
    return boxes.filter((box) => Math.abs(midY(box) - midY(boxes[0])) < 1).length;
  };

  it('picks its columns by the number of items', () => {
    expect([2, 3, 4, 5, 6, 7, 8].map((count) => columnsOf({ layout: 'grid', items: names(count) }))).toEqual([2, 3, 2, 3, 3, 4, 4]);
    expect(columnsOf({ layout: 'grid', items: names(6), gridColumns: 2 })).toBe(2);
  });

  it('centres a last row that is not full, in cells of the same width', () => {
    const boxes = place({ layout: 'grid', items: names(5) });
    const step = midX(boxes.i2) - midX(boxes.i1);
    expect(boxes.i4!.width).toBeCloseTo(boxes.i1!.width);
    expect((midX(boxes.i4) + midX(boxes.i5)) / 2).toBeCloseTo(960);
    expect(midX(boxes.i5) - midX(boxes.i4)).toBeCloseTo(step);
    const given = place({ layout: 'grid', items: names(3), gridColumns: 2, widths: [30, 70] });
    expect(midX(given.i3)).toBeCloseTo(midX(given.i1));
  });

  it('centres every row of an uneven grid, and gives a short one larger items', () => {
    const boxes = place({ layout: 'grid', rows: [['i1', 'i2'], ['i3', 'i4', 'i5', 'i6']], size: 'normal' });
    const mid = 960;
    expect((midX(boxes.i1) + midX(boxes.i2)) / 2).toBeCloseTo(mid);
    expect((midX(boxes.i3) + midX(boxes.i6)) / 2).toBeCloseTo(mid);
    expect(midY(boxes.i1)).toBeCloseTo(midY(boxes.i2));
    expect(boxes.i1!.width).toBeGreaterThan(boxes.i3!.width * 1.3);
    expect(midX(place({ layout: 'grid', rows: [['i1', 'i2'], ['i3']] }).i3)).toBeCloseTo(mid);
  });

  it('shares the columns between uneven rows when they are given', () => {
    for (const shared of [{ gridColumns: 2 }, { widths: [50, 50] }]) {
      const boxes = place({ layout: 'grid', rows: [['i1', 'i2'], ['i3']], ...shared });
      expect(midX(boxes.i3)).toBeCloseTo(midX(boxes.i1));
      expect(boxes.i3!.width).toBeCloseTo(boxes.i1!.width);
    }
  });

  it('puts four corners in four quadrants', () => {
    const boxes = place({ layout: 'grid', items: names(4), at: { i1: 'top-left', i2: 'bottom-left', i3: 'top-right', i4: 'bottom-right' } }, FULL);
    expect(midX(boxes.i1)).toBeLessThan(960);
    expect(midX(boxes.i3)).toBeGreaterThan(960);
    expect(midX(boxes.i2)).toBeCloseTo(midX(boxes.i1));
    expect(midY(boxes.i1)).toBeLessThan(540);
    expect(midY(boxes.i2)).toBeGreaterThan(540);
    expect(midY(boxes.i4)).toBeCloseTo(midY(boxes.i2));
  });

  it('makes nine cells for a middle cell and fills the rest in reading order', () => {
    const boxes = place({ layout: 'grid', items: names(4), at: { i1: 'center' } }, FULL);
    expect([midX(boxes.i1), midY(boxes.i1)]).toEqual([expect.closeTo(960), expect.closeTo(540)]);
    expect(midX(boxes.i2)).toBeCloseTo(370.667, 2);
    expect(midX(boxes.i3)).toBeCloseTo(960);
    expect(midX(boxes.i4)).toBeCloseTo(1549.333, 2);
    expect(midY(boxes.i2)).toBeCloseTo(midY(boxes.i4));
    expect(midY(boxes.i2)).toBeLessThan(540);
  });
});

describe('sidebar and ring', () => {
  it('centres the main element in the left quarter and stacks the items on the right', () => {
    const { boxes, links } = placeBody({ layout: 'sidebar', main: 'i1', items: ['i2', 'i3'] }, BODY, specsOf(cards(names(3))), 1);
    expect(midX(boxes.i1)).toBeCloseTo(96 + 422 / 2);
    expect(midY(boxes.i1)).toBeCloseTo(648);
    expect(midX(boxes.i2)).toBeCloseTo(96 + 422 + 40 + 1266 / 2);
    expect(links).toEqual([]);
  });

  it.each([3, 4, 5, 6, 7])('keeps a ring of %i cards apart inside the body', (count) => {
    const { boxes, links } = placeBody({ layout: 'ring', main: 'hub', items: names(count) }, BODY, specsOf(cards(['hub', ...names(count)])), 1);
    insideArea(boxes, BODY);
    noOverlap(boxes);
    expect(links).toEqual(names(count).map((id) => ({ from: 'hub', to: id, arrow: 'end' })));
  });

  it('keeps a ring of eight icons apart inside the body', () => {
    const boxes = place({ layout: 'ring', main: 'hub', items: names(8) }, BODY, specsOf(cards(['hub', ...names(8)]), 'icon'));
    insideArea(boxes, BODY);
    noOverlap(boxes);
  });
});

describe('placeTitle', () => {
  const texts = names(3).map((id) => ({ id, content: { kind: 'text' as const, text: `Title ${id}` } }));
  const specs = specsOf(texts);

  it('centres one text in the band', () => {
    const { i1 } = placeTitle({ items: ['i1'] }, BAND, specs, 1);
    expect([midX(i1), midY(i1)]).toEqual([expect.closeTo(960), expect.closeTo(162)]);
    expect(i1!.height).toBe(110);
    expect(i1!.width).toBeLessThan(720);
  });

  it.each(['row', 'columns', 'grid'] as const)('lays three items out as %s', (layout) => {
    const boxes = placeTitle({ items: names(3), layout }, BAND, specs, 1);
    insideArea(boxes, BAND);
    noOverlap(boxes);
    expect(midY(boxes.i1)).toBeCloseTo(midY(boxes.i2));
    if (layout === 'row') expect(boxes.i2!.x - boxes.i1!.x - boxes.i1!.width).toBeCloseTo(40);
    if (layout === 'columns') expect(midX(boxes.i1)).toBeCloseTo(370.667, 2);
    if (layout === 'grid') expect(midY(boxes.i3)).toBeGreaterThan(midY(boxes.i1));
  });

  it('shrinks a box already on screen to the height of the band and keeps its shape', () => {
    const { hero } = placeTitle({ items: ['hero'] }, BAND, { hero: { size: { width: 704, height: 224 }, min: 0.4, name: 'Hero' } }, 1);
    expect(hero!.height).toBeCloseTo(172.8);
    expect(hero!.width / hero!.height).toBeCloseTo(704 / 224);
  });

  it('refuses a text too long to read in one line', () => {
    const long = [{ id: 'i1', content: { kind: 'text' as const, text: 'word '.repeat(40) } }];
    expect(() => placeTitle({ items: ['i1'] }, BAND, specsOf(long), 1)).toThrow(/1 item does not fit in the title.*Use a shorter text/);
  });
});

describe('itemSpec', () => {
  const draft = draftOf([
    ...cards(['card']),
    { id: 'stat', content: { kind: 'stat', value: 4, label: 'Teams' } },
    { id: 'detail', content: { kind: 'detail', icon: 'lucide:box', title: 'Detail', body: 'A body text.' } },
    { id: 'text', content: { kind: 'text', text: 'Hi' } },
    { id: 'shape', content: { kind: 'shape', shape: 'circle' } },
  ]);
  const spec = (id: string, form: 'whole' | 'icon' | 'title' = 'whole', unit = 1) => itemSpec(draft, id, form, unit);

  it('finds the smallest readable scale', () => {
    expect(spec('card').min).toBeCloseTo(0.601, 3);
    expect(spec('stat').min).toBe(1);
    expect(spec('detail').min).toBe(1);
    expect(spec('shape').min).toBe(0.3);
    expect(spec('card', 'icon').min).toBeCloseTo(0.24);
  });

  it('sizes an element by its form and the camera window', () => {
    expect(spec('card').size).toEqual({ width: 440, height: 140 });
    expect(spec('card', 'icon', 0.5).size).toEqual({ width: 100, height: 100 });
    expect(spec('text').size.width).toBeLessThan(200);
    expect(spec('stat', 'whole', 0.5).min).toBe(2);
    expect(() => spec('stat', 'icon')).toThrow('"stat" has no icon to show');
  });

  it('keeps a fixed-type element readable in a close window', () => {
    const specs = { stat: spec('stat', 'whole', 0.5) };
    const { stat } = placeBody({ layout: 'center', items: ['stat'] }, { x: 0, y: 0, width: 864, height: 464 }, specs, 0.5).boxes;
    expect(stat).toMatchObject({ width: 420, height: 260 });
  });
});

describe('freeArea', () => {
  const logo = { x: 96, y: 75.6, width: 200, height: 200 };

  it('leaves the largest band beside a corner logo', () => {
    const free = freeArea(FULL, [logo], 54)!;
    expect(free.x >= logo.x + logo.width || free.y >= logo.y + logo.height).toBe(true);
    expect(free.width * free.height).toBeGreaterThan(FULL.width * FULL.height * 0.5);
  });

  it('returns the area unchanged when nothing reaches into it, and null when it is full', () => {
    expect(freeArea(BODY, [{ x: 0, y: 0, width: 100, height: 100 }], 54)).toEqual(BODY);
    expect(freeArea(BODY, [FRAME], 54)).toBeNull();
  });
});

describe('assertBody', () => {
  it.each<[string, PlaceBody, RegExp]>([
    ['a field the layout does not read', { layout: 'row', items: ['a'], heights: [100] }, /"row" does not read "heights"/],
    ['a missing main', { layout: 'ring', items: ['a', 'b'] }, /"ring" needs a "main"/],
    ['an extra main', { layout: 'row', main: 'm', items: ['a'] }, /does not read "main"/],
    ['no items', { layout: 'row', items: [] }, /needs at least one item/],
    ['no columns', { layout: 'columns', columns: [] }, /needs at least one item/],
    ['size and scale', { layout: 'row', items: ['a'], size: 'large', scale: 1 }, /"size" or "scale", not both/],
    ['items and rows', { layout: 'grid', items: ['a'], rows: [['b']] }, /not both/],
    ['two items in the center', { layout: 'center', items: ['a', 'b'] }, /exactly one item, not 2/],
    ['a ring of one', { layout: 'ring', main: 'm', items: ['a'] }, /at least two items/],
    ['five columns', { layout: 'columns', columns: [['a'], ['b'], ['c'], ['d'], ['e']] }, /1 to 4 columns/],
    ['a grid of five columns', { layout: 'grid', items: ['a'], gridColumns: 5 }, /"gridColumns" is 1 to 4/],
    ['a row longer than the grid', { layout: 'grid', rows: [['a', 'b', 'c']], gridColumns: 2 }, /a row of 3 items/],
    ['a count of widths', { layout: 'row', items: ['a', 'b'], widths: [100] }, /"widths" has 1 values for 2 columns/],
    ['a count of heights', { layout: 'column', items: ['a', 'b'], heights: [40, 30, 30] }, /"heights" has 3 values for 2 rows/],
    ['a count of grid heights', { layout: 'grid', items: names(4), heights: [100] }, /"heights" has 1 values for 2 rows/],
    ['a sum that is not 100', { layout: 'row', items: ['a', 'b'], widths: [50, 40] }, /add up to 90%/],
    ['a width under 10', { layout: 'row', items: ['a', 'b'], widths: [5, 95] }, /5% in "widths" is too small/],
    ['a cell for an unlisted item', { layout: 'grid', items: ['a'], at: { b: 'top' } }, /"b" in "at" is not in "items"/],
    ['two items in one cell', { layout: 'grid', items: ['a', 'b'], at: { a: 'top', b: 'top' } }, /both in the cell "top"/],
    ['more items than cells', { layout: 'grid', items: names(5), at: { i1: 'top-left' } }, /5 items do not fit in the 4 cells/],
    ['cells with gridColumns', { layout: 'grid', items: ['a'], at: { a: 'top' }, gridColumns: 3 }, /remove "gridColumns"/],
    ['cells with rows', { layout: 'grid', rows: [['a']], at: { a: 'top' } }, /remove "rows"/],
  ])('refuses %s', (_name, body, message) => {
    expect(() => assertBody(body)).toThrow(message);
  });

  it('accepts a sum within one percent and the fields every layout reads', () => {
    expect(() => assertBody({ layout: 'row', items: ['a', 'b', 'c'], widths: [33, 33, 33], scale: 0.8, inside: {} })).not.toThrow();
  });
});

describe('tracks of one size', () => {
  it('scales the items of an even sidebar apart from its main', () => {
    const sidebar = (widths: number[]) => place({ layout: 'sidebar', main: 'i1', items: ['i2', 'i3'], widths, scale: 0.7 });
    const even = sidebar([50, 50]);
    expect(even['i2']!.width).toBeCloseTo(440 * 0.7);
    expect(even['i3']!.width).toBeCloseTo(440 * 0.7);
    expect(even['i1']!.width).toBeCloseTo(sidebar([49, 51])['i1']!.width, -2);
    expect(even['i1']!.width).toBeGreaterThan(440 * 0.7);
  });

  const widthsOf = (widths: number[]): number[] => {
    const boxes = place({ layout: 'row', items: names(widths.length), widths });
    return names(widths.length).map((id) => boxes[id]!.width);
  };

  it('counts tracks within one point of each other as equal', () => {
    // Five cards a row are tight, so their track decides their size.
    const fifths = widthsOf([20, 20, 19, 20, 21]);
    for (const width of fifths.slice(1)) expect(width).toBeCloseTo(fifths[0]!);
    const thirds = widthsOf([33, 33, 34]);
    for (const width of thirds.slice(1)) expect(width).toBeCloseTo(thirds[0]!);
    const [first, second, third] = widthsOf([19, 20, 21, 40]);
    expect(second).toBeCloseTo(first!);
    expect(third).toBeCloseTo(first!);
  });

  it('gives a track of another size its own scale, next to equal ones', () => {
    const [first, second, third] = widthsOf([18, 19, 63]);
    expect(first).toBeCloseTo(second!);
    expect(third).toBeGreaterThan(first!);
  });
});

describe('size', () => {
  const NATURAL = 440;
  const scaleOf = (body: PlaceBody, id = 'i1', area = BODY): number => place(body, area)[id]!.width / NATURAL;

  // The largest scale that fits: 3.93 in the center, 1.25 in a row of three, 0.91 in a row of four.
  it.each<[PlaceSize, number, number, number]>([
    ['small', 0.9, 0.7, 0.7],
    ['normal', 1.5, 1.149, 0.914],
    ['large', 1.75, 1.248, 0.914],
    ['hero', 2, 1.248, 0.914],
  ])('%s takes its share of the room, within its limits', (size, roomy, between, tight) => {
    expect(scaleOf({ layout: 'center', items: ['i1'], size })).toBeCloseTo(roomy, 2);
    expect(scaleOf({ layout: 'row', items: names(3), size })).toBeCloseTo(between, 2);
    expect(scaleOf({ layout: 'row', items: names(4), size })).toBeCloseTo(tight, 2);
  });

  it('lets loose texts, icons and icons over labels grow with their cell, up to a label of 56 or 72 px and an icon of 360 px', () => {
    const specs: Record<string, ItemSpec> = { i1: { size: { width: 200, height: 110 }, min: 0.3, name: 'A', font: 40, isOpen: true }, i2: { size: { width: 120, height: 120 }, min: 0.3, name: 'B', icon: 120, isOpen: true } };
    const scaleIn = (id: string, body: Partial<PlaceBody>): number => place({ layout: 'row', items: [id], ...body }, FULL, specs)[id]!.height / specs[id]!.size.height;
    expect(scaleIn('i1', {})).toBeCloseTo(1);
    expect(scaleIn('i1', { size: 'normal' })).toBeCloseTo(1.5);
    expect(scaleIn('i1', { size: 'large' })).toBeCloseTo(1.8);
    expect(scaleIn('i1', { size: 'small' })).toBeCloseTo(0.9);
    expect(scaleIn('i2', { size: 'normal' })).toBeCloseTo(3);
    expect(scaleIn('i2', { size: 'hero' })).toBeCloseTo(3);
  });

  it('gives each row of uneven rows its own scale', () => {
    const open = (id: string): [string, ItemSpec] => [id, { size: { width: 420, height: 64 }, min: 0.3, name: id, font: 33, isOpen: true }];
    const specs = Object.fromEntries(names(5).map(open));
    const boxes = place({ layout: 'grid', rows: [['i1'], ['i2', 'i3', 'i4', 'i5']], size: 'large' }, FULL, specs);
    expect((boxes.i1!.height / 64) * 33).toBeCloseTo(72);
    expect(boxes.i2!.height).toBeLessThan(boxes.i1!.height);
  });

  it('makes one of several icons over labels at least 1.3 times as large in a wider column', () => {
    const specs = Object.fromEntries(names(4).map((id): [string, ItemSpec] => [id, { size: { width: 175, height: 268 }, min: 0.3, name: id, font: 33, icon: 120, isOpen: true }]));
    for (const size of ['normal', 'large', 'hero'] as const) {
      const boxes = place({ layout: 'row', items: names(4), widths: [20, 40, 20, 20], size }, FULL, specs);
      expect(boxes.i2!.height / boxes.i1!.height).toBeGreaterThan(size === 'normal' ? 1.28 : 1);
    }
  });

  it('grows two cards in a row to one and a half times their size', () => {
    const boxes = place({ layout: 'row', items: names(2), size: 'normal' });
    expect(boxes.i1!.width).toBeCloseTo(NATURAL * 1.5);
    expect(boxes.i2!.width).toBeCloseTo(boxes.i1!.width);
  });

  it('gives each track of another width its own size, and peers one', () => {
    const boxes = place({ layout: 'columns', columns: [['i1'], ['i2', 'i3']], widths: [30, 70], size: 'normal' });
    expect(boxes.i1!.width).toBeCloseTo(506.4 * 0.92);
    expect(boxes.i2!.width).toBeCloseTo(NATURAL * 1.5);
    expect(boxes.i3!.width).toBeCloseTo(boxes.i2!.width);
  });

  it('keeps eight large items apart inside the body', () => {
    const boxes = place({ layout: 'grid', items: names(8), size: 'large' });
    insideArea(boxes, BODY);
    noOverlap(boxes);
    expect(new Set(Object.values(boxes).map((box) => Math.round(box.width))).size).toBe(1);
  });

  it('makes the main element of a sidebar large whatever the size, unless mainScale says otherwise', () => {
    const specs = { ...specsOf(cards(names(3)), 'icon'), ...specsOf(cards(['i2', 'i3'])) };
    const main = (extra: Partial<PlaceBody>) => place({ layout: 'sidebar', main: 'i1', items: ['i2', 'i3'], ...extra }, BODY, specs).i1!.width;
    // An icon without a label fills its column, a quarter of the body, up to 440 px.
    expect(main({ size: 'small' })).toBeCloseTo(422);
    expect(main({ size: 'small', widths: [20, 80] })).toBeCloseTo(337.6);
    expect(main({ size: 'small', widths: [40, 60] })).toBeCloseTo(440);
    expect(main({ size: 'small', mainScale: 1.1 })).toBeCloseTo(220);
    expect(main({})).toBeCloseTo(250);
  });

  it('sets no label larger than the title, and never under what is readable for it', () => {
    const specs = specsOf(cards(names(2)));
    const font = (size: PlaceSize, limit?: number) => (placeBody({ layout: 'row', items: names(2), size }, BODY, specs, 1, limit).boxes.i1!.width / specs.i1!.size.width) * specs.i1!.font!;
    expect(specs.i1!.font).toBeCloseTo(33.28);
    expect(font('large')).toBeGreaterThan(50);
    expect(font('large', 40)).toBeCloseTo(40);
    expect(font('normal', 5)).toBeCloseTo(20);
    const icons = specsOf(cards(names(2)), 'icon');
    expect(placeBody({ layout: 'row', items: names(2), size: 'large' }, BODY, icons, 1, 1.2).boxes.i1!.width / icons.i1!.size.width).toBeGreaterThan(1.5);
  });

  it('never asks for less than a fixed-type element can show', () => {
    const draft = draftOf([{ id: 'stat', content: { kind: 'stat', value: 4, label: 'Teams' } }]);
    const close = { x: 0, y: 0, width: 864, height: 464 };
    const { stat } = placeBody({ layout: 'center', items: ['stat'], size: 'small' }, close, { stat: itemSpec(draft, 'stat', 'whole', 0.5) }, 0.5).boxes;
    expect(stat).toMatchObject({ width: 420, height: 260 });
  });
});

describe('one item in a named cell', () => {
  const edges: Record<GridCell, [string, string]> = {
    'top-left': ['start', 'start'],
    top: ['center', 'start'],
    'top-right': ['end', 'start'],
    left: ['start', 'center'],
    center: ['center', 'center'],
    right: ['end', 'center'],
    'bottom-left': ['start', 'end'],
    bottom: ['center', 'end'],
    'bottom-right': ['end', 'end'],
  };
  const along = (start: number, room: number, size: number, edge: string) => (edge === 'start' ? start : edge === 'end' ? start + room - size : start + (room - size) / 2);

  it.each(Object.keys(edges) as GridCell[])('touches the edges that %s names', (cell) => {
    const { i1 } = place({ layout: 'grid', items: ['i1'], at: { i1: cell }, size: 'small' });
    const [x, y] = edges[cell];
    expect(i1!.x).toBeCloseTo(along(BODY.x, BODY.width, i1!.width, x));
    expect(i1!.y).toBeCloseTo(along(BODY.y, BODY.height, i1!.height, y));
  });

  it('centres each of two items in its cell', () => {
    const boxes = place({ layout: 'grid', items: names(2), at: { i1: 'top-left', i2: 'bottom-right' } });
    expect(midX(boxes.i1)).toBeCloseTo(96 + 422);
    expect(midX(boxes.i2)).toBeCloseTo(1920 - 96 - 422);
    expect(boxes.i1!.y).toBeGreaterThan(BODY.y + 1);
  });
});

describe('every layout with one to eight cards', () => {
  const body = (layout: PlaceBody['layout'], items: string[]): PlaceBody => {
    if (layout === 'columns') return { layout, columns: [items.slice(0, Math.ceil(items.length / 2)), items.slice(Math.ceil(items.length / 2))].filter((column) => column.length > 0) };
    return { layout, items, ...(layout === 'ring' || layout === 'sidebar' ? { main: 'hub' } : {}) };
  };
  const specs = specsOf(cards(['hub', ...names(8)]));
  const layouts = ['center', 'row', 'column', 'columns', 'grid', 'sidebar', 'ring'] as const;

  it.each(layouts)('%s refuses them or keeps them apart inside the area', (layout) => {
    let placed = 0;
    for (const area of [BODY, FULL]) {
      for (let count = 1; count <= 8; count += 1) {
        let boxes;
        try {
          boxes = placeBody(body(layout, names(count)), area, specs, 1).boxes;
        } catch (error) {
          expect(String(error)).toContain('"place": ');
          continue;
        }
        placed += 1;
        insideArea(boxes, area);
        noOverlap(boxes);
      }
    }
    expect(placed).toBeGreaterThan(0);
  });
});
