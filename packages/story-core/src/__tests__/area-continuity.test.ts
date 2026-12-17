import { describe, expect, it } from 'vitest';
import { withKept } from '../areas/continuity';
import { areaTree, type AreaTree } from '../areas/parse';
import { resolvePicture, type ResolvedPicture } from '../areas/picture';
import type { AreaContents, AreasSpec } from '../areas/types';
import { DEMO_FRAME, type Element } from '../types';

const elements: Element[] = [
  { id: 'title', content: { kind: 'text', text: 'Plan' } },
  { id: 'note', content: { kind: 'text', text: 'Note' } },
  ...['a', 'b', 'c'].map((id): Element => ({ id, content: { kind: 'icon', icon: 'lucide:star' } })),
];

const picture = (id: string, areas: AreasSpec, contents: Record<string, unknown>, before?: ResolvedPicture): ResolvedPicture => {
  const resolved = resolvePicture({ id, areas, contents }, { elements, sizes: new Map(), frame: DEMO_FRAME, ...(before ? { before } : {}) });
  if (resolved === null || resolved.faults.length > 0) throw new Error(resolved?.faults.join('; ') ?? 'no areas');
  return resolved;
};

const treeOf = (spec: AreasSpec): AreaTree => {
  const { tree, faults } = areaTree(spec, 'Snapshot "b"');
  if (tree === null) throw new Error(faults.join('; '));
  return tree;
};

const HEADER_MAIN: AreasSpec = { template: 'header-main' };
const first = picture('a', HEADER_MAIN, { header: { ids: ['title'] }, main: { ids: ['a', 'b'] } });

describe('withKept: contents', () => {
  it('carries the header when B places only main', () => {
    const kept = withKept(treeOf(HEADER_MAIN), { main: { ids: ['c'] } }, first);
    expect(kept.kept).toEqual(['header']);
    expect(kept.contents.header).toEqual({ ids: ['title'] });
  });

  it('does not carry the header when B places its one id in main', () => {
    const kept = withKept(treeOf(HEADER_MAIN), { main: { ids: ['title', 'c'] } }, first);
    expect(kept.kept).toEqual([]);
    expect(kept.contents.header).toBeUndefined();
  });

  it('carries nothing into a picture without that area', () => {
    expect(withKept(treeOf({ template: 'aside-main' }), { main: { ids: ['c'] } }, first).kept).toEqual([]);
  });

  it('keeps B its own entry when B names the header', () => {
    const kept = withKept(treeOf(HEADER_MAIN), { header: { ids: ['note'] }, main: { ids: ['c'] } }, first);
    expect(kept.kept).toEqual([]);
    expect(kept.contents.header).toEqual({ ids: ['note'] });
  });

  it('does not carry a main left without contents', () => {
    const kept = withKept(treeOf(HEADER_MAIN), { header: { ids: ['title'] } }, first);
    expect(kept.kept).toEqual([]);
    expect(kept.contents.main).toBeUndefined();
  });

  it('does not carry an area of the same name with another role', () => {
    const spec: AreasSpec = { template: 'header-main', roles: { header: 'section' } };
    expect(withKept(treeOf(spec), { main: { ids: ['c'] } }, first).kept).toEqual([]);
  });

  it('carries a free header without the keys B places', () => {
    const before = picture('a', HEADER_MAIN, { header: { free: { title: { x: 0, y: 0, width: 0.5, height: 1 }, note: { x: 0.5, y: 0, width: 0.5, height: 1 } } }, main: { ids: ['a'] } });
    const contents: Record<string, AreaContents> = { main: { ids: ['note'] } };
    expect(withKept(treeOf(HEADER_MAIN), contents, before).contents.header).toEqual({ free: { title: { x: 0, y: 0, width: 0.5, height: 1 } } });
  });

  it('carries over two pictures', () => {
    const second = picture('b', HEADER_MAIN, { main: { ids: ['c'] } }, first);
    const third = picture('c', HEADER_MAIN, { main: { ids: ['a'] } }, second);
    expect(third.contents.header).toEqual({ ids: ['title'] });
    expect(third.stored.find((area) => area.name === 'header')?.ids).toEqual(['title']);
  });
});

describe('withKept: show', () => {
  const shown = picture('a', { ...HEADER_MAIN, show: { header: { fill: 'primary' } } }, { header: { ids: ['title'] }, main: { ids: ['a'] } });

  it('carries the show of a kept header', () => {
    expect(withKept(treeOf(HEADER_MAIN), { main: { ids: ['c'] } }, shown).show).toEqual({ header: { fill: 'primary' } });
  });

  it('stops the carry with show false', () => {
    expect(withKept(treeOf({ ...HEADER_MAIN, show: { header: false } }), { main: { ids: ['c'] } }, shown).show).toEqual({});
  });

  it('lets B its own show', () => {
    const own = { ...HEADER_MAIN, show: { header: { fill: 'accent' as const }, main: {} } };
    expect(withKept(treeOf(own), { main: { ids: ['c'] } }, shown).show).toEqual({ header: { fill: 'accent' }, main: {} });
  });
});

describe('withKept: ids placed outside contents', () => {
  it('leaves out the ids B places with its own arrange or slots', () => {
    const kept = withKept(treeOf(HEADER_MAIN), { main: { ids: ['c'] } }, first, new Set(['title']));
    expect(kept.kept).toEqual([]);
    expect(kept.contents.header).toBeUndefined();
  });

  it('reads them from the snapshot: no header is kept when B arranges the title itself', () => {
    const written = { id: 'b', areas: HEADER_MAIN, contents: { main: { ids: ['c'] } }, arrange: { ids: ['title'], layout: 'center', area: { x: 100, y: 800, width: 600, height: 200 } } };
    const resolved = resolvePicture(written, { elements, sizes: new Map(), frame: DEMO_FRAME, before: first });
    expect(resolved?.faults).toEqual([]);
    expect(resolved?.leafOf.has('title')).toBe(false);
  });
});
