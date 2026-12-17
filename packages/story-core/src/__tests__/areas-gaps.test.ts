import { describe, expect, it } from 'vitest';
import { assembleFreeScene } from '../free/assemble';
import { designFaults } from '../free/design-faults';
import { expandFreeScene } from '../free/helpers';
import { resolveTimeline, stateAt } from '../timeline';
import { DEMO_FRAME, type Project } from '../types';

type Json = Record<string, unknown>;
type State = { x: number; y: number; width: number; height: number; opacity: number; counting?: boolean; countFrom?: number };

const segments = ['One.', 'Two.', 'Three.', 'Four.', 'Five.'].map((text, index) => ({ id: `s${index + 1}`, text }));

const transition = (id: string, from: string, to: string) => ({ id, fromSnapshotId: from, toSnapshotId: to, durationSeconds: 1, ease: 'settle' });

function scene(elements: Json[], snapshots: Json[], spoken = segments, extra: Json = {}): Json {
  const ids = snapshots.map((snapshot) => String(snapshot.id));
  const beats = ids.map((snapshotId, index) => ({ id: `b${index + 1}`, snapshotId, speechSegmentId: `s${index + 1}` }));
  const more = spoken.slice(ids.length).map((segment) => segment.id);
  const last = beats[beats.length - 1];
  if (last && more.length > 0) Object.assign(last, { moreSegmentIds: more });
  return {
    title: 'Gaps',
    mode: 'free',
    elements,
    snapshots: snapshots.map((snapshot) => ({ title: String(snapshot.id), kind: 'key', states: {}, ...snapshot })),
    beats,
    transitions: ids.slice(1).map((id, index) => transition(`t${index + 1}`, ids[index] as string, id)),
    ...extra,
  };
}

function expanded(written: Json) {
  const result = expandFreeScene(written);
  const pictures = (result.scene.snapshots as Json[]) ?? [];
  const states = (id: string) => (pictures.find((snapshot) => snapshot.id === id)?.states ?? {}) as Record<string, State>;
  const elements = (result.scene.elements as Json[]) ?? [];
  return { ...result, states, elements };
}

function assembled(written: Json, spoken = segments): Project {
  const { project, faults } = assembleFreeScene(written, spoken, 'gaps');
  expect(faults.filter((fault) => !fault.startsWith('Picture'))).toEqual([]);
  if (!project) throw new Error('no project');
  return project;
}

const figure = (id: string, value: number, label: string) => ({ id, content: { kind: 'figure', value, label } });
const word = (id: string, text: string) => ({ id, content: { kind: 'text', text, style: 'title' } });

describe('G9: a counting figure counts once in a reveal', () => {
  const three = segments.slice(0, 3);
  const reveal = (order: string[]) =>
    scene(
      [figure('sales', 120, 'Sales'), word('north', 'North'), word('south', 'South')],
      [{ id: 'p1', areas: { template: 'main' }, contents: { main: { arrange: 'row', ids: order } }, states: { sales: { counting: true } }, reveal: 'one by one' }],
      three,
    );

  it('keeps counting only in the picture where the figure arrives (step 1)', () => {
    const { faults, states } = expanded(reveal(['sales', 'north', 'south']));
    expect(faults).toEqual([]);
    expect(states('p1--step-1').sales?.counting).toBe(true);
    expect(states('p1--step-2').sales?.counting).toBeUndefined();
    expect(states('p1').sales?.counting).toBeUndefined();
  });

  it('shows the final value in the holds of steps 2 and 3', () => {
    const project = assembled(reveal(['sales', 'north', 'south']), three);
    const holds = resolveTimeline(project).segments.filter((segment) => segment.kind === 'hold');
    for (const hold of holds.slice(1)) {
      const middle = hold.startSeconds + hold.durationSeconds / 2;
      const sales = stateAt(project, middle).elements.find((element) => element.elementId === 'sales');
      expect(sales?.counted, hold.snapshotId).toBeUndefined();
    }
  });

  it('counts in step 2 only for a figure that arrives in step 2', () => {
    const { faults, states } = expanded(reveal(['north', 'sales', 'south']));
    expect(faults).toEqual([]);
    expect(states('p1--step-1').sales?.counting).toBeUndefined();
    expect(states('p1--step-2').sales?.counting).toBe(true);
    expect(states('p1').sales?.counting).toBeUndefined();
  });
});

describe('G2: an area backdrop may change its shape', () => {
  const plate = (id: string) => ({ id, tone: 'neutral', content: { kind: 'plate' } });
  const project = (id: string): Project =>
    ({
      schemaVersion: 2,
      frame: DEMO_FRAME,
      story: {
        elements: [plate(id)],
        snapshots: [
          { id: 'p1', title: 'One', kind: 'key', states: { [id]: { x: 200, y: 200, width: 800, height: 400, opacity: 1 } } },
          { id: 'p2', title: 'Two', kind: 'key', states: { [id]: { x: 200, y: 200, width: 800, height: 600, opacity: 1 } } },
        ],
      },
    }) as unknown as Project;
  const shapeFaults = (id: string) => designFaults(project(id)).filter((fault) => fault.includes('changes its shape'));

  it('gives no shape fault for a backdrop whose ratio changes by 1.5, and still one for a light panel', () => {
    expect(shapeFaults('now--area')).toEqual([]);
    expect(shapeFaults('now--area-2')).toEqual([]);
    expect(shapeFaults('board')).toHaveLength(1);
  });
});

/** Tiles of one template, and a larger panel of another. */
const tileTemplates = {
  tile: { tone: 'primary', content: { kind: 'panel', width: 400, height: 120, paper: 'dark', children: [{ id: 'name', content: { kind: 'text', text: '{{name}}', style: 'title', align: 'left' }, box: { x: 20, y: 20, width: 360, height: 80 } }] } },
  big: { tone: 'accent', content: { kind: 'panel', width: 400, height: 200, paper: 'dark', children: [{ id: 'name', content: { kind: 'text', text: '{{name}}', style: 'title', align: 'left' }, box: { x: 20, y: 40, width: 360, height: 100 } }] } },
};
const tile = (id: string, use = 'tile') => ({ id, use, with: { name: id.toUpperCase() } });

describe('G10: packed tiles of one template share one size', () => {
  const columns = { template: ['left mid right'], columns: ['50%', '25%', '1fr'] };
  const written = (left: Json, mid: Json, right: Json, areas: Json = columns) => ({
    ...scene([tile('t1'), tile('t2'), tile('t3'), tile('t4'), tile('t5'), tile('wide', 'big')], [{ id: 'p1', areas, contents: { left, mid, right } }]),
    templates: tileTemplates,
  });
  const packed = (ids: string[]) => ({ arrange: 'column', ids, align: 'start', gap: 16 });

  it('gives the tiles of a 50% and a 25% leaf one width and height, the smaller', () => {
    const { faults, states } = expanded(written(packed(['t1', 't2']), packed(['t3', 't4']), { arrange: 'column', ids: ['t5'] }));
    expect(faults).toEqual([]);
    const boxes = ['t1', 't2', 't3', 't4'].map((id) => states('p1')[id] as State);
    for (const box of boxes) expect([box.width, box.height]).toEqual([boxes[2]?.width, boxes[2]?.height].map((value) => expect.closeTo(value ?? 0)));
    expect((boxes[0]?.width ?? 0) / (boxes[0]?.height ?? 1)).toBeCloseTo(400 / 120);
  });

  it('packs the leaf again: from the top, gap kept', () => {
    const { states, scene: result } = expanded(written(packed(['t1', 't2']), packed(['t3', 't4']), { ids: ['t5'] }));
    const left = ((result.snapshots as Json[])[0]?.areas as Array<{ name: string; box: State }>).find((area) => area.name === 'left')?.box;
    const [t1, t2] = [states('p1').t1, states('p1').t2] as State[];
    expect(t1?.y).toBeCloseTo(left?.y ?? 0);
    expect(t1?.x).toBeCloseTo(left?.x ?? 0);
    expect((t2?.y ?? 0) - ((t1?.y ?? 0) + (t1?.height ?? 0))).toBeCloseTo(16);
  });

  it('leaves spread columns and panels of other sizes their own', () => {
    const wideRight = { template: ['left mid right'], columns: ['30%', '20%', '1fr'] };
    const { faults, states } = expanded(written(packed(['wide', 't1']), packed(['t3', 't4']), { arrange: 'column', ids: ['t5'] }, wideRight));
    expect(faults).toEqual([]);
    expect(states('p1').t5?.width).toBeGreaterThan((states('p1').t3?.width ?? 0) + 1);
    expect((states('p1').wide?.width ?? 0) / (states('p1').wide?.height ?? 1)).toBeCloseTo(2);
    expect(states('p1').wide?.width).toBeGreaterThan((states('p1').t3?.width ?? 0) + 1);
  });
});

describe('G11: a nested header has a smaller line', () => {
  const areas = { template: 'header-main', split: { main: { template: ['header-x', 'x-list'], rows: ['auto', '1fr'] } } };
  const written = scene([word('title', 'Our plan this quarter'), word('label', 'Now'), word('item', 'Food drive')], [{ id: 'p1', areas, contents: { header: { ids: ['title'] }, 'header-x': { ids: ['label'] }, 'x-list': { ids: ['item'] } } }]);

  it('gives a lone text at most 88 high in a level-2 header, up to 110 at level 1; the auto row is 88', () => {
    const { faults, states, scene: result } = expanded(written);
    expect(faults).toEqual([]);
    expect(states('p1').label?.height).toBeCloseTo(88);
    expect(states('p1').title?.height).toBeCloseTo(110);
    const stored = (result.snapshots as Json[])[0]?.areas as Array<{ name: string; level: number; box: State }>;
    expect(stored.find((area) => area.name === 'header-x')).toMatchObject({ level: 2, box: { height: 88 } });
  });
});

describe('a title card: a lone text in a main leaf that is the whole view', () => {
  it('gives it a line of 200, centred, still one line', () => {
    const { faults, states } = expanded(scene([word('title', 'Our story')], [{ id: 'p1', areas: { template: 'main' }, contents: { main: { ids: ['title'] } } }]));
    expect(faults).toEqual([]);
    const title = states('p1').title;
    expect(title?.height).toBeCloseTo(200);
    expect((title?.y ?? 0) + (title?.height ?? 0) / 2).toBeCloseTo(540);
  });

  it('keeps 110 for a lone text in main beside a header', () => {
    const { faults, states } = expanded(scene([word('title', 'Our story'), word('note', 'Since 1999')], [{ id: 'p1', areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { ids: ['note'] } } }]));
    expect(faults).toEqual([]);
    expect(states('p1').note?.height).toBeCloseTo(110);
  });

  it('is still capped by the width its words need', () => {
    const long = 'A very long opening title that has to fit across the whole frame';
    const { states } = expanded(scene([word('title', long)], [{ id: 'p1', areas: { template: 'main' }, contents: { main: { ids: ['title'] } } }]));
    expect(states('p1').title?.height ?? 0).toBeLessThan(200);
  });
});

describe('G12: numbers side by side share one width', () => {
  const figures = [figure('f1', 3, 'Churn'), figure('f2', 1200, 'New customers'), figure('f3', 24, 'Revenue')];
  const widthOf = (elements: Json[], id: string) => ((elements.find((element) => element.id === id)?.content ?? {}) as { width?: number }).width;

  it('gives three figures in one slots entry the widest one width', () => {
    const { faults, elements } = expanded(scene(figures, [{ id: 'p1', areas: { template: 'main' }, contents: { main: { arrange: 'slots', ids: ['f1', 'f2', 'f3'], capacity: 3 } } }]));
    expect(faults).toEqual([]);
    const widths = ['f1', 'f2', 'f3'].map((id) => widthOf(elements, id));
    expect(widths[0]).toBeGreaterThan(0);
    expect(new Set(widths).size).toBe(1);
  });

  it('leaves figures in two leaves, one with its own width, and an answer without contents alone', () => {
    const two = expanded(scene(figures, [{ id: 'p1', areas: { template: ['left right'] }, contents: { left: { ids: ['f1'] }, right: { ids: ['f2'] } } }]));
    expect(two.faults).toEqual([]);
    expect([widthOf(two.elements, 'f1'), widthOf(two.elements, 'f2')]).toEqual([undefined, undefined]);
    const own = [figure('f1', 3, 'Churn'), figure('f2', 1200, 'New customers'), { id: 'f3', content: { kind: 'figure', value: 24, label: 'Revenue', width: 900 } }];
    const mixed = expanded(scene(own, [{ id: 'p1', areas: { template: 'main' }, contents: { main: { arrange: 'row', ids: ['f1', 'f2', 'f3'] } } }]));
    expect(widthOf(mixed.elements, 'f3')).toBe(900);
    expect(widthOf(mixed.elements, 'f1')).toBe(widthOf(mixed.elements, 'f2'));
    const box = (x: number) => ({ x, y: 300, width: 500, height: 400, opacity: 1 });
    const free = expanded(scene(figures, [{ id: 'p1', states: { f1: box(100), f2: box(700), f3: box(1300) } }]));
    expect(['f1', 'f2', 'f3'].map((id) => widthOf(free.elements, id))).toEqual([undefined, undefined, undefined]);
  });
});
