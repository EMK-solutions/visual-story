import { describe, expect, it } from 'vitest';
import { readContents } from '../areas/schema';
import { DIAGRAMS } from '../areas/diagram';
import { assembleFreeScene } from '../free/assemble';
import { expandFreeScene } from '../free/helpers';
import { VERTICAL_FRAME, type Frame } from '../types';

type Json = Record<string, unknown>;
type State = { x: number; y: number; width: number; height: number; opacity: number; draw?: number };

const WHERE = 'Snapshot "p1"';
const AT = `${WHERE}: contents.main`;

const segments = ['One.', 'Two.', 'Three.', 'Four.', 'Five.', 'Six.'].map((text, index) => ({ id: `s${index + 1}`, text }));

/** One template for every panel: an icon over a name. */
const templates = {
  card: {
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

/** The org chart's two panels (story 9): a lead over people. */
const people = {
  lead: { tone: 'primary', content: { kind: 'panel', width: 640, height: 220, paper: 'dark', children: [{ id: 'name', content: { kind: 'text', text: '{{name}}', style: 'title', align: 'left' }, box: { x: 210, y: 34, width: 410, height: 80 } }] } },
  person: { tone: 'accent', content: { kind: 'panel', width: 400, height: 180, paper: 'dark', children: [{ id: 'name', content: { kind: 'text', text: '{{name}}', style: 'title', align: 'left' }, box: { x: 160, y: 28, width: 224, height: 64 } }] } },
};

const ICONS = ['star', 'users', 'rocket', 'flag', 'leaf', 'truck', 'heart', 'bell'];
const card = (id: string, index: number) => ({ id, use: 'card', with: { name: id.toUpperCase(), icon: `lucide:${ICONS[index % ICONS.length]}` } });
const cards = (ids: readonly string[]) => ids.map(card);
const title = { id: 'title', content: { kind: 'text', text: 'The plan', style: 'title', align: 'left' } };

const transition = (id: string, from: string, to: string) => ({ id, fromSnapshotId: from, toSnapshotId: to, durationSeconds: 1, ease: 'settle' });

/** A free scene of the given pictures, one beat each (the last speaks what is left). */
function scene(elements: Json[], snapshots: Json[]): Json {
  const ids = snapshots.map((snapshot) => String(snapshot.id));
  const beats = ids.map((snapshotId, index) => ({ id: `b${index + 1}`, snapshotId, speechSegmentId: `s${index + 1}` }));
  const more = segments.slice(ids.length).map((segment) => segment.id);
  const last = beats[beats.length - 1];
  if (last && more.length > 0) Object.assign(last, { moreSegmentIds: more });
  return {
    title: 'Diagrams',
    mode: 'free',
    templates,
    elements,
    snapshots: snapshots.map((snapshot) => ({ title: String(snapshot.id), kind: 'key', states: {}, ...snapshot })),
    beats,
    transitions: ids.slice(1).map((id, index) => transition(`t${index + 1}`, ids[index] as string, id)),
  };
}

function expanded(written: Json, frame?: Frame) {
  const result = expandFreeScene(written, frame ? { frame } : {});
  const snapshots = (result.scene.snapshots as Json[]) ?? [];
  const elements = (result.scene.elements as Json[]) ?? [];
  const states = (id: string) => (snapshots.find((snapshot) => snapshot.id === id)?.states ?? {}) as Record<string, State>;
  const stored = (id: string) => (snapshots.find((snapshot) => snapshot.id === id)?.areas ?? []) as Array<{ name: string; box: State; ids?: string[] }>;
  const transitions = (result.scene.transitions as Json[]) ?? [];
  const connectors = elements.filter((element) => (element.content as Json).kind === 'connector');
  return { ...result, snapshots, elements, states, stored, transitions, connectors };
}

/** A picture of `header-main` with the title in the header and `main` in main. */
const picture = (id: string, main: Json, extra: Json = {}): Json => ({ id, areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main }, ...extra });

const inside = (box: State, area: State): boolean =>
  box.x >= area.x - 0.5 && box.y >= area.y - 0.5 && box.x + box.width <= area.x + area.width + 0.5 && box.y + box.height <= area.y + area.height + 0.5;
const centre = (box: State) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

describe('diagrams: the schema', () => {
  const fault = (entry: Json) => readContents({ main: entry }, WHERE).faults;

  it.each([
    [{ diagram: 'flow' }, `${AT}: a flow lists its items in "ids".`],
    [{ diagram: 'timeline', ids: ['a', 'b'], main: 'm' }, `${AT}: a timeline has no "main".`],
    [{ diagram: 'cycle', ids: ['a', 'b', 'c'], inputs: ['i'] }, `${AT}: a cycle has no "inputs".`],
    [{ diagram: 'flow', ids: ['a', 'b'], outputs: ['o'] }, `${AT}: a flow has no "outputs".`],
    [{ diagram: 'tree', ids: ['a', 'b'] }, `${AT}: a tree needs "main" and "ids".`],
    [{ diagram: 'hub', main: 'm' }, `${AT}: a hub needs "main" and "ids".`],
    [{ diagram: 'tree', main: 'm', ids: ['a', 'b'], inputs: ['i'] }, `${AT}: a tree has no "inputs".`],
    [{ diagram: 'hub', main: 'm', ids: ['a', 'b'], outputs: ['o'] }, `${AT}: a hub has no "outputs".`],
    [{ diagram: 'in-out', main: 'm', inputs: ['i'] }, `${AT}: an in-out needs "main", "inputs" and "outputs".`],
    [{ diagram: 'in-out', main: 'm', inputs: ['i'], outputs: ['o'], ids: ['a'] }, `${AT}: an in-out has no "ids".`],
    [{ diagram: 'tree', main: 'm', ids: ['a', 'b'], direction: 'down' }, `${AT}: only a flow or a timeline has a "direction".`],
    [{ diagram: 'tree', main: 'a', ids: ['a', 'b'] }, `${AT}: "a" is listed twice.`],
    [{ diagram: 'in-out', main: 'm', inputs: ['i'], outputs: ['i'] }, `${AT}: "i" is listed twice.`],
  ])('%j gives its fault', (entry, text) => {
    expect(fault(entry)).toEqual([text]);
  });

  it('refuses an unknown field', () => {
    const faults = fault({ diagram: 'flow', ids: ['a', 'b'], arrows: true });
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain(AT);
    expect(faults[0]).toContain('arrows');
  });

  it('names the six diagrams for an unknown one, and no longer says they are not built', () => {
    const faults = fault({ diagram: 'venn', ids: ['a', 'b'] });
    expect(faults).toEqual([`${AT}: "diagram" must be one of flow, timeline, tree, hub, cycle, in-out.`]);
    expect(DIAGRAMS).toEqual(['flow', 'timeline', 'tree', 'hub', 'cycle', 'in-out']);
    expect(fault({ diagram: 'flow', ids: ['a', 'b'] })).toEqual([]);
    expect(faults.join(' ')).not.toContain('not built yet');
  });
});

describe('diagrams: placement and lines', () => {
  it('places a flow of three across main, in order, with arrows', () => {
    const { faults, states, stored, connectors } = expanded(scene([title, ...cards(['a', 'b', 'c'])], [picture('p1', { diagram: 'flow', ids: ['a', 'b', 'c'] })]));
    expect(faults).toEqual([]);
    const main = stored('p1').find((area) => area.name === 'main');
    const s = states('p1');
    for (const id of ['a', 'b', 'c']) expect(inside(s[id] as State, main?.box as State)).toBe(true);
    expect(s.a!.x).toBeLessThan(s.b!.x);
    expect(s.b!.x).toBeLessThan(s.c!.x);
    expect(s.b!.y).toBeCloseTo(s.a!.y, 3);
    expect(s.c!.y).toBeCloseTo(s.a!.y, 3);
    expect(main?.ids).toEqual(['a', 'b', 'c']);
    expect(connectors.map((element) => [element.id, (element.content as Json).arrow])).toEqual([
      ['a--b', 'end'],
      ['b--c', 'end'],
    ]);
  });

  it('places a flow down when its direction says so', () => {
    const { faults, states } = expanded(scene([title, ...cards(['a', 'b', 'c'])], [{ id: 'p1', areas: { template: 'main' }, contents: { main: { diagram: 'flow', ids: ['a', 'b', 'c'], direction: 'down' } } }]));
    expect(faults).toEqual([]);
    const s = states('p1');
    expect(s.a!.y).toBeLessThan(s.b!.y);
    expect(s.b!.y).toBeLessThan(s.c!.y);
  });

  it('places a timeline of five on one line, joined by plain lines', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'];
    const { faults, states, connectors } = expanded(scene([title, ...cards(ids)], [picture('p1', { diagram: 'timeline', ids })]));
    expect(faults).toEqual([]);
    const s = states('p1');
    for (const id of ids) expect(s[id]!.y).toBeCloseTo(s.a!.y, 3);
    ids.slice(1).forEach((id, index) => expect(s[id]!.x).toBeGreaterThan(s[ids[index] as string]!.x));
    expect(connectors.map((element) => element.id)).toEqual(['a--b--line', 'b--c--line', 'c--d--line', 'd--e--line']);
    expect(connectors.every((element) => (element.content as Json).arrow === 'none')).toBe(true);
  });

  it('refuses a timeline of eight stops: a fault, no project', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const written = scene([title, ...cards(ids)], [picture('p1', { diagram: 'timeline', ids })]);
    const { faults } = expanded(written);
    expect(faults.some((text) => text.startsWith(`${AT}:`) && text.includes('at most 7 stops'))).toBe(true);
    expect(assembleFreeScene(written, segments, 'diagrams').project).toBeNull();
  });

  it('places a tree: main above its items, elbow lines', () => {
    const elements = [title, { id: 'm', use: 'lead', with: { name: 'Dana' } }, ...['a', 'b', 'c'].map((id) => ({ id, use: 'person', with: { name: id.toUpperCase() } }))];
    const written = { ...scene(elements, [picture('p1', { diagram: 'tree', main: 'm', ids: ['a', 'b', 'c'] })]), templates: { ...templates, ...people } };
    const { faults, states, stored, connectors } = expanded(written);
    expect(faults).toEqual([]);
    const s = states('p1');
    for (const id of ['a', 'b', 'c']) expect(s.m!.y + s.m!.height).toBeLessThan(s[id]!.y);
    expect(s.b!.y).toBeCloseTo(s.a!.y, 3);
    expect(s.c!.y).toBeCloseTo(s.a!.y, 3);
    expect(connectors.map((element) => element.id)).toEqual(['m--a--elbow--line', 'm--b--elbow--line', 'm--c--elbow--line']);
    expect(connectors.every((element) => (element.content as Json).route === 'elbow')).toBe(true);
    expect(stored('p1').find((area) => area.name === 'main')?.ids).toEqual(['m', 'a', 'b', 'c']);
  });

  it('places a hub of four around main, without lines unless asked', () => {
    const elements = [title, ...cards(['m', 'a', 'b', 'c', 'd'])];
    const hub = { diagram: 'hub', main: 'm', ids: ['a', 'b', 'c', 'd'] };
    const plain = expanded(scene(elements, [picture('p1', hub)]));
    expect(plain.faults).toEqual([]);
    expect(plain.connectors).toEqual([]);
    const main = plain.stored('p1').find((area) => area.name === 'main')?.box as State;
    const hubCentre = centre(plain.states('p1').m as State);
    expect(Math.abs(hubCentre.x - centre(main).x)).toBeLessThan(main.width * 0.05);
    expect(Math.abs(hubCentre.y - centre(main).y)).toBeLessThan(main.height * 0.05);
    const arrows = expanded(scene(elements, [picture('p1', { ...hub, lines: 'arrows' })]));
    expect(arrows.connectors.map((element) => element.id)).toEqual(['m--a', 'm--b', 'm--c', 'm--d']);
  });

  it('joins a cycle of four round, and refuses a cycle of two', () => {
    const ids = ['a', 'b', 'c', 'd'];
    const { faults, connectors } = expanded(scene([title, ...cards(ids)], [picture('p1', { diagram: 'cycle', ids })]));
    expect(faults).toEqual([]);
    expect(connectors.map((element) => [(element.content as Json).fromId, (element.content as Json).toId])).toEqual([
      ['a', 'b'],
      ['b', 'c'],
      ['c', 'd'],
      ['d', 'a'],
    ]);
    const two = expanded(scene([title, ...cards(['a', 'b'])], [picture('p1', { diagram: 'cycle', ids: ['a', 'b'] })]));
    expect(two.faults.some((text) => text.startsWith(`${AT}:`) && text.includes('cycle'))).toBe(true);
  });

  it('places an in-out: inputs left of main, the output right of it', () => {
    const { faults, states, connectors } = expanded(scene([title, ...cards(['i1', 'i2', 'm', 'o'])], [picture('p1', { diagram: 'in-out', main: 'm', inputs: ['i1', 'i2'], outputs: ['o'] })]));
    expect(faults).toEqual([]);
    const s = states('p1');
    expect(s.i1!.x + s.i1!.width).toBeLessThan(s.m!.x);
    expect(s.i2!.x + s.i2!.width).toBeLessThan(s.m!.x);
    expect(s.m!.x + s.m!.width).toBeLessThan(s.o!.x);
    expect(connectors.map((element) => element.id)).toEqual(['i1--m', 'i2--m', 'm--o']);
  });

  it('draws no connector with lines "none"', () => {
    const { faults, connectors } = expanded(scene([title, ...cards(['a', 'b', 'c'])], [picture('p1', { diagram: 'flow', ids: ['a', 'b', 'c'], lines: 'none' })]));
    expect(faults).toEqual([]);
    expect(connectors).toEqual([]);
  });

  it('places a text and an icon that are not panels', () => {
    const elements = [title, { id: 'a', content: { kind: 'text', text: 'Plan', style: 'title' } }, { id: 'b', content: { kind: 'icon', icon: 'lucide:rocket', shape: 'circle' } }];
    const { faults, states } = expanded(scene(elements, [picture('p1', { diagram: 'flow', ids: ['a', 'b'] })]));
    expect(faults).toEqual([]);
    expect(states('p1').a!.width).toBeGreaterThan(0);
    expect(states('p1').b!.x).toBeGreaterThan(states('p1').a!.x);
  });
});

describe('diagrams: a timeline that goes down (RS P4.1)', () => {
  const TALL = VERTICAL_FRAME;
  const STACKED: Json = { staging: { kind: 'stacked', speaker: 'bottom', share: 50 } };
  const ALL = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  /** Flat panels, as stops one under another want them: a name on paper, `width` wide. */
  const flat = (id: string, width: number) => ({ kind: 'panel', width, height: 230, paper: 'dark', children: [{ id: `${id}-name`, content: { kind: 'text', text: 'Stop', style: 'title', align: 'left' }, box: { x: 30, y: 65, width: width - 60, height: 100 } }] });
  const stops = (ids: readonly string[], widthOf: (index: number) => number = () => 700): Json[] => ids.map((id, index) => ({ id, content: flat(id, widthOf(index)) }));
  const alone = (ids: readonly string[], extra: Json = {}, more: Json = {}): Json => ({ id: 'p1', areas: { template: 'main' }, contents: { main: { diagram: 'timeline', ids, direction: 'down', ...extra } }, ...more });

  const expectStack = (ids: readonly string[], result: ReturnType<typeof expanded>): void => {
    expect(result.faults).toEqual([]);
    const boxes = ids.map((id) => result.states('p1')[id] as State);
    const main = result.stored('p1').find((area) => area.name === 'main')?.box as State;
    for (const box of boxes) {
      expect(inside(box, main)).toBe(true);
      expect(centre(box).x).toBeCloseTo(centre(boxes[0] as State).x, 3);
    }
    boxes.slice(1).forEach((box, index) => {
      const before = boxes[index] as State;
      expect(box.y).toBeGreaterThan(before.y + before.height);
    });
  };

  it.each([2, 4, 7])('stands %i stops one under another in a whole tall picture', (count) => {
    const ids = ALL.slice(0, count);
    expectStack(ids, expanded(scene(stops(ids), [alone(ids)]), TALL));
  });

  it('stands three stops one under another in the half above a speaker', () => {
    const ids = ALL.slice(0, 3);
    const result = expanded(scene(stops(ids), [alone(ids, {}, STACKED)]), TALL);
    expectStack(ids, result);
    const last = result.states('p1').c as State;
    expect(last.y + last.height).toBeLessThanOrEqual(960);
  });

  it('keeps stops of unequal width on one middle line, at one scale', () => {
    const ids = ALL.slice(0, 4);
    const widths = [700, 420, 560, 300];
    const result = expanded(scene(stops(ids, (index) => widths[index] as number), [alone(ids)]), TALL);
    expectStack(ids, result);
    const scales = ids.map((id, index) => (result.states('p1')[id] as State).width / (widths[index] as number));
    for (const scale of scales) expect(scale).toBeCloseTo(scales[0] as number, 3);
  });

  it('joins the stops with the lines of the same timeline across', () => {
    const ids = ALL.slice(0, 3);
    const linesOf = (extra: Json) => expanded(scene([title, ...cards(ids)], [picture('p1', { diagram: 'timeline', ids, ...extra })])).connectors;
    expect(linesOf({ direction: 'down' })).toEqual(linesOf({}));
    expect(linesOf({ direction: 'down' }).map((element) => [element.id, (element.content as Json).arrow])).toEqual([
      ['a--b--line', 'none'],
      ['b--c--line', 'none'],
    ]);
    expect(linesOf({ direction: 'down', lines: 'arrows' }).map((element) => [element.id, (element.content as Json).arrow])).toEqual([
      ['a--b', 'end'],
      ['b--c', 'end'],
    ]);
    expect(linesOf({ direction: 'down', lines: 'none' })).toEqual([]);
  });

  it('gives the same boxes for "across" as for no direction', () => {
    const ids = ALL.slice(0, 4);
    const statesOf = (extra: Json) => expanded(scene([title, ...cards(ids)], [picture('p1', { diagram: 'timeline', ids, ...extra })])).states('p1');
    expect(statesOf({ direction: 'across' })).toEqual(statesOf({}));
  });

  it.each([
    [1, 'a timeline needs at least 2 stops, not 1'],
    [8, '8 items do not fit in a timeline: at most 7 stops. Use a grid, or fewer stops'],
  ])('refuses %i stops as a timeline across does', (count, text) => {
    const ids = [...ALL, 'h'].slice(0, count);
    const faultsOf = (extra: Json) => expanded(scene(stops(ids), [alone(ids, extra)]), TALL).faults;
    expect(faultsOf({})).toEqual([`${AT}: ${text}`]);
    expect(faultsOf({ direction: 'across' })).toEqual([`${AT}: ${text}`]);
  });

  it('speaks of a timeline and its stops when they do not fit', () => {
    const { faults } = expanded(scene([title, ...cards(ALL)], [picture('p1', { diagram: 'timeline', ids: ALL, direction: 'down' })]));
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain('7 items do not fit in a timeline: ');
    expect(faults[0]).toMatch(/fewer stops$/);
    expect(faults[0]).not.toMatch(/sequence|steps/);
  });

  it('brings each line with the second of its stops', () => {
    const ids = ALL.slice(0, 3);
    const written = scene(stops(ids), [alone(ids, {}, { reveal: 'one by one' })]);
    ((written.beats as Json[])[0] as Json).moreSegmentIds = ['s2', 's3'];
    const { faults, states } = expanded(written, TALL);
    expect(faults).toEqual([]);
    expect(states('p1--step-1')['a--b--line']).toMatchObject({ opacity: 0, draw: 0 });
    expect(states('p1--step-2')['a--b--line']).toMatchObject({ opacity: 1, draw: 1 });
    expect(states('p1--step-2')['b--c--line']).toMatchObject({ opacity: 0, draw: 0 });
  });
});

describe('diagrams: reveal, moves, keep', () => {
  it('draws a line only once both its ends have arrived', () => {
    const written = scene([title, ...cards(['a', 'b', 'c'])], [picture('p1', { diagram: 'flow', ids: ['a', 'b', 'c'] }, { reveal: 'one by one' })]);
    const beat = (written.beats as Json[])[0] as Json;
    beat.moreSegmentIds = ['s2', 's3'];
    const { faults, states } = expanded(written);
    expect(faults).toEqual([]);
    const one = states('p1--step-1');
    expect(one.a!.opacity).toBe(1);
    expect(one.b!.opacity).toBe(0);
    expect(one['a--b']).toMatchObject({ opacity: 0, draw: 0 });
    const two = states('p1--step-2');
    expect(two['a--b']).toMatchObject({ opacity: 1, draw: 1 });
    expect(two['b--c']).toMatchObject({ opacity: 0, draw: 0 });
  });

  it('times the lines of a new diagram to draw last, and to retract first', () => {
    const elements = [title, ...cards(['a', 'b', 'c', 'x'])];
    const before = picture('p1', { ids: ['x'] });
    const flow = picture('p2', { diagram: 'flow', ids: ['a', 'b', 'c'] });
    const after = picture('p3', { ids: ['x'] });
    const { faults, transitions } = expanded(scene(elements, [before, flow, after]));
    expect(faults).toEqual([]);
    const timing = (id: string) => (transitions.find((entry) => entry.id === id)?.timing ?? {}) as Record<string, unknown>;
    expect(timing('t1')['a--b']).toEqual({ start: 0.6, end: 1 });
    expect(timing('t1')['b--c']).toEqual({ start: 0.6, end: 1 });
    expect(timing('t2')['a--b']).toEqual({ start: 0, end: 0.35 });
  });

  it('draws a line between reveal steps after its newer end arrives (review of P5, nit 2)', () => {
    const written = scene([title, ...cards(['a', 'b', 'c'])], [picture('p1', { diagram: 'flow', ids: ['a', 'b', 'c'] }, { reveal: 'one by one' })]);
    const beat = (written.beats as Json[])[0] as Json;
    beat.moreSegmentIds = ['s2', 's3'];
    const { faults, transitions } = expanded(written);
    expect(faults).toEqual([]);
    const timing = (id: string) => (transitions.find((entry) => entry.id === id)?.timing ?? {}) as Record<string, unknown>;
    expect(timing('p1--build-1')).toEqual({ 'a--b': { start: 0.6, end: 1 } });
    expect(timing('p1--build-2')).toEqual({ 'b--c': { start: 0.6, end: 1 } });
  });

  it('gives each line of a move with a stagger the later window of its two ends (review of P5, nit 2)', () => {
    const elements = [title, ...cards(['a', 'b', 'c'])];
    const written = scene(elements, [picture('p1', { ids: ['a'] }), picture('p2', { diagram: 'flow', ids: ['a', 'b', 'c'] })]);
    (written.transitions as Json[])[0]!.stagger = { groups: ['a', 'b', 'c'] };
    const { faults, transitions } = expanded(written);
    expect(faults).toEqual([]);
    const timing = (transitions[0]?.timing ?? {}) as Record<string, { start: number; end: number }>;
    expect(timing['a--b']).toEqual(timing.b);
    expect(timing['b--c']).toEqual(timing.c);
    expect(timing.c!.start).toBeGreaterThan(timing.b!.start);
  });

  it('keeps a diagram in a footer whole, or not at all', () => {
    const elements = [title, ...cards(['a', 'b', 'x'])];
    const areas = { template: 'header-main-footer' };
    const first = { id: 'p1', areas, contents: { header: { ids: ['title'] }, main: { ids: ['x'] }, footer: { diagram: 'flow', ids: ['a', 'b'] } } };
    const kept = expanded(scene(elements, [first, { id: 'p2', areas, contents: { main: { ids: ['x'] } } }]));
    expect(kept.faults).toEqual([]);
    expect(kept.stored('p2').find((area) => area.name === 'footer')?.ids).toEqual(['a', 'b']);
    const written = scene(elements, [first, { id: 'p2', areas, contents: { main: { ids: ['a'] } } }]);
    const broken = expanded(written);
    expect(broken.stored('p2').find((area) => area.name === 'footer')?.ids).toEqual([]);
    const assembled = assembleFreeScene(written, segments, 'diagrams');
    expect(assembled.faults.some((text) => text.includes('the area "footer" is empty'))).toBe(true);
  });

  it('refuses an element named as a line of the picture', () => {
    const elements = [title, ...cards(['a', 'b']), { id: 'a--b', content: { kind: 'text', text: 'Clash' } }];
    const { faults } = expanded(scene(elements, [picture('p1', { diagram: 'flow', ids: ['a', 'b'] }, { states: { 'a--b': { x: 0, y: 0, width: 10, height: 10, opacity: 0 } } })]));
    expect(faults).toContain(`${WHERE}: "a--b" is a name the engine uses for areas; rename the element.`);
  });
});
