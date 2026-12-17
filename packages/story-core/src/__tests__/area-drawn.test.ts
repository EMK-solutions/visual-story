import { describe, expect, it } from 'vitest';
import { drawnParts } from '../areas/drawn';
import { areaTree, type AreaTree } from '../areas/parse';
import { resolveAreas, type AreaLayout } from '../areas/resolve';
import type { AreaShow, AreasSpec } from '../areas/types';

const where = 'Snapshot "p1"';
const VIEW = { x: 0, y: 0, width: 1920, height: 1080 };

const measured = (spec: AreasSpec, unit = 1, view = VIEW): { tree: AreaTree; layout: AreaLayout } => {
  const { tree, faults } = areaTree(spec, where);
  if (tree === null) throw new Error(faults.join('; '));
  return { tree, layout: resolveAreas(tree, view, unit, () => 110 * unit, where) };
};

const drawn = (spec: AreasSpec, show: Record<string, AreaShow> = spec.show ?? {}, unit = 1, view = VIEW) => {
  const { tree, layout } = measured(spec, unit, view);
  return { ...drawnParts(tree, layout, show, unit), layout };
};

const boxOf = (layout: AreaLayout, name: string) => layout.areas.find((area) => area.name === name)?.box;

describe('drawnParts: backdrops', () => {
  it('draws a plate behind a shown area with the defaults', () => {
    const { elements, states, layout } = drawn({ template: 'aside-main', show: { aside: {} } });
    expect(elements).toEqual([
      { id: 'aside--area', tone: 'neutral', content: { kind: 'plate' }, look: { surface: 'flat', shadow: 'none', corners: 24, fill: { tone: 'neutral', strength: 0.12 } } },
    ]);
    expect(states['aside--area']).toEqual({ ...boxOf(layout, 'aside'), opacity: 1 });
  });

  it('takes fill, strength and corners from the entry', () => {
    const { elements } = drawn({ template: 'aside-main', show: { aside: { fill: 'primary', strength: 0.3, corners: 0 } } });
    expect(elements[0]).toMatchObject({ tone: 'primary', look: { corners: 0, fill: { tone: 'primary', strength: 0.3 } } });
  });

  it('draws a backdrop behind a split area', () => {
    const spec: AreasSpec = { template: ['plan', 'story'], split: { plan: { template: 'a b' } }, show: { plan: {} } };
    const { states, layout } = drawn(spec);
    expect(states['plan--area']).toEqual({ ...boxOf(layout, 'plan'), opacity: 1 });
  });

  it('draws nothing for show false', () => {
    expect(drawn({ template: 'aside-main' }, { aside: false }).elements).toEqual([]);
  });
});

describe('drawnParts: dividers', () => {
  it('draws one line between before and after in compare, over the second row only', () => {
    const { elements, states, layout } = drawn({ template: 'compare' });
    expect(elements).toEqual([{ id: 'view--divider-1', tone: 'neutral', content: { kind: 'shape', shape: 'line' } }]);
    const before = boxOf(layout, 'before');
    const after = boxOf(layout, 'after');
    const line = states['view--divider-1'];
    expect(line?.width).toBe(4);
    expect((line?.x ?? 0) + 2).toBeCloseTo(((before?.x ?? 0) + (before?.width ?? 0) + (after?.x ?? 0)) / 2, 6);
    expect(line?.y).toBeCloseTo(before?.y ?? 0, 6);
    expect(line?.height).toBeCloseTo(before?.height ?? 0, 6);
  });

  it('scales the width by the unit', () => {
    const { states } = drawn({ template: 'compare' }, {}, 0.5, { x: 480, y: 270, width: 960, height: 540 });
    expect(states['view--divider-1']?.width).toBe(2);
  });

  it('draws no divider when the grid turns it off', () => {
    expect(drawn({ template: 'compare', divider: false }).elements).toEqual([]);
  });

  it('draws one line over both rows beside an area that spans them', () => {
    const { states, layout } = drawn({ template: ['a b', 'a c'], divider: true });
    const a = boxOf(layout, 'a');
    expect(Object.keys(states)).toEqual(['view--divider-1']);
    expect(states['view--divider-1']?.y).toBeCloseTo(a?.y ?? 0, 6);
    expect(states['view--divider-1']?.height).toBeCloseTo(a?.height ?? 0, 6);
  });

  it('draws one line over the first row only when the second row is one area', () => {
    const { states, layout } = drawn({ template: ['a b', 'c c'], divider: true });
    expect(Object.keys(states)).toEqual(['view--divider-1']);
    expect(states['view--divider-1']?.height).toBeCloseTo(boxOf(layout, 'a')?.height ?? 0, 6);
  });

  it('names the dividers of a split grid by its area', () => {
    const spec: AreasSpec = { template: ['plan story'], divider: true, split: { plan: { template: 'a b', divider: true } } };
    expect(drawn(spec).elements.map((element) => element.id)).toEqual(['view--divider-1', 'plan--divider-1']);
  });
});
