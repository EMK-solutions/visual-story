import { describe, expect, it } from 'vitest';
import { readContents } from '../areas/schema';
import { ROLE_FACTS, TITLE_CARD_LINE } from '../areas/roles';
import { assembleFreeScene } from '../free/assemble';
import { DESIGN_LIMITS } from '../free/design-faults';
import { expandFreeScene } from '../free/helpers';
import { textSize } from '../verbs/children';

/** P4.1b: a text alone in a leaf (G4), `row` and `column` packed at one end (G8), `"one by one"` in main and sections only (G1). */

type Json = Record<string, unknown>;
type Box = { x: number; y: number; width: number; height: number; opacity: number };
interface StoredArea {
  name: string;
  role: string;
  box: { x: number; y: number; width: number; height: number };
}

const text = (id: string, words: string, extra: Json = {}) => ({ id, content: { kind: 'text', text: words, style: 'title', align: 'center', ...extra } });
const icon = (id: string, name: string) => ({ id, content: { kind: 'icon', icon: `lucide:${name}`, shape: 'circle' } });
const elements = [
  text('title', 'The plan for spring', { align: 'left' }),
  text('label-now', 'Now'),
  text('label-next', 'Next'),
  text('label-later', 'Later'),
  icon('a', 'star'),
  icon('b', 'users'),
  icon('c', 'rocket'),
  icon('d', 'flag'),
];

const segments = [
  { id: 's1', text: 'This is the plan.' },
  { id: 's2', text: 'Three teams carry it.' },
  { id: 's3', text: 'And one more joins.' },
];

/** One key picture spoken by one beat over the given segments. */
const scene = (snapshot: Json, spoken = ['s1', 's2', 's3']): Json => ({
  title: 'Plan',
  elements,
  snapshots: [{ id: 'p1', title: 'Plan', kind: 'key', states: {}, ...snapshot }],
  beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: spoken[0], ...(spoken.length > 1 ? { moreSegmentIds: spoken.slice(1) } : {}) }],
  transitions: [],
});

const expanded = (written: Json) => {
  const result = expandFreeScene(written);
  expect(result.faults).toEqual([]);
  const snapshots = (result.scene.snapshots as Json[]) ?? [];
  const find = (id: string) => snapshots.find((snapshot) => snapshot.id === id);
  const states = (id: string) => (find(id)?.states ?? {}) as Record<string, Box>;
  const area = (id: string, name: string) => ((find(id)?.areas ?? []) as StoredArea[]).find((each) => each.name === name);
  return { snapshots, states, area };
};

const COLUMNS = {
  template: ['header header header', 'now next later'],
  split: {
    now: { template: ['header-now', 'now-list'], rows: ['auto', '1fr'], gap: 24 },
    next: { template: ['header-next', 'next-list'], rows: ['auto', '1fr'], gap: 24 },
    later: { template: ['header-later', 'later-list'], rows: ['auto', '1fr'], gap: 24 },
  },
};
const LABELS = { header: { ids: ['title'] }, 'header-now': { ids: ['label-now'] }, 'header-next': { ids: ['label-next'] }, 'header-later': { ids: ['label-later'] } };

describe('a text alone in a leaf (G4)', () => {
  it('takes the box of a header leaf, without fit: "fill"', () => {
    const { states, area } = expanded(scene({ areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { ids: ['a'] } } }, ['s1']));
    const header = area('p1', 'header')?.box;
    expect(states('p1').title).toMatchObject({ x: header?.x, y: header?.y, width: header?.width, height: header?.height });
  });

  it('gives the column labels a readable height, and the picture no text fault', () => {
    const written = scene({ areas: COLUMNS, contents: { ...LABELS, 'now-list': { ids: ['a'] }, 'next-list': { ids: ['b'] }, 'later-list': { ids: ['c'] } } }, ['s1']);
    const { states, area } = expanded(written);
    for (const column of ['now', 'next', 'later']) {
      const leaf = area('p1', `header-${column}`)?.box;
      const label = states('p1')[`label-${column}`];
      expect(label?.width).toBeCloseTo(leaf?.width ?? 0);
      expect(label?.height).toBeGreaterThanOrEqual(DESIGN_LIMITS.textHeight);
    }
    const { faults } = assembleFreeScene({ ...written, beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1', moreSegmentIds: ['s2', 's3'] }] }, segments, 'labels');
    expect(faults.filter((fault) => /text too small|cut off/.test(fault))).toEqual([]);
  });

  it('is at most the title card line in a main leaf that is the whole view, centred from top to bottom (F16)', () => {
    const { states, area } = expanded(scene({ areas: { template: 'main' }, contents: { main: { ids: ['title'] } } }, ['s1']));
    const main = area('p1', 'main')?.box;
    const title = states('p1').title;
    expect(title?.height).toBeCloseTo(TITLE_CARD_LINE);
    expect(title?.width).toBeCloseTo(main?.width ?? 0);
    expect((title?.y ?? 0) + (title?.height ?? 0) / 2).toBeCloseTo((main?.y ?? 0) + (main?.height ?? 0) / 2);
  });

  it('shrinks long words in a narrow leaf down to the floor, then cuts them (TM P6.4)', () => {
    const long = 'A long sentence that does not fit at full height';
    const written = { ...scene({ areas: { template: 'aside-main' }, contents: { aside: { ids: ['title'] }, main: { ids: ['a'] } } }, ['s1']), elements: [text('title', long), icon('a', 'star')] };
    const { states, area } = expanded(written);
    const aside = area('p1', 'aside')?.box;
    const title = states('p1').title;
    // Before TM P6.4 the title shrank to about 30 high so its words fit the aside (431 wide). The lead approved the floor of answer A:
    // it keeps 80 and its words are cut.
    expect(title?.height).toBeCloseTo(DESIGN_LIMITS.textHeight, 6);
    expect(title?.height).toBeLessThan(ROLE_FACTS.aside.autoTextHeight);
    expect(textSize(long, title?.height ?? 0).width).toBeGreaterThan((aside?.width ?? 0) + 1);
  });

  it('keeps the natural box when the entry names a fit', () => {
    const { states, area } = expanded(scene({ areas: { template: 'header-main' }, contents: { header: { ids: ['title'], fit: 'contain' }, main: { ids: ['a'] } } }, ['s1']));
    expect(states('p1').title?.width).toBeLessThan(area('p1', 'header')?.box.width ?? 0);
  });
});

describe('row and column packed at one end (G8)', () => {
  const aside = (align?: string) =>
    expanded(scene({ areas: { template: 'aside-main' }, contents: { aside: { arrange: 'column', ids: ['a', 'b'], gap: 20, ...(align ? { align } : {}) }, main: { ids: ['c'] } } }, ['s1']));

  it('spreads over the leaf by default, as before', () => {
    const spread = aside();
    const leaf = spread.area('p1', 'aside')?.box;
    expect(spread.states('p1').a?.y).toBeGreaterThan((leaf?.y ?? 0) + 1);
    expect(aside('spread').states('p1')).toEqual(spread.states('p1'));
  });

  it('stacks from the top with "start", each at its spread size, gap apart', () => {
    const spread = aside().states('p1');
    const { states, area } = aside('start');
    const leaf = area('p1', 'aside')?.box;
    const [a, b] = [states('p1').a, states('p1').b];
    expect(a?.y).toBeCloseTo(leaf?.y ?? 0);
    expect(a?.x).toBeCloseTo(leaf?.x ?? 0);
    expect(a?.height).toBeCloseTo(spread.a?.height ?? 0);
    expect(b?.y).toBeCloseTo((a?.y ?? 0) + (a?.height ?? 0) + 20);
  });

  it('packs at the bottom with "end" and in the middle with "center"', () => {
    const end = aside('end');
    const leaf = end.area('p1', 'aside')?.box;
    const bottom = (box: Box | undefined) => (box?.y ?? 0) + (box?.height ?? 0);
    expect(bottom(end.states('p1').b)).toBeCloseTo((leaf?.y ?? 0) + (leaf?.height ?? 0));
    const center = aside('center').states('p1');
    const above = (center.a?.y ?? 0) - (leaf?.y ?? 0);
    const below = (leaf?.y ?? 0) + (leaf?.height ?? 0) - bottom(center.b);
    expect(above).toBeCloseTo(below);
  });

  it('packs a row from the left with "start"', () => {
    const { states, area } = expanded(scene({ areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { arrange: 'row', ids: ['a', 'b'], align: 'start' } } }, ['s1']));
    const main = area('p1', 'main')?.box;
    expect(states('p1').a?.x).toBeCloseTo(main?.x ?? 0);
    expect(states('p1').b?.x).toBeCloseTo((states('p1').a?.x ?? 0) + (states('p1').a?.width ?? 0) + 40);
  });

  it('accepts "spread" for row and column only', () => {
    expect(readContents({ main: { arrange: 'column', ids: ['a'], align: 'spread' } }, 'P').faults).toEqual([]);
    expect(readContents({ main: { arrange: 'row', ids: ['a'], align: 'spread' } }, 'P').faults).toEqual([]);
    expect(readContents({ main: { arrange: 'grid', ids: ['a'], align: 'spread' } }, 'P').faults).not.toEqual([]);
  });
});

describe('"one by one" reveals main and sections only (G1)', () => {
  it('shows a new header at once in a first picture and makes steps of main', () => {
    const written = scene({ areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { arrange: 'row', ids: ['a', 'b', 'c'] } }, reveal: 'one by one' });
    const { states, snapshots } = expanded(written);
    expect(snapshots.map((snapshot) => snapshot.id)).toEqual(['p1--step-1', 'p1--step-2', 'p1']);
    expect(states('p1--step-1').title?.opacity).toBe(1);
    expect(states('p1--step-1').a?.opacity).toBe(1);
    expect(states('p1--step-1').b?.opacity).toBe(0);
  });

  it('shows new section headers and an aside at once, and reveals the section lists in reading order', () => {
    const contents = { ...LABELS, 'now-list': { ids: ['a'] }, 'next-list': { ids: ['b'] }, 'later-list': { ids: ['c'] } };
    const { states, snapshots } = expanded(scene({ areas: COLUMNS, contents, reveal: 'one by one' }));
    expect(snapshots.map((snapshot) => snapshot.id)).toEqual(['p1--step-1', 'p1--step-2', 'p1']);
    for (const id of ['title', 'label-now', 'label-next', 'label-later', 'a']) expect(states('p1--step-1')[id]?.opacity).toBe(1);
    expect(states('p1--step-1').b?.opacity).toBe(0);
    expect(states('p1--step-2').c?.opacity).toBe(0);
  });

  it('shows the elements of an aside and a footer at once', () => {
    const footer = { ...scene({}), elements: [...elements, text('note', 'Source: our team', { style: undefined })] };
    const written = {
      ...footer,
      snapshots: [{ id: 'p1', title: 'Plan', kind: 'key', states: {}, areas: { template: ['aside main', 'footer footer'] }, contents: { aside: { ids: ['d'] }, main: { arrange: 'row', ids: ['a', 'b', 'c'] }, footer: { ids: ['note'] } }, reveal: 'one by one' }],
    };
    const { states, snapshots } = expanded(written);
    expect(snapshots).toHaveLength(3);
    expect(states('p1--step-1').d?.opacity).toBe(1);
    expect(states('p1--step-1').note?.opacity).toBe(1);
    expect(states('p1--step-1').b?.opacity).toBe(0);
  });
});
