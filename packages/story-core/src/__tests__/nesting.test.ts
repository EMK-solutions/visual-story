import { describe, expect, it } from 'vitest';
import { nestingDepths, parentOrder, resolveWorldStates, toRelative, toWorld } from '../nesting';
import type { Element, ElementState } from '../types';

const group: Element = { id: 'group', content: { kind: 'group' } };
const child: Element = { id: 'child', parentId: 'group', content: { kind: 'icon', icon: 'lucide:star' } };
const grandchild: Element = { id: 'grand', parentId: 'child', content: { kind: 'icon', icon: 'lucide:moon' } };

describe('parentOrder', () => {
  it('puts parents before their children', () => {
    expect(parentOrder([grandchild, child, group]).map((item) => item.id)).toEqual(['group', 'child', 'grand']);
    expect(nestingDepths([grandchild, child, group])).toEqual({ group: 0, child: 1, grand: 2 });
  });

  it('throws on a cycle or an unknown parent', () => {
    const a: Element = { id: 'a', parentId: 'b', content: { kind: 'group' } };
    const b: Element = { id: 'b', parentId: 'a', content: { kind: 'group' } };
    expect(() => parentOrder([a, b])).toThrow(/cycle/);
    expect(() => parentOrder([child])).toThrow(/unknown parent "group"/);
  });
});

describe('toWorld and toRelative', () => {
  const parent = { x: 100, y: 200, width: 400, height: 300, opacity: 0.5 };
  const relative: ElementState = { x: 0.25, y: 0.5, width: 0.5, height: 0.25, opacity: 1 };

  it('maps fractions of the parent to world boxes and multiplies opacity', () => {
    expect(toWorld(relative, parent)).toEqual({ x: 200, y: 350, width: 200, height: 75, opacity: 0.5 });
  });

  it('round-trips a box', () => {
    const world = toWorld(relative, { ...parent, opacity: 1 });
    expect(toRelative(world, parent)).toEqual(relative);
  });

  it('gives 0 inside a parent with no size', () => {
    expect(toRelative({ x: 5, y: 5, width: 5, height: 5, opacity: 1 }, { x: 0, y: 0, width: 0, height: 0 })).toMatchObject({
      x: 0,
      width: 0,
    });
  });
});

describe('resolveWorldStates', () => {
  it('resolves attached children through every level, keeps detached boxes, and drops orphans', () => {
    const world = resolveWorldStates([group, child, grandchild], {
      group: { x: 0, y: 0, width: 1000, height: 500, opacity: 1 },
      child: { x: 0.1, y: 0.2, width: 0.5, height: 0.5, opacity: 1 },
      grand: { x: 0.5, y: 0, width: 0.5, height: 1, opacity: 1 },
    });
    expect(world.child).toEqual({ x: 100, y: 100, width: 500, height: 250, opacity: 1 });
    expect(world.grand).toEqual({ x: 350, y: 100, width: 250, height: 250, opacity: 1 });

    const detached = resolveWorldStates([group, child], {
      child: { x: 7, y: 8, width: 9, height: 10, opacity: 1, detached: true },
    });
    expect(detached.child).toEqual({ x: 7, y: 8, width: 9, height: 10, opacity: 1 });

    expect(resolveWorldStates([group, child], { child: { x: 0, y: 0, width: 1, height: 1, opacity: 1 } })).toEqual({});
  });
});
