import { describe, expect, it } from 'vitest';
import { insetBox } from '../areas/leaf-fit';
import { readContents } from '../areas/schema';
import { expandFreeScene } from '../free/helpers';

/** P4.3 (gap G3): `inset` of a `row` or `column` keeps its elements off the edges of their leaf. */

type Json = Record<string, unknown>;
type Box = { x: number; y: number; width: number; height: number; opacity: number };
interface StoredArea {
  name: string;
  box: { x: number; y: number; width: number; height: number };
}

const icon = (id: string, name: string) => ({ id, content: { kind: 'icon', icon: `lucide:${name}`, shape: 'circle' } });
const panel = (id: string) => ({ id, content: { kind: 'panel', width: 600, height: 150, paper: 'dark', children: [] } });
const elements = [{ id: 'title', content: { kind: 'text', text: 'The plan for spring', style: 'title', align: 'left' } }, panel('a'), panel('b'), panel('c'), icon('d', 'star')];

const picture = (contents: Json, areas: Json = { template: 'header-main' }) => {
  const result = expandFreeScene({
    title: 'Plan',
    elements,
    snapshots: [{ id: 'p1', title: 'Plan', kind: 'key', states: {}, areas, contents: { header: { ids: ['title'] }, ...contents } }],
    beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }],
    transitions: [],
  });
  expect(result.faults).toEqual([]);
  const snapshot = ((result.scene.snapshots as Json[]) ?? [])[0] ?? {};
  const states = (snapshot.states ?? {}) as Record<string, Box>;
  const area = (name: string) => ((snapshot.areas ?? []) as StoredArea[]).find((each) => each.name === name)?.box;
  return { states, area };
};

const inside = (box: Box | undefined, outer: { x: number; y: number; width: number; height: number } | undefined, by: number) => {
  expect(box?.x ?? 0).toBeGreaterThanOrEqual((outer?.x ?? 0) + by - 0.01);
  expect(box?.y ?? 0).toBeGreaterThanOrEqual((outer?.y ?? 0) + by - 0.01);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual((outer?.x ?? 0) + (outer?.width ?? 0) - by + 0.01);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual((outer?.y ?? 0) + (outer?.height ?? 0) - by + 0.01);
};

describe('inset of a row or column (G3)', () => {
  it('packs a column from the top of the leaf less the inset, inside it on every side', () => {
    const { states, area } = picture({ main: { arrange: 'column', ids: ['a', 'b', 'c'], align: 'start', gap: 16, inset: 40 } });
    const main = area('main');
    expect(states.a?.y).toBeCloseTo((main?.y ?? 0) + 40);
    for (const id of ['a', 'b', 'c']) inside(states[id], main, 40);
  });

  it('packs a row from the left of the leaf less the inset', () => {
    const { states, area } = picture({ main: { arrange: 'row', ids: ['a', 'b'], align: 'start', inset: 60 } });
    const main = area('main');
    expect(states.a?.x).toBeCloseTo((main?.x ?? 0) + 60);
    for (const id of ['a', 'b']) inside(states[id], main, 60);
  });

  it('spreads a column over the leaf less the inset', () => {
    const { states, area } = picture({ main: { arrange: 'column', ids: ['a', 'b'], fit: 'fill', inset: 30 } });
    const main = area('main');
    expect(states.a).toMatchObject({ x: (main?.x ?? 0) + 30, y: (main?.y ?? 0) + 30, width: (main?.width ?? 0) - 60 });
    expect((states.b?.y ?? 0) + (states.b?.height ?? 0)).toBeCloseTo((main?.y ?? 0) + (main?.height ?? 0) - 30);
  });

  it('changes nothing at 0 or when omitted', () => {
    const plain = picture({ main: { arrange: 'column', ids: ['a', 'b', 'c'], align: 'start', gap: 16 } });
    const zero = picture({ main: { arrange: 'column', ids: ['a', 'b', 'c'], align: 'start', gap: 16, inset: 0 } });
    expect(zero.states).toEqual(plain.states);
  });

  it('makes an auto row higher by the inset on both sides', () => {
    const areas = { template: ['header', 'main'], rows: ['auto', '1fr'] };
    const plain = picture({ header: { arrange: 'row', ids: ['title'] }, main: { ids: ['d'] } }, areas);
    const padded = picture({ header: { arrange: 'row', ids: ['title'], inset: 20 }, main: { ids: ['d'] } }, areas);
    expect(padded.area('header')?.height).toBeCloseTo((plain.area('header')?.height ?? 0) + 40);
  });

  it('is a field of row and column only, from 0 to 200', () => {
    expect(readContents({ main: { arrange: 'column', ids: ['a'], inset: 16 } }, 'P').faults).toEqual([]);
    expect(readContents({ main: { arrange: 'row', ids: ['a'], inset: 16 } }, 'P').faults).toEqual([]);
    expect(readContents({ main: { arrange: 'grid', ids: ['a'], inset: 16 } }, 'P').faults).not.toEqual([]);
    expect(readContents({ main: { arrange: 'center', ids: ['a'], inset: 16 } }, 'P').faults).not.toEqual([]);
    expect(readContents({ main: { arrange: 'column', ids: ['a'], inset: -1 } }, 'P').faults).not.toEqual([]);
    expect(readContents({ main: { arrange: 'column', ids: ['a'], inset: 201 } }, 'P').faults).not.toEqual([]);
  });

  it('never shrinks a leaf by more than a third on a side', () => {
    expect(insetBox({ x: 0, y: 0, width: 90, height: 300 }, 100)).toEqual({ x: 30, y: 30, width: 30, height: 240 });
  });
});
