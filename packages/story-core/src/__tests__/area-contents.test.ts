import { describe, expect, it } from 'vitest';
import { placeContents, type PlaceInput } from '../areas/contents';
import type { AreaContents, ResolvedArea } from '../areas/types';
import { arranged } from '../free/arrange';
import type { Element } from '../types';

const where = 'Snapshot "p2"';

const leaf = (name: string, box: ResolvedArea['box'], extra: Partial<ResolvedArea> = {}): ResolvedArea => ({ name, role: 'section', level: 1, box, isLeaf: true, ...extra });

const MAIN = leaf('main', { x: 80, y: 230, width: 1760, height: 770 }, { role: 'main' });
const TALL = leaf('aside', { x: 80, y: 80, width: 430, height: 920 }, { role: 'aside' });

const icon = (id: string): Element => ({ id, content: { kind: 'icon', icon: 'lucide:star' } });
const shape = (id: string): Element => ({ id, content: { kind: 'shape', shape: 'rounded' } });
const elements: Element[] = [icon('a'), icon('b'), icon('c'), shape('s1'), shape('s2'), shape('s3'), { id: 'panel', content: { kind: 'plate' } }, { id: 'kid', parentId: 'panel', content: { kind: 'icon', icon: 'lucide:star' } }];

const place = (contents: Record<string, AreaContents>, extra: Partial<PlaceInput> = {}) =>
  placeContents({ leaves: [MAIN, TALL], contents, elements, sizes: new Map(), unit: 1, where, ...extra });

const boxOnly = (state: { x: number; y: number; width: number; height: number } | undefined) => (state ? { x: state.x, y: state.y, width: state.width, height: state.height } : undefined);

describe('placeContents: arrangements', () => {
  it('places a row of three icons as arrange does with the same area and gap', () => {
    const placement = place({ main: { arrange: 'row', ids: ['a', 'b', 'c'] } });
    const expected = arranged({}, [{ ids: ['a', 'b', 'c'], layout: 'row', area: MAIN.box, gap: 40 }], elements);
    expect(placement.faults).toEqual([]);
    for (const id of ['a', 'b', 'c']) expect(placement.boxes[id]).toEqual(boxOnly(expected[id]));
  });

  it('shrinks the area of a center with size about its centre', () => {
    const placement = place({ main: { arrange: 'center', ids: ['s1'], size: 0.5 } });
    expect(placement.boxes.s1).toEqual({ x: 80 + 440, y: 230 + 192.5, width: 880, height: 385 });
  });

  it('centres one id without arrange', () => {
    const box = place({ main: { ids: ['a'] } }).boxes.a;
    expect(box?.width).toBeCloseTo(770, 6);
    expect(box?.x).toBeCloseTo(80 + (1760 - 770) / 2, 6);
    expect(box?.y).toBeCloseTo(230, 6);
  });

  it('sets out three ids without arrange as a row in a wide leaf and as a column in a tall one', () => {
    const wide = place({ main: { ids: ['s1', 's2', 's3'] } }).boxes;
    expect(new Set([wide.s1?.y, wide.s2?.y, wide.s3?.y]).size).toBe(1);
    expect(wide.s2?.x).toBeGreaterThan(wide.s1?.x ?? 0);
    const tall = place({ aside: { ids: ['s1', 's2', 's3'] } }).boxes;
    expect(new Set([tall.s1?.x, tall.s2?.x, tall.s3?.x]).size).toBe(1);
    expect(tall.s2?.y).toBeGreaterThan(tall.s1?.y ?? 0);
  });

  it('places a grid with two columns', () => {
    const { boxes } = place({ main: { arrange: 'grid', ids: ['s1', 's2', 's3'], columns: 2 } });
    expect(boxes.s1).toEqual({ x: 80, y: 230, width: 860, height: 365 });
    expect(boxes.s2?.x).toBeCloseTo(980, 6);
    expect(boxes.s3).toEqual({ x: 80, y: 635, width: 860, height: 365 });
  });

  it('leaves the unshown out of a row, so the others share it', () => {
    const { boxes } = place({ main: { arrange: 'row', ids: ['s1', 's2', 's3'] } }, { shown: new Set(['s1', 's3']) });
    expect(Object.keys(boxes).sort()).toEqual(['s1', 's3']);
    expect(boxes.s1?.width).toBeCloseTo(860, 6);
    expect(boxes.s3?.x).toBeCloseTo(980, 6);
  });
});

describe('placeContents: stack, slots, free', () => {
  it('steps a stack of three by the offset, all the same size', () => {
    const { boxes, faults } = place({ main: { arrange: 'stack', ids: ['s1', 's2', 's3'] } });
    expect(faults).toEqual([]);
    expect(boxes.s1).toEqual({ x: 80, y: 230, width: 1712, height: 722 });
    expect(boxes.s2).toEqual({ x: 104, y: 254, width: 1712, height: 722 });
    expect(boxes.s3).toEqual({ x: 128, y: 278, width: 1712, height: 722 });
  });

  it('scales the offset of a stack by the unit', () => {
    const { boxes } = place({ main: { arrange: 'stack', ids: ['s1', 's2'] } }, { unit: 0.5 });
    expect((boxes.s2?.x ?? 0) - (boxes.s1?.x ?? 0)).toBeCloseTo(12, 6);
  });

  it('faults a stack that does not fit its area', () => {
    const small = leaf('main', { x: 0, y: 0, width: 40, height: 40 });
    const placement = placeContents({ leaves: [small], contents: { main: { arrange: 'stack', ids: ['s1', 's2', 's3'] } }, elements, sizes: new Map(), unit: 1, where });
    expect(placement.faults).toEqual([`${where}: contents.main: 3 elements do not fit in a stack in this area; use fewer or a smaller "offset".`]);
    expect(placement.boxes).toEqual({});
    expect(placement.idsByLeaf).toEqual({});
  });

  it('turns slots into an entry of the slots helper with the leaf box and scaled lengths, without boxes', () => {
    const placement = place({ main: { arrange: 'slots', ids: ['a', 'b'], capacity: 6, gap: 30, inset: 10, name: 'seats' } }, { unit: 0.5 });
    expect(placement.boxes).toEqual({});
    expect(placement.slots).toEqual([{ ids: ['a', 'b'], capacity: 6, name: 'seats', area: MAIN.box, gap: 15, inset: 5 }]);
    expect(placement.idsByLeaf).toEqual({ main: ['a', 'b'] });
  });

  it('gives slots the helper defaults for gap and inset', () => {
    expect(place({ main: { arrange: 'slots', ids: ['a'] } }).slots).toEqual([{ ids: ['a'], area: MAIN.box, gap: 24, inset: 0 }]);
  });

  it('turns free shares into world boxes', () => {
    const { boxes, idsByLeaf } = place({ main: { free: { b: { x: 0.5, y: 0, width: 0.5, height: 1 }, a: { x: 0, y: 0.1, width: 0.25, height: 0.5 } } } });
    expect(boxes.a).toEqual({ x: 80, y: 230 + 77, width: 440, height: 385 });
    expect(boxes.b).toEqual({ x: 960, y: 230, width: 880, height: 770 });
    expect(idsByLeaf).toEqual({ main: ['b', 'a'] });
  });

  it('keeps the ids order of each leaf', () => {
    expect(place({ main: { arrange: 'row', ids: ['c', 'a'] }, aside: { ids: ['b'] } }).idsByLeaf).toEqual({ main: ['c', 'a'], aside: ['b'] });
  });
});

describe('placeContents: faults', () => {
  it('faults a key that names no area and one that names a split area', () => {
    const split: ResolvedArea = { name: 'plan', role: 'section', level: 1, box: MAIN.box, isLeaf: false };
    const placement = placeContents({ leaves: [MAIN, split], contents: { nowhere: { ids: ['a'] }, plan: { ids: ['b'] } }, elements, sizes: new Map(), unit: 1, where });
    expect(placement.faults).toEqual([
      `${where}: contents.nowhere names no area of the picture.`,
      `${where}: contents.plan: the area "plan" is split into areas; place elements in its areas.`,
    ]);
  });

  it('knows a split area as the parent of a leaf', () => {
    const child = leaf('now', MAIN.box, { level: 2, parent: 'plan' });
    const placement = placeContents({ leaves: [child], contents: { plan: { ids: ['a'] } }, elements, sizes: new Map(), unit: 1, where });
    expect(placement.faults).toEqual([`${where}: contents.plan: the area "plan" is split into areas; place elements in its areas.`]);
  });

  it('faults unknown ids and children of a composite; the leaf places nothing', () => {
    const placement = place({ main: { arrange: 'row', ids: ['a', 'ghost', 'kid'] }, aside: { ids: ['b'] } });
    expect(placement.faults).toEqual([`${where}: contents.main names elements that do not exist: ghost.`, `${where}: contents.main: "kid" lies on "panel"; place "panel" instead.`]);
    expect(Object.keys(placement.boxes)).toEqual(['b']);
    expect(placement.idsByLeaf).toEqual({ aside: ['b'] });
  });

  it('faults an id placed in two leaves', () => {
    const placement = place({ main: { ids: ['a'] }, aside: { ids: ['a', 'b'] } });
    expect(placement.faults).toEqual([`${where}: "a" is placed in the areas "main" and "aside"; place it once.`]);
    expect(placement.idsByLeaf).toEqual({ main: ['a'] });
  });
});
