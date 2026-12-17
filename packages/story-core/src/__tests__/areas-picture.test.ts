import { describe, expect, it } from 'vitest';
import { resolvePicture, withExplicitBoxes, type PictureContext } from '../areas/picture';
import { DEMO_FRAME, type Element, type ElementState } from '../types';

const text = (id: string, words: string): Element => ({ id, content: { kind: 'text', text: words } });
const icon = (id: string): Element => ({ id, content: { kind: 'icon', icon: 'lucide:star' } });
const elements: Element[] = [text('title', 'Biology since 1998'), icon('genetics'), icon('ecology'), icon('evolution'), text('y1998', '1998'), text('y2007', '2007'), text('y2021', '2021')];
const context: PictureContext = { elements, sizes: new Map(), frame: DEMO_FRAME };

// The README's single picture; its `main` holds a column, as diagrams come with P5.
const single = {
  id: 'p2',
  areas: { template: ['header header', 'aside main'], columns: ['24%', '1fr'], rows: ['auto', '1fr'], gap: 40 },
  contents: {
    header: { arrange: 'row', ids: ['title'] },
    aside: { arrange: 'column', ids: ['genetics', 'ecology', 'evolution'] },
    main: { arrange: 'column', ids: ['y1998', 'y2007', 'y2021'] },
  },
};

type Box = { x: number; y: number; width: number; height: number };
const SLACK = 1e-6;
const inside = (inner: Box, outer: Box): boolean =>
  inner.x >= outer.x - SLACK && inner.y >= outer.y - SLACK && inner.x + inner.width <= outer.x + outer.width + SLACK && inner.y + inner.height <= outer.y + outer.height + SLACK;

describe('resolvePicture', () => {
  it('measures the README single picture: stored areas with ids, boxes inside their leaves', () => {
    const picture = resolvePicture(single, context);
    expect(picture?.faults).toEqual([]);
    expect(picture?.stored.map((area) => [area.name, area.role, area.level, area.ids])).toEqual([
      ['header', 'header', 1, ['title']],
      ['aside', 'aside', 1, ['genetics', 'ecology', 'evolution']],
      ['main', 'main', 1, ['y1998', 'y2007', 'y2021']],
    ]);
    const boxes = picture?.boxes() ?? {};
    for (const area of picture?.stored ?? []) {
      for (const id of area.ids ?? []) expect(inside(boxes[id] as Box, area.box), `${id} in ${area.name}`).toBe(true);
    }
    expect(picture?.leafOf.get('ecology')).toBe('aside');
    expect(picture?.stored.find((area) => area.name === 'header')?.box.height).toBe(110);
  });

  it('lays the areas in the camera window', () => {
    const camera = { x: 480, y: 270, width: 960, height: 540 };
    const picture = resolvePicture({ ...single, camera }, context);
    expect(picture?.faults).toEqual([]);
    for (const area of picture?.stored ?? []) expect(inside(area.box, camera), area.name).toBe(true);
    expect(picture?.stored[0]?.box.x).toBe(520);
  });

  it('stores split areas without ids', () => {
    const picture = resolvePicture({ id: 'p1', areas: { template: ['plan', 'story'], split: { plan: { template: 'a b' } } }, contents: { a: { ids: ['genetics'] } } }, context);
    expect(picture?.stored.map((area) => [area.name, area.ids])).toEqual([
      ['plan', undefined],
      ['a', ['genetics']],
      ['b', []],
      ['story', []],
    ]);
    expect('ids' in (picture?.stored[0] ?? {})).toBe(false);
  });

  it('is null for a snapshot without areas', () => {
    expect(resolvePicture({ id: 'p1', states: {} }, context)).toBeNull();
  });

  it('carries the faults of the schema, the tree and the contents and leaves the rest empty', () => {
    const schema = resolvePicture({ id: 'p2', areas: { template: 'main', colums: [] } }, context);
    expect(schema?.faults[0]).toMatch(/^Snapshot "p2": areas/);
    const tree = resolvePicture({ id: 'p2', areas: { template: 'header-mian' } }, context);
    expect(tree?.faults[0]).toMatch(/^Snapshot "p2": areas: "header-mian" is not an area template/);
    const contents = resolvePicture({ id: 'p2', areas: { template: 'main' }, contents: { main: { ids: ['ghost'] } } }, context);
    expect(contents?.faults).toEqual(['Snapshot "p2": contents.main names elements that do not exist: ghost.']);
    expect(contents).toMatchObject({ areas: [], grids: [], contents: {}, show: {}, slots: [], stored: [], drawn: { elements: [], states: {} } });
    expect(contents?.boxes()).toEqual({});
  });

  it('faults an element whose id the engine uses for an area', () => {
    const picture = resolvePicture({ id: 'p2', areas: { template: 'aside-main', show: { aside: {} } } }, { ...context, elements: [...elements, icon('aside--area')] });
    expect(picture?.faults).toEqual(['Snapshot "p2": "aside--area" is a name the engine uses for areas; rename the element.']);
  });

  it('stores a kept header in B when A is passed as before', () => {
    const first = resolvePicture({ id: 'a', areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { ids: ['genetics'] } } }, context);
    const second = resolvePicture({ id: 'b', areas: { template: 'header-main' }, contents: { main: { ids: ['ecology'] } } }, { ...context, ...(first ? { before: first } : {}) });
    expect(second?.stored.find((area) => area.name === 'header')?.ids).toEqual(['title']);
    expect(second?.boxes().title).toEqual(first?.boxes().title);
  });
});

describe('withExplicitBoxes', () => {
  const computed = { a: { x: 10, y: 20, width: 100, height: 50 } };

  it('lets a full written box win', () => {
    const written: Record<string, ElementState> = { a: { x: 1, y: 2, width: 3, height: 4, opacity: 0.5 } };
    expect(withExplicitBoxes(written, computed)).toEqual({ a: { x: 1, y: 2, width: 3, height: 4, opacity: 0.5 } });
  });

  it('keeps a written opacity on the computed box', () => {
    const written = { a: { opacity: 0.4 } } as unknown as Record<string, ElementState>;
    expect(withExplicitBoxes(written, computed)).toEqual({ a: { ...computed.a, opacity: 0.4 } });
  });

  it('replaces a written x alone and sets opacity 1', () => {
    const written = { a: { x: 999, value: 3 } } as unknown as Record<string, ElementState>;
    expect(withExplicitBoxes(written, computed)).toEqual({ a: { ...computed.a, value: 3, opacity: 1 } });
  });
});
