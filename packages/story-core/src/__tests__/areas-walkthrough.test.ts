import { describe, expect, it } from 'vitest';
import { COMPACT_HEIGHT } from '../areas/compact';
import { expandFreeScene } from '../free/helpers';

type Json = Record<string, unknown>;
type State = { x: number; y: number; width: number; height: number; opacity: number };
type Window = { start: number; end: number };

const segments = ['One.', 'Two.', 'Three.', 'Four.'].map((text, index) => ({ id: `s${index + 1}`, text }));

const templates = {
  topic: {
    tone: 'primary',
    content: {
      kind: 'panel',
      width: 400,
      height: 300,
      paper: 'dark',
      children: [
        { id: 'icon', content: { kind: 'icon', icon: '{{icon}}', shape: 'rounded' }, box: { x: 130, y: 30, width: 140, height: 140 } },
        { id: 'name', content: { kind: 'text', text: '{{name}}', style: 'title', align: 'center' }, box: { x: 20, y: 190, width: 360, height: 80 } },
      ],
    },
  },
};
const TOPICS = ['cells', 'genetics', 'ecology', 'evolution'];
const topic = (id: string) => ({ id, use: 'topic', with: { name: id, icon: 'lucide:dna' } });
const elements = [{ id: 'title', content: { kind: 'text', text: 'Biology this term', style: 'title', align: 'left' } }, ...TOPICS.map(topic), { id: 'dna', content: { kind: 'text', text: 'DNA and genes', style: 'title' } }];

const transition = (id: string, from: string, to: string, extra: Json = {}) => ({ id, fromSnapshotId: from, toSnapshotId: to, durationSeconds: 1.6, ease: 'settle', ...extra });

function scene(snapshots: Json[], extra: Json = {}): Json {
  const ids = snapshots.map((snapshot) => String(snapshot.id));
  const beats = ids.map((snapshotId, index) => ({ id: `b${index + 1}`, snapshotId, speechSegmentId: `s${index + 1}` }));
  const more = segments.slice(ids.length).map((segment) => segment.id);
  const last = beats[beats.length - 1];
  if (last && more.length > 0) Object.assign(last, { moreSegmentIds: more });
  return {
    title: 'Walkthrough',
    mode: 'free',
    templates,
    elements,
    snapshots: snapshots.map((snapshot) => ({ title: String(snapshot.id), kind: 'key', states: {}, ...snapshot })),
    beats,
    transitions: ids.slice(1).map((id, index) => transition(`t${index + 1}`, ids[index] as string, id, index === 0 ? extra : {})),
  };
}

function expanded(snapshots: Json[], extra: Json = {}) {
  const result = expandFreeScene(scene(snapshots, extra));
  const pictures = (result.scene.snapshots as Json[]) ?? [];
  const states = (id: string) => (pictures.find((snapshot) => snapshot.id === id)?.states ?? {}) as Record<string, State>;
  const timing = (id: string) => (((result.scene.transitions as Json[]) ?? []).find((each) => each.id === id)?.timing ?? {}) as Record<string, Window>;
  const area = (snapshot: string, name: string) => ((pictures.find((each) => each.id === snapshot)?.areas ?? []) as Array<{ name: string; box: State; ids?: string[] }>).find((each) => each.name === name);
  return { ...result, states, timing, area };
}

const p1 = { id: 'p1', areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { arrange: 'row', ids: TOPICS, gap: 48 } } };
const p2 = { id: 'p2', areas: { template: 'aside-main' }, walkthrough: { ids: TOPICS }, contents: { main: { ids: ['dna'] } } };

describe('walkthrough (F8)', () => {
  it('moves the topics into the aside: a column packed at the top, gap 16, all compact', () => {
    const { faults, states, area } = expanded([p1, p2]);
    expect(faults).toEqual([]);
    const aside = area('p2', 'aside');
    expect(aside?.ids).toEqual(TOPICS);
    const boxes = TOPICS.map((id) => states('p2')[id] as State);
    expect(boxes[0]?.y).toBeCloseTo(aside?.box.y ?? 0);
    boxes.forEach((box, index) => {
      expect(box.height).toBeCloseTo(COMPACT_HEIGHT);
      expect(box.x).toBeCloseTo(aside?.box.x ?? 0);
      const next = boxes[index + 1];
      if (next) expect(next.y - (box.y + box.height)).toBeCloseTo(16);
    });
  });

  it('goes into the first nav when there is no aside', () => {
    const { faults, area } = expanded([p1, { ...p2, areas: { template: 'nav-main' } }]);
    expect(faults).toEqual([]);
    expect(area('p2', 'nav')?.ids).toEqual(TOPICS);
  });

  it('gives its faults', () => {
    const at = 'Snapshot "p2"';
    expect(expanded([p1, { ...p2, walkthrough: { ids: TOPICS, to: 'main' } }]).faults).toEqual([`${at}: walkthrough goes to an aside or nav area; "main" is a main.`]);
    expect(expanded([p1, { ...p2, walkthrough: { ids: TOPICS, to: 'side' } }]).faults).toEqual([`${at}: walkthrough "to" names "side", which is no area of this picture.`]);
    expect(expanded([p1, { ...p2, contents: { aside: { ids: ['dna'] }, main: { ids: ['title'] } } }]).faults).toEqual([`${at}: contents.aside is written; walkthrough fills it.`]);
    expect(expanded([p1, { ...p2, areas: { template: 'header-main' }, contents: { main: { ids: ['dna'] } } }]).faults).toEqual([`${at}: walkthrough needs an aside or nav area; add one or name it with "to".`]);
    expect(expanded([p1, { id: 'p2', states: {}, walkthrough: { ids: TOPICS } }]).faults).toEqual([`${at}: walkthrough needs areas: an aside or a nav for the items.`]);
    expect(expanded([p1, { ...p2, walkthrough: { ids: [] } }]).faults).toEqual([`${at}: "walkthrough" is { "ids": [ … ], "to"?: "<area>" }.`]);
  });

  it('times the move: the items one after another, the detail after them', () => {
    const { faults, timing } = expanded([p1, p2]);
    expect(faults).toEqual([]);
    const windows = TOPICS.map((id) => timing('t1')[id] as Window);
    windows.forEach((window, index) => {
      const before = windows[index - 1];
      if (before) expect(window.start).toBeGreaterThan(before.start);
      expect(window.end - window.start).toBeCloseTo((windows[0]?.end ?? 0) - (windows[0]?.start ?? 0), 2);
    });
    expect(windows[0]?.start).toBe(0);
    expect(windows[3]?.end).toBeCloseTo(0.6, 2);
    expect(timing('t1').dna).toEqual({ start: 0.6, end: 1 });
  });

  it('staggers the items that enter as it does the ones that move (P5.4b, the Genetics shape)', () => {
    const zoomed = { id: 'p1', areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { arrange: 'center', ids: ['genetics'], size: 0.6 } } };
    const { faults, timing, states } = expanded([zoomed, p2]);
    expect(faults).toEqual([]);
    expect(states('p1').cells).toBeUndefined();
    const windows = TOPICS.map((id) => timing('t1')[id] as Window);
    windows.forEach((window, index) => {
      const before = windows[index - 1];
      if (before) expect(window.start, TOPICS[index]).toBeGreaterThan(before.start);
      expect(window.end - window.start).toBeCloseTo((windows[0]?.end ?? 0) - (windows[0]?.start ?? 0), 2);
    });
    expect(windows[0]?.start).toBe(0);
    expect(windows[3]?.end).toBeCloseTo(0.6, 2);
    // The parts of an item go with it, so a panel never arrives empty.
    expect(timing('t1')['cells--name']).toEqual(windows[0]);
    expect(timing('t1')['evolution--icon']).toEqual(windows[3]);
    expect(timing('t1').dna).toEqual({ start: 0.6, end: 1 });
  });

  it('keeps the stagger of a transition that has one', () => {
    const { faults, timing } = expanded([p1, p2], { stagger: { groups: [['evolution', 'ecology', 'genetics', 'cells']] } });
    expect(faults).toEqual([]);
    expect(timing('t1').cells).toEqual(timing('t1').evolution);
  });

  it('leaves the aside to D8 in the next picture', () => {
    const p3 = { id: 'p3', areas: { template: 'aside-main' }, contents: { main: { ids: ['title'] } } };
    const { faults, states, area } = expanded([p1, p2, p3]);
    expect(faults).toEqual([]);
    expect(area('p3', 'aside')?.ids).toEqual(TOPICS);
    for (const id of TOPICS) expect(states('p3')[id]).toEqual(states('p2')[id]);
  });
});
