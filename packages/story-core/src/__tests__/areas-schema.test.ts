import { describe, expect, it } from 'vitest';
import { AREA_SLOT_ENTRANCES, readAreasSpec, readContents, slotEntriesOf } from '../areas/schema';
import { SLOT_ENTRANCES } from '../free/moves';

const where = 'Snapshot "p2"';

// The README's single picture; its `main` holds a column here, as diagrams come with P5 (tested on their own below).
const single = {
  areas: { template: ['header header', 'aside main'], columns: ['24%', '1fr'], rows: ['auto', '1fr'], gap: 40 },
  contents: {
    header: { arrange: 'row', ids: ['title'] },
    aside: { arrange: 'column', ids: ['genetics', 'ecology', 'evolution'] },
    main: { arrange: 'column', ids: ['y1998', 'y2007', 'y2021'] },
  },
};

const nested = {
  areas: {
    template: ['plan', 'story'],
    rows: ['3fr', '2fr'],
    split: {
      plan: { template: ['header header header', 'now next later'], rows: ['auto', '1fr'] },
      later: { template: ['a b', 'c d'] },
    },
  },
  contents: {
    header: { arrange: 'row', ids: ['title'] },
    now: { arrange: 'column', ids: ['invoice', 'reminders'] },
    a: { ids: ['export'] },
    b: { ids: ['login'] },
    story: { free: { route: { x: 0.05, y: 0.1, width: 0.9, height: 0.8 } } },
  },
};

const contentFaults = (entry: unknown) => readContents({ main: entry }, where).faults;

describe('readAreasSpec', () => {
  it('reads the README single picture', () => {
    const { spec, faults } = readAreasSpec(single.areas, where);
    expect(faults).toEqual([]);
    expect(spec).toEqual(single.areas);
  });

  it('reads the README nested picture', () => {
    const { spec, faults } = readAreasSpec(nested.areas, where);
    expect(faults).toEqual([]);
    expect(spec?.split?.plan?.rows).toEqual(['auto', '1fr']);
    expect(spec?.split?.later?.template).toEqual(['a b', 'c d']);
  });

  it('reads a template given as a name or as rows', () => {
    expect(readAreasSpec({ template: 'header-main' }, where).spec?.template).toBe('header-main');
    expect(readAreasSpec({ template: ['header', 'main'] }, where).spec?.template).toEqual(['header', 'main']);
  });

  it('names the track path when a track is not a track', () => {
    const message = 'a track is "auto", a share like "1fr" or a percentage like "25%"';
    expect(readAreasSpec({ template: 'aside-main', columns: ['30px', '1fr'] }, where).faults).toEqual([`${where}: areas.columns.0: ${message}`]);
    expect(readAreasSpec({ template: 'aside-main', columns: ['0.5', '1fr'] }, where).faults).toEqual([`${where}: areas.columns.0: ${message}`]);
  });

  it('turns an unknown key into a fault that names it', () => {
    const { spec, faults } = readAreasSpec({ template: 'main', colums: ['1fr'] }, where);
    expect(spec).toBeNull();
    expect(faults).toHaveLength(1);
    expect(faults[0]).toMatch(/^Snapshot "p2": areas: .*colums/);
  });

  it('gives its own fault for a list', () => {
    expect(readAreasSpec(['header', 'main'], where)).toEqual({ spec: null, faults: [`${where}: "areas" is the grid of the picture: { "template", … }, not a list.`] });
  });

  it('reads show entries, false among them', () => {
    const { spec, faults } = readAreasSpec({ template: 'aside-main', show: { aside: false, main: { fill: 'primary', strength: 0.2, corners: 12 } } }, where);
    expect(faults).toEqual([]);
    expect(spec?.show).toEqual({ aside: false, main: { fill: 'primary', strength: 0.2, corners: 12 } });
  });

  it('checks roles, margin and the grids of split areas', () => {
    expect(readAreasSpec({ template: 'main', roles: { main: 'boss' } }, where).faults[0]).toMatch(/^Snapshot "p2": areas\.roles\.main: /);
    expect(readAreasSpec({ template: 'main', margin: -1 }, where).faults[0]).toMatch(/^Snapshot "p2": areas\.margin: /);
    expect(readAreasSpec({ template: ['a', 'b'], split: { a: { template: 'main', gap: 'wide' } } }, where).faults[0]).toMatch(/^Snapshot "p2": areas\.split\.a\.gap: /);
  });
});

describe('readContents', () => {
  it('reads the README contents', () => {
    expect(readContents(single.contents, where)).toEqual({ contents: single.contents, faults: [] });
    expect(readContents(nested.contents, where)).toEqual({ contents: nested.contents, faults: [] });
  });

  it('reads nothing from no contents', () => {
    expect(readContents(undefined, where)).toEqual({ contents: {}, faults: [] });
  });

  it('checks free boxes', () => {
    expect(contentFaults({ free: { a: { x: 0, y: 0, width: 1.2, height: 0.5 } } })[0]).toMatch(/^Snapshot "p2": contents\.main\.free\.a\.width: /);
    expect(contentFaults({ free: { a: { x: 0.4, y: 0, width: 0.8, height: 0.5 } } })).toEqual([
      `${where}: contents.main.free.a: a free box lies inside its area: x + width and y + height at most 1`,
    ]);
    expect(contentFaults({ free: {} })).toEqual([`${where}: contents.main.free: free places at least one element`]);
  });

  it('reads the implicit form and each arrangement with its options', () => {
    const entries = {
      a: { ids: ['x', 'y'], gap: 20, align: 'start', fit: 'fill' },
      b: { arrange: 'center', ids: ['x'], size: 0.5 },
      c: { arrange: 'row', ids: ['x', 'y'], gap: 10 },
      d: { arrange: 'column', ids: ['x'], align: 'end' },
      e: { arrange: 'grid', ids: ['x', 'y', 'z'], columns: 2 },
      f: { arrange: 'stack', ids: ['x', 'y'], offset: 30 },
      g: {
        arrange: 'slots', ids: ['x'], capacity: 12, count: 3, columns: 4, aspect: 'cell', order: 'columns', gap: 8,
        placeholders: true, placeholderTone: 'neutral', inset: 4, enter: 'fade', name: 'seats',
      },
    };
    expect(readContents(entries, where)).toEqual({ contents: entries, faults: [] });
  });

  it('turns options of another arrangement into faults', () => {
    expect(contentFaults({ arrange: 'row', ids: ['x'], offset: 10 })[0]).toMatch(/^Snapshot "p2": contents\.main: .*offset/);
    expect(contentFaults({ arrange: 'center', ids: ['x', 'y'] })).toEqual([`${where}: contents.main.ids: center holds one element; use row, column or grid for more`]);
    expect(contentFaults({ arrange: 'circle', ids: ['x'] })).toEqual([`${where}: contents.main: "arrange" must be one of center, row, column, grid, slots, stack.`]);
    expect(contentFaults({ arrange: 'grid', ids: ['x'], columns: 13 })[0]).toMatch(/^Snapshot "p2": contents\.main\.columns: /);
    expect(contentFaults({ arrange: 'slots', ids: ['x'], enter: 'fly' })[0]).toMatch(/^Snapshot "p2": contents\.main\.enter: /);
  });

  it('waits for diagrams', () => {
    expect(contentFaults({ diagram: 'timeline', ids: ['a'] })).toEqual([
      `${where}: contents.main: diagrams are not built yet; use an arrangement (center, row, column, grid, slots, stack) or free boxes.`,
    ]);
  });

  it('turns an id listed twice, or no ids, into a fault', () => {
    expect(contentFaults({ arrange: 'row', ids: ['x', 'x'] })).toEqual([`${where}: contents.main.ids: an id is listed twice`]);
    expect(contentFaults({ ids: [] })[0]).toMatch(/^Snapshot "p2": contents\.main\.ids: /);
    expect(contentFaults('title')[0]).toMatch(/^Snapshot "p2": contents\.main: /);
  });

  it('needs an object of area names', () => {
    expect(readContents(['header'], where)).toEqual({ contents: {}, faults: [`${where}: "contents" is an object of area names.`] });
    expect(readContents('header', where).faults).toEqual([`${where}: "contents" is an object of area names.`]);
  });

  it('leaves a faulty entry out and reads the others', () => {
    const { contents, faults } = readContents({ header: { ids: ['title'] }, main: { arrange: 'circle', ids: ['x'] } }, where);
    expect(contents).toEqual({ header: { ids: ['title'] } });
    expect(faults).toHaveLength(1);
  });
});

describe('slotEntriesOf', () => {
  it('returns the slots entries without arrange and ignores the rest', () => {
    const contents = { main: { arrange: 'slots', ids: ['a'], capacity: 9 }, aside: { arrange: 'column', ids: ['b'] }, header: 'title' };
    expect(slotEntriesOf(contents)).toEqual([{ ids: ['a'], capacity: 9 }]);
    expect(slotEntriesOf(undefined)).toEqual([]);
    expect(slotEntriesOf(['x'])).toEqual([]);
  });

  it('knows the slot entrances of the slots helper', () => {
    expect([...AREA_SLOT_ENTRANCES]).toEqual([...SLOT_ENTRANCES]);
  });
});
