import { describe, expect, it } from 'vitest';
import { areaTree, parseGrid } from '../areas/parse';
import type { AreasSpec } from '../areas/types';

const where = 'Snapshot "p2"';
const label = `${where}: areas`;
const rowsOf = (lines: string[]) => lines.map((line) => line.split(' '));

const nested: AreasSpec = {
  template: ['plan', 'story'],
  rows: ['3fr', '2fr'],
  split: {
    plan: { template: ['header header header', 'now next later'], rows: ['auto', '1fr'] },
    later: { template: ['a b', 'c d'] },
  },
};

describe('parseGrid', () => {
  it('finds the cells each name covers', () => {
    const { grid, faults } = parseGrid(rowsOf(['header header', 'aside main']), label);
    expect(faults).toEqual([]);
    expect(grid?.columnCount).toBe(2);
    expect(grid?.rowCount).toBe(2);
    expect(grid?.order).toEqual(['header', 'aside', 'main']);
    expect(grid?.spans.get('header')).toEqual({ column: 0, row: 0, columnSpan: 2, rowSpan: 1 });
    expect(grid?.spans.get('aside')).toEqual({ column: 0, row: 1, columnSpan: 1, rowSpan: 1 });
    expect(grid?.spans.get('main')).toEqual({ column: 1, row: 1, columnSpan: 1, rowSpan: 1 });
  });

  it('turns a name that is no rectangle into a fault', () => {
    const fault = (name: string) => `${label}: the area "${name}" is not a rectangle; its cells must form one block.`;
    expect(parseGrid(rowsOf(['a a', 'a b']), label)).toEqual({ grid: null, faults: [fault('a')] });
    expect(parseGrid(rowsOf(['a b a']), label)).toEqual({ grid: null, faults: [fault('a')] });
  });

  it('turns ragged rows into a fault', () => {
    expect(parseGrid(rowsOf(['a b', 'c']), label).faults).toEqual([`${label}: every row of the template needs the same number of names; row 2 has 1, row 1 has 2.`]);
  });

  it('turns a bad name into a fault', () => {
    const fault = (name: string) => `${label}: "${name}" is not an area name: lower case letters, digits and "-" (aside-l).`;
    expect(parseGrid([['Main']], label).faults).toEqual([fault('Main')]);
    expect(parseGrid([['aside_l']], label).faults).toEqual([fault('aside_l')]);
    const long = 'a'.repeat(33);
    expect(parseGrid([[long]], label).faults).toEqual([fault(long)]);
    expect(parseGrid([['a'.repeat(32)]], label).faults).toEqual([]);
  });

  it('leaves "." cells empty', () => {
    const { grid } = parseGrid(rowsOf(['header header', '. main']), label);
    expect(grid?.cells).toEqual([['header', 'header'], [null, 'main']]);
    expect(grid?.order).toEqual(['header', 'main']);
  });

  it('turns a grid of only "." into a fault', () => {
    expect(parseGrid(rowsOf(['. .']), label).faults).toEqual([`${label}: the template names no area.`]);
  });
});

describe('areaTree', () => {
  it('builds the README nested example', () => {
    const { tree, faults } = areaTree(nested, where);
    expect(faults).toEqual([]);
    const node = (name: string) => tree?.byName.get(name);
    expect(['plan', 'story'].map((name) => node(name)?.level)).toEqual([1, 1]);
    expect(['header', 'now', 'next', 'later'].map((name) => [node(name)?.level, node(name)?.parent])).toEqual([[2, 'plan'], [2, 'plan'], [2, 'plan'], [2, 'plan']]);
    expect(['a', 'b', 'c', 'd'].map((name) => [node(name)?.level, node(name)?.parent])).toEqual([[3, 'later'], [3, 'later'], [3, 'later'], [3, 'later']]);
    expect(node('plan')?.parent).toBeUndefined();
    expect(node('header')?.role).toBe('header');
    expect(node('story')?.role).toBe('section');
    expect(tree?.leaves.map((leaf) => leaf.name)).toEqual(['header', 'now', 'next', 'a', 'b', 'c', 'd', 'story']);
    expect(tree?.root.areas.map((area) => area.name)).toEqual(['plan', 'story']);
    expect(node('plan')?.split?.owner).toBe('plan');
    expect(node('plan')?.split?.level).toBe(2);
    expect(node('plan')?.split?.rows).toEqual(['auto', '1fr']);
    expect(node('later')?.split?.columns).toEqual(['1fr', '1fr']);
  });

  it('uses margin 80 and gap 40 when none is given', () => {
    const { tree } = areaTree(nested, where);
    expect(tree?.margin).toBe(80);
    expect(tree?.root.gap).toBe(40);
    expect(tree?.byName.get('later')?.split?.gap).toBe(40);
    const given = areaTree({ template: 'header-main', margin: 20, gap: 10 }, where).tree;
    expect(given?.margin).toBe(20);
    expect(given?.root.gap).toBe(10);
    expect(given?.template).toBe('header-main');
  });

  it('reads roles set by hand and show', () => {
    const { tree } = areaTree({ template: ['agenda main'], roles: { agenda: 'nav' }, show: { agenda: { fill: 'neutral' } } }, where);
    expect(tree?.roles).toEqual({ agenda: 'nav', main: 'main' });
    expect(tree?.show).toEqual({ agenda: { fill: 'neutral' } });
  });

  it('turns a name in two grids into a fault', () => {
    const { tree, faults } = areaTree({ template: ['plan main'], split: { plan: { template: ['main now'] } } }, where);
    expect(tree).toBeNull();
    expect(faults).toEqual([`${where}: the area "main" is named twice; area names are unique in a picture.`]);
  });

  it('turns a fourth level into a fault', () => {
    const spec: AreasSpec = { ...nested, split: { ...nested.split, a: { template: ['x y'] } } };
    expect(areaTree(spec, where).faults).toEqual([`${where}: the area "a" is at level 3 and cannot be split; areas nest at most 3 levels.`]);
  });

  it('turns keys that name no area into faults', () => {
    expect(areaTree({ template: 'header-main', split: { aside: { template: ['a b'] } } }, where).faults).toEqual([`${where}: areas.split.aside names no area of the picture.`]);
    expect(areaTree({ template: 'header-main', roles: { agenda: 'nav' } }, where).faults).toEqual([`${where}: areas.roles.agenda names no area of the picture.`]);
    expect(areaTree({ template: 'header-main', show: { aside: false } }, where).faults).toEqual([`${where}: areas.show.aside names no area of the picture.`]);
  });

  it('allows at most 16 leaves', () => {
    const names = Array.from({ length: 17 }, (_, i) => `a${i}`).join(' ');
    expect(areaTree({ template: [names] }, where).faults).toEqual([`${where}: the picture has 17 leaf areas; at most 16.`]);
  });

  it('names the grid of a split in its faults', () => {
    expect(areaTree({ template: ['plan main'], split: { plan: { template: ['a b', 'c'] } } }, where).faults).toEqual([
      `${where}: areas.split.plan: every row of the template needs the same number of names; row 2 has 1, row 1 has 2.`,
    ]);
    expect(areaTree({ template: 'header-mian' }, where).faults[0]).toMatch(/^Snapshot "p2": areas: "header-mian" is not an area template/);
  });
});
