import { describe, expect, it } from 'vitest';
import { AREA_MOVE_WINDOWS } from '../areas/move-timing';
import { assembleFreeScene } from '../free/assemble';
import { expandFreeScene } from '../free/helpers';

type Json = Record<string, unknown>;

const segments = [
  { id: 's1', text: 'This is the plan.' },
  { id: 's2', text: 'Three teams carry it.' },
  { id: 's3', text: 'And one more joins.' },
];

const icon = (id: string, name: string) => ({ id, content: { kind: 'icon', icon: `lucide:${name}`, shape: 'circle' } });
const elements = [{ id: 'title', content: { kind: 'text', text: 'The plan for spring' } }, icon('a', 'star'), icon('b', 'users'), icon('c', 'rocket'), icon('d', 'flag')];

const HEADER_MAIN = { template: 'header-main' };
const transition = (id: string, from: string, to: string, extra: Json = {}) => ({ id, fromSnapshotId: from, toSnapshotId: to, durationSeconds: 1, ease: 'settle', ...extra });
const beats = (ids: string[]) => ids.map((snapshotId, index) => ({ id: `b${index + 1}`, snapshotId, speechSegmentId: `s${index + 1}` }));

/** A free scene of the given pictures, one beat each (the last speaks what is left), and moves between them in order. */
const scene = (snapshots: Json[], extra: Json = {}): Json => {
  const ids = snapshots.map((snapshot) => String(snapshot.id));
  const spoken = beats(ids);
  const last = spoken[spoken.length - 1];
  const more = segments.slice(ids.length).map((segment) => segment.id);
  if (last && more.length > 0) Object.assign(last, { moreSegmentIds: more });
  return {
    title: 'Plan',
    mode: 'free',
    elements,
    snapshots: snapshots.map((snapshot) => ({ title: String(snapshot.id), kind: 'key', states: {}, ...snapshot })),
    beats: spoken,
    transitions: ids.slice(1).map((id, index) => transition(`t${index + 1}`, ids[index] as string, id)),
    ...extra,
  };
};

const expanded = (written: Json) => {
  const result = expandFreeScene(written);
  const snapshots = (result.scene.snapshots as Json[]) ?? [];
  const states = (id: string) => (snapshots.find((snapshot) => snapshot.id === id)?.states ?? {}) as Record<string, { x: number; y: number; width: number; height: number; opacity: number }>;
  const transitions = (result.scene.transitions as Json[]) ?? [];
  return { ...result, snapshots, states, transitions };
};

const first = { id: 'p1', areas: HEADER_MAIN, contents: { header: { ids: ['title'] }, main: { arrange: 'grid', ids: ['a', 'b', 'c'], columns: 2 } } };

describe('free scenes with areas: keep and assemble', () => {
  const written = scene([first, { id: 'p2', areas: HEADER_MAIN, contents: { main: { arrange: 'grid', ids: ['a', 'b', 'c', 'd'], columns: 2 } } }]);

  it('keeps the header of the picture before at the same box', () => {
    const { faults, states } = expanded(written);
    expect(faults).toEqual([]);
    expect(states('p2').title).toEqual(states('p1').title);
  });

  it('stores the areas on both snapshots and leaves no input fields', () => {
    const { snapshots } = expanded(written);
    for (const snapshot of snapshots) {
      expect(Array.isArray(snapshot.areas)).toBe(true);
      expect(snapshot.contents).toBeUndefined();
      expect((snapshot.areas as Json[]).every((area) => typeof area.name === 'string')).toBe(true);
    }
  });

  it('assembles a project without faults', () => {
    const { project, faults } = assembleFreeScene(written, segments, 'areas');
    expect(faults).toEqual([]);
    expect(project?.story.snapshots.map((snapshot) => snapshot.areas?.map((area) => area.name))).toEqual([
      ['header', 'main'],
      ['header', 'main'],
    ]);
  });
});

describe('free scenes with areas: moves between pictures', () => {
  const second = { id: 'p2', areas: { template: 'aside-main' }, contents: { aside: { arrange: 'column', ids: ['a', 'b', 'c'] }, main: { ids: ['d'] } } };

  it('moves the items into the aside and times the move by D11', () => {
    const { faults, states, transitions } = expanded(scene([first, second]));
    expect(faults).toEqual([]);
    const aside = { x: 80, width: 430 };
    for (const id of ['a', 'b', 'c']) {
      const box = states('p2')[id];
      expect(box?.x).toBeGreaterThanOrEqual(aside.x);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(aside.x + aside.width + 1e-6);
      expect(box?.width).toBeLessThan(states('p1')[id]?.width ?? 0);
    }
    expect(transitions[0]?.timing).toEqual({ title: AREA_MOVE_WINDOWS.leaving, a: AREA_MOVE_WINDOWS.moving, b: AREA_MOVE_WINDOWS.moving, c: AREA_MOVE_WINDOWS.moving, d: AREA_MOVE_WINDOWS.entering });
  });

  it('keeps a timing the transition gives one id', () => {
    const written = scene([first, second]);
    written.transitions = [transition('t1', 'p1', 'p2', { timing: { d: { start: 0, end: 0.3 } } })];
    expect(expanded(written).transitions[0]?.timing).toMatchObject({ d: { start: 0, end: 0.3 }, a: AREA_MOVE_WINDOWS.moving });
  });

  it('gives no D11 windows to a move with a stagger', () => {
    const written = scene([first, second]);
    written.transitions = [transition('t1', 'p1', 'p2', { stagger: { groups: [['a', 'b', 'c']] } })];
    const timing = expanded(written).transitions[0]?.timing as Record<string, unknown>;
    expect(timing.d).toBeUndefined();
    expect(timing.title).toBeUndefined();
  });
});

describe('free scenes with areas: reveal one by one', () => {
  const p2 = { id: 'p2', areas: HEADER_MAIN, contents: { main: { arrange: 'row', ids: ['b', 'c', 'd'] } }, reveal: 'one by one' };
  const lead = { id: 'p1', areas: HEADER_MAIN, contents: { header: { ids: ['title'] }, main: { ids: ['a'] } } };

  it('makes one step per new element of main in ids order, the kept header in none', () => {
    const written = scene([lead, p2]);
    written.beats = [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }, { id: 'b2', snapshotId: 'p2', speechSegmentId: 's2', moreSegmentIds: ['s3', 's4'] }];
    const { faults, states } = expanded(written);
    expect(faults).toEqual([]);
    expect(states('p2--step-1').b?.opacity).toBe(1);
    expect(states('p2--step-1').c?.opacity).toBe(0);
    expect(states('p2--step-2').c?.opacity).toBe(1);
    expect(states('p2--step-2').d?.opacity).toBe(0);
    expect(states('p2--step-1').title?.opacity).toBe(1);
  });

  it('faults "build" beside it', () => {
    const { faults } = expanded(scene([lead, { ...p2, build: { steps: ['b', 'c'] } }]));
    expect(faults).toContain('Snapshot "p2": write "reveal" only; "build" is its old name.');
  });

  it('faults it in a picture without areas', () => {
    const { faults } = expanded(scene([{ id: 'p1', states: { a: { x: 0, y: 0, width: 100, height: 100, opacity: 1 } }, reveal: 'one by one' }]));
    expect(faults).toEqual(['Snapshot "p1": reveal "one by one" needs areas; write { "steps": [ … ] }.']);
  });
});

describe('free scenes with areas: slots, arrange and explicit boxes', () => {
  it('gives contents slots their placeholders inside main', () => {
    const written = scene([{ id: 'p1', areas: HEADER_MAIN, contents: { header: { ids: ['title'] }, main: { arrange: 'slots', ids: ['a', 'b'], capacity: 4, name: 'seats' } } }]);
    const { faults, states, scene: out } = expanded(written);
    expect(faults).toEqual([]);
    expect((out.elements as Json[]).filter((element) => String(element.id).startsWith('seats--slot-'))).toHaveLength(4);
    const main = ((expanded(written).snapshots[0]?.areas as Json[]) ?? []).find((area) => area.name === 'main')?.box as { x: number; y: number; width: number; height: number };
    for (const id of ['seats--slot-1', 'seats--slot-4', 'a']) {
      const box = states('p1')[id];
      expect(box?.x).toBeGreaterThanOrEqual(main.x);
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(main.y + main.height + 1e-6);
    }
  });

  it('places an arrange whose area names an area as in that leaf box', () => {
    const viaArrange = expanded(scene([{ id: 'p1', areas: HEADER_MAIN, contents: { header: { ids: ['title'] } }, arrange: { ids: ['a', 'b'], layout: 'row', area: 'main' } }]));
    const viaContents = expanded(scene([{ id: 'p1', areas: HEADER_MAIN, contents: { header: { ids: ['title'] }, main: { arrange: 'row', ids: ['a', 'b'] } } }]));
    expect(viaArrange.faults).toEqual([]);
    expect(viaArrange.states('p1').b).toEqual(viaContents.states('p1').b);
  });

  it('faults an area name that is no area, and one in a picture without areas', () => {
    const nowhere = expanded(scene([{ id: 'p1', areas: HEADER_MAIN, contents: { header: { ids: ['title'] } }, arrange: { ids: ['a'], layout: 'center', area: 'nowhere' } }]));
    expect(nowhere.faults).toContain('Snapshot "p1": arrange 1: "area" names "nowhere", which is no area of this picture.');
    const free = expanded(scene([{ id: 'p1', slots: { ids: ['a'], area: 'main' } }]));
    expect(free.faults).toContain('Snapshot "p1": slots 1: "area" names "main", but the picture has no areas; give { "x", "y", "width", "height" }.');
  });

  it('faults an id placed by contents and by arrange', () => {
    const { faults } = expanded(scene([{ id: 'p1', areas: HEADER_MAIN, contents: { main: { ids: ['a'] } }, arrange: { ids: ['a'], layout: 'center', area: { x: 0, y: 0, width: 400, height: 400 } } }]));
    expect(faults).toContain('Snapshot "p1": "a" is placed by "contents" (area "main") and by "arrange"; place it once.');
  });

  it('lets a box written in states win over contents', () => {
    const box = { x: 100, y: 600, width: 200, height: 200, opacity: 1 };
    const { states } = expanded(scene([{ ...first, states: { a: box } }]));
    expect(states('p1').a).toEqual(box);
  });
});

describe('free scenes with areas: drawn parts, chain, faults', () => {
  it('adds backdrops and dividers once, with states only in the pictures that show them', () => {
    const compare = { id: 'p1', areas: { template: 'compare', show: { before: {} } }, contents: { header: { ids: ['title'] }, before: { ids: ['a'] }, after: { ids: ['b'] } } };
    const plain = { id: 'p2', areas: HEADER_MAIN, contents: { header: { ids: ['title'] }, main: { ids: ['c'] } } };
    const again = { ...compare, id: 'p3' };
    const { faults, states, scene: out } = expanded(scene([compare, plain, again]));
    expect(faults).toEqual([]);
    const ids = (out.elements as Json[]).map((element) => element.id);
    expect(ids.filter((id) => id === 'before--area')).toHaveLength(1);
    expect(ids.filter((id) => id === 'view--divider-1')).toHaveLength(1);
    expect(states('p1')['before--area']?.opacity).toBe(1);
    expect(states('p1')['view--divider-1']?.opacity).toBe(1);
    expect(states('p2')['before--area']).toBeUndefined();
    expect(states('p2')['view--divider-1']).toBeUndefined();
    expect(states('p3')['view--divider-1']).toBeDefined();
  });

  it('breaks the chain at a picture without areas', () => {
    const free = { id: 'p2', states: { d: { x: 800, y: 400, width: 200, height: 200, opacity: 1 } } };
    const third = { id: 'p3', areas: HEADER_MAIN, contents: { main: { ids: ['b'] } } };
    const { faults, snapshots } = expanded(scene([first, free, third]));
    expect(faults).toEqual([]);
    const header = ((snapshots.find((snapshot) => snapshot.id === 'p3')?.areas as Json[]) ?? []).find((area) => area.name === 'header');
    expect(header?.ids).toEqual([]);
    expect(snapshots.find((snapshot) => snapshot.id === 'p2')?.areas).toBeUndefined();
  });

  it('faults contents without areas', () => {
    const { faults } = expanded(scene([{ id: 'p1', contents: { main: { ids: ['a'] } } }]));
    expect(faults).toContain('Snapshot "p1": "contents" needs "areas": name the areas of the picture first.');
  });
});

describe('free scenes with areas: checks per area', () => {
  it('returns the empty-area fault of a picture whose main holds nothing', () => {
    const written = scene([{ id: 'p1', areas: HEADER_MAIN, contents: { header: { ids: ['title'] } }, states: { a: { x: 600, y: 300, width: 600, height: 600, opacity: 1 } } }]);
    const { faults } = assembleFreeScene(written, segments, 'areas');
    expect(faults).toContain('Picture "p1": the area "main" is empty. A main replaces what it held: place elements in it, or leave the area out.');
  });
});
