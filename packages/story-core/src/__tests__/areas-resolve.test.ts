import { describe, expect, it } from 'vitest';
import { areaTree, type AreaTree } from '../areas/parse';
import { resolveAreas, type AreaLayout, type AreaNeed } from '../areas/resolve';
import type { AreasSpec } from '../areas/types';
import { measureLayout } from '../layout';

const where = 'Snapshot "p2"';
const VIEW = { x: 0, y: 0, width: 1920, height: 1080 };

const treeOf = (spec: AreasSpec): AreaTree => {
  const { tree, faults } = areaTree(spec, where);
  if (tree === null) throw new Error(faults.join('; '));
  return tree;
};

/** Needs from a table by leaf and axis; nothing else is measured. */
const needsOf = (table: Record<string, { width?: number; height?: number }>): AreaNeed => (leaf, axis) => table[leaf]?.[axis];

const boxOf = (layout: AreaLayout, name: string) => layout.areas.find((area) => area.name === name)?.box;

const expectBox = (layout: AreaLayout, name: string, [x, y, width, height]: [number, number, number, number]) => {
  const box = boxOf(layout, name);
  expect(box?.x, `${name}.x`).toBeCloseTo(x, 6);
  expect(box?.y, `${name}.y`).toBeCloseTo(y, 6);
  expect(box?.width, `${name}.width`).toBeCloseTo(width, 6);
  expect(box?.height, `${name}.height`).toBeCloseTo(height, 6);
};

describe('resolveAreas: the worked examples', () => {
  it('measures header-main with a header 110 high', () => {
    const layout = resolveAreas(treeOf({ template: 'header-main' }), VIEW, 1, needsOf({ header: { height: 110 } }), where);
    expect(layout.faults).toEqual([]);
    expectBox(layout, 'header', [80, 80, 1760, 110]);
    expectBox(layout, 'main', [80, 230, 1760, 770]);
  });

  it('measures aside-main', () => {
    const layout = resolveAreas(treeOf({ template: 'aside-main' }), VIEW, 1, needsOf({}), where);
    expectBox(layout, 'aside', [80, 80, 430, 920]);
    expectBox(layout, 'main', [550, 80, 1290, 920]);
  });

  it('measures the README nested example', () => {
    const spec: AreasSpec = {
      template: ['plan', 'story'],
      rows: ['3fr', '2fr'],
      split: {
        plan: { template: ['header header header', 'now next later'], rows: ['auto', '1fr'] },
        later: { template: ['a b', 'c d'] },
      },
    };
    const layout = resolveAreas(treeOf(spec), VIEW, 1, needsOf({ header: { height: 110 } }), where);
    expect(layout.faults).toEqual([]);
    expectBox(layout, 'plan', [80, 80, 1760, 528]);
    expectBox(layout, 'story', [80, 648, 1760, 352]);
    expectBox(layout, 'header', [80, 80, 1760, 110]);
    expectBox(layout, 'now', [80, 230, 560, 378]);
    expectBox(layout, 'next', [680, 230, 560, 378]);
    expectBox(layout, 'later', [1280, 230, 560, 378]);
    expectBox(layout, 'a', [1280, 230, 260, 169]);
    expectBox(layout, 'b', [1580, 230, 260, 169]);
    expectBox(layout, 'c', [1280, 439, 260, 169]);
    expectBox(layout, 'd', [1580, 439, 260, 169]);
    expect(layout.areas.map((area) => [area.name, area.level, area.isLeaf])).toEqual([
      ['plan', 1, false],
      ['header', 2, true],
      ['now', 2, true],
      ['next', 2, true],
      ['later', 2, false],
      ['a', 3, true],
      ['b', 3, true],
      ['c', 3, true],
      ['d', 3, true],
      ['story', 1, true],
    ]);
    expect(layout.areas.find((area) => area.name === 'a')?.parent).toBe('later');
  });

  it('scales margin and gap with the camera (D4)', () => {
    const camera = { x: 480, y: 270, width: 960, height: 540 };
    const layout = resolveAreas(treeOf({ template: 'header-main' }), camera, 0.5, needsOf({ header: { height: 55 } }), where);
    expectBox(layout, 'header', [520, 310, 880, 55]);
    expectBox(layout, 'main', [520, 385, 880, 385]);
  });
});

describe('resolveAreas: auto tracks', () => {
  it('sizes an auto column from the width need', () => {
    const layout = resolveAreas(treeOf({ template: ['nav main'], columns: ['auto', '1fr'] }), VIEW, 1, needsOf({ nav: { width: 300 } }), where);
    expectBox(layout, 'nav', [80, 80, 300, 920]);
    expectBox(layout, 'main', [420, 80, 1420, 920]);
  });

  it('takes the largest need of single-row leaves and ignores a leaf that spans two rows', () => {
    const spec: AreasSpec = { template: ['side a b', 'side c c'], columns: ['1fr', '1fr', '1fr'], rows: ['auto', '1fr'] };
    const layout = resolveAreas(treeOf(spec), VIEW, 1, needsOf({ side: { height: 600 }, a: { height: 100 }, b: { height: 150 } }), where);
    expect(boxOf(layout, 'a')?.height).toBeCloseTo(150, 6);
    expect(boxOf(layout, 'c')?.y).toBeCloseTo(80 + 150 + 40, 6);
  });

  it('asks for a height across the leaf width', () => {
    const calls: Array<[string, string, number | undefined]> = [];
    const needs: AreaNeed = (leaf, axis, across) => {
      calls.push([leaf, axis, across]);
      return leaf === 'header' ? 110 : undefined;
    };
    resolveAreas(treeOf({ template: 'compare' }), VIEW, 1, needs, where);
    expect(calls).toEqual([['header', 'height', 1760]]);
    calls.length = 0;
    resolveAreas(treeOf({ template: ['a b', 'c d'], columns: ['25%', '1fr'], rows: ['auto', '1fr'] }), VIEW, 1, needs, where);
    expect(calls).toEqual([
      ['a', 'height', 430],
      ['b', 'height', 1290],
    ]);
  });

  it('measures an auto row whose cell is a split area from what its grid needs', () => {
    const spec: AreasSpec = { template: 'header-main', split: { header: { template: ['header-title header-logo'], columns: ['3fr', '1fr'] } } };
    const needs: AreaNeed = (leaf, axis, across) => (axis === 'height' && leaf === 'header-title' ? Math.min(110, across ?? 110) : axis === 'height' && leaf === 'header-logo' ? 96 : undefined);
    const layout = resolveAreas(treeOf(spec), VIEW, 1, needs, where);
    expect(layout.faults).toEqual([]);
    expectBox(layout, 'header', [80, 80, 1760, 110]);
    expectBox(layout, 'header-title', [80, 80, 1290, 110]);
    expectBox(layout, 'header-logo', [1410, 80, 430, 110]);
    expectBox(layout, 'main', [80, 230, 1760, 770]);
  });
});

describe('resolveAreas: gaps', () => {
  it('names the grid whose gaps are longer than its length', () => {
    const layout = resolveAreas(treeOf({ template: ['a', 'b', 'c'], gap: 400, margin: 400 }), VIEW, 1, needsOf({}), where);
    expect(layout.faults).toEqual(['Snapshot "p2": areas: the gaps between the tracks (800) are longer than the area (280); use a smaller "gap" or "margin".']);
    const split = resolveAreas(treeOf({ template: ['plan main'], split: { plan: { template: ['a', 'b', 'c', 'd'], gap: 400 } } }), VIEW, 1, needsOf({}), where);
    expect(split.faults).toEqual(['Snapshot "p2": areas.split.plan: the gaps between the tracks (1200) are longer than the area (920); use a smaller "gap" or "margin".']);
  });
});

describe('resolveAreas: what a split needs (review round 2)', () => {
  it('gives each fr column of an auto column over a split what it needs', () => {
    const spec: AreasSpec = { template: ['nav main'], columns: ['auto', '1fr'], split: { nav: { template: ['nav-a nav-b'], gap: 20 } } };
    const layout = resolveAreas(treeOf(spec), VIEW, 1, needsOf({ 'nav-a': { width: 150 }, 'nav-b': { width: 250 } }), where);
    expect(boxOf(layout, 'nav-b')?.width).toBeGreaterThanOrEqual(250 - 1e-6);
    expect(boxOf(layout, 'nav-a')?.width).toBeGreaterThanOrEqual(150);
  });

  it('measures three levels: an auto row over a split whose area is split again', () => {
    const spec: AreasSpec = { template: ['top', 'body'], rows: ['auto', '1fr'], split: { top: { template: ['left right'] }, right: { template: ['r1', 'r2'] } } };
    const layout = resolveAreas(treeOf(spec), VIEW, 1, needsOf({ left: { height: 100 }, r1: { height: 60 }, r2: { height: 70 } }), where);
    expect(layout.faults).toEqual([]);
    expect(boxOf(layout, 'r2')?.height).toBeGreaterThanOrEqual(70 - 1e-6);
    expect(boxOf(layout, 'r1')?.height).toBeGreaterThanOrEqual(60);
    expect(boxOf(layout, 'left')?.height).toBeGreaterThanOrEqual(100);
  });
});

describe('resolveAreas: tracks inside a split', () => {
  it('gives tracks without sizes 1fr inside a split: an aside split into two rows fills the aside', () => {
    const layout = resolveAreas(treeOf({ template: ['aside main'], split: { aside: { template: ['aside-top', 'aside-bottom'] } } }), VIEW, 1, needsOf({}), where);
    expectBox(layout, 'aside', [80, 80, 430, 920]);
    expectBox(layout, 'aside-top', [80, 80, 430, 440]);
    expectBox(layout, 'aside-bottom', [80, 560, 430, 440]);
  });
});

describe('resolveAreas: grids', () => {
  it('records the view grid and each split with absolute spans and cells', () => {
    const spec: AreasSpec = { template: ['plan', 'story'], split: { plan: { template: ['now next'], divider: true } } };
    const layout = resolveAreas(treeOf(spec), VIEW, 1, needsOf({}), where);
    expect(layout.grids.map((grid) => grid.owner)).toEqual([null, 'plan']);
    const [view, plan] = layout.grids;
    expect(view?.box).toEqual({ x: 80, y: 80, width: 1760, height: 920 });
    expect(view?.rows).toEqual([
      { start: 80, size: 440 },
      { start: 560, size: 440 },
    ]);
    expect(view?.cells).toEqual([['plan'], ['story']]);
    expect(view?.divider).toBe(false);
    expect(plan?.columns).toEqual([
      { start: 80, size: 860 },
      { start: 980, size: 860 },
    ]);
    expect(plan?.rows).toEqual([{ start: 80, size: 440 }]);
    expect(plan?.divider).toBe(true);
    expect(plan?.gap).toBe(40);
  });

  it('passes track faults on, naming the grid', () => {
    const layout = resolveAreas(treeOf({ template: ['plan main'], split: { plan: { template: ['a b'], columns: ['5%', '1fr'] } } }), VIEW, 1, needsOf({}), where);
    expect(layout.faults).toEqual([`${where}: areas.split.plan: a "%" track must be at least 10%; "5%" is less.`]);
  });

  it('agrees with measureLayout on fr grids (D1)', () => {
    const spec: AreasSpec = { template: ['a b c', 'd e e'], columns: ['1fr', '2fr', '1fr'], rows: ['1fr', '1fr'], gap: 40 };
    const tree = treeOf(spec);
    const layout = resolveAreas(tree, VIEW, 1, needsOf({}), where);
    const measured = measureLayout(
      {
        display: 'grid',
        columns: [{ fr: 1 }, { fr: 2 }, { fr: 1 }],
        rows: [{ fr: 1 }, { fr: 1 }],
        gap: 40,
        children: tree.root.areas.map((area) => ({
          id: area.name,
          column: area.cell.column + 1,
          row: area.cell.row + 1,
          columnSpan: area.cell.columnSpan,
          rowSpan: area.cell.rowSpan,
        })),
      },
      { x: 80, y: 80, width: 1760, height: 920 },
    );
    for (const area of layout.areas) {
      const other = measured[area.name];
      expect(area.box.x).toBeCloseTo(other?.x ?? NaN, 6);
      expect(area.box.y).toBeCloseTo(other?.y ?? NaN, 6);
      expect(area.box.width).toBeCloseTo(other?.width ?? NaN, 6);
      expect(area.box.height).toBeCloseTo(other?.height ?? NaN, 6);
    }
  });
});
