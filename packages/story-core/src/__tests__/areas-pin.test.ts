import { describe, expect, it } from 'vitest';
import { COMPACT_HEIGHT } from '../areas/compact';
import { expandFreeScene } from '../free/helpers';

type Json = Record<string, unknown>;
type State = { x: number; y: number; width: number; height: number; opacity: number };

const segments = ['One.', 'Two.', 'Three.', 'Four.'].map((text, index) => ({ id: `s${index + 1}`, text }));

const templates = {
  source: {
    tone: 'primary',
    content: {
      kind: 'panel',
      width: 480,
      height: 320,
      paper: 'dark',
      children: [
        { id: 'icon', content: { kind: 'icon', icon: '{{icon}}', shape: 'rounded' }, box: { x: 170, y: 30, width: 140, height: 140 } },
        { id: 'name', content: { kind: 'text', text: '{{name}}', style: 'title', align: 'center' }, box: { x: 20, y: 200, width: 440, height: 90 } },
      ],
    },
  },
};
const panel = (id: string, name: string) => ({ id, use: 'source', with: { name, icon: 'lucide:trees' } });
const elements = [
  { id: 'title', content: { kind: 'text', text: 'Three funding sources', style: 'title', align: 'left' } },
  panel('goal', 'Plant trees'),
  panel('schools', 'Schools'),
  panel('donors', 'Donors'),
  { id: 'logo', content: { kind: 'icon', icon: 'lucide:leaf', shape: 'circle' } },
];

/** The right half of the view, closer. */
const CLOSE = { x: 960, y: 270, width: 960, height: 540 };

const transition = (id: string, from: string, to: string) => ({ id, fromSnapshotId: from, toSnapshotId: to, durationSeconds: 1.4, ease: 'settle' });

function scene(snapshots: Json[]): Json {
  const ids = snapshots.map((snapshot) => String(snapshot.id));
  const beats = ids.map((snapshotId, index) => ({ id: `b${index + 1}`, snapshotId, speechSegmentId: `s${index + 1}` }));
  const more = segments.slice(ids.length).map((segment) => segment.id);
  const last = beats[beats.length - 1];
  if (last && more.length > 0) Object.assign(last, { moreSegmentIds: more });
  return {
    title: 'Pin',
    mode: 'free',
    templates,
    elements,
    snapshots: snapshots.map((snapshot) => ({ title: String(snapshot.id), kind: 'key', states: {}, ...snapshot })),
    beats,
    transitions: ids.slice(1).map((id, index) => transition(`t${index + 1}`, ids[index] as string, id)),
  };
}

function expanded(snapshots: Json[]) {
  const result = expandFreeScene(scene(snapshots));
  const pictures = (result.scene.snapshots as Json[]) ?? [];
  const states = (id: string) => (pictures.find((snapshot) => snapshot.id === id)?.states ?? {}) as Record<string, State>;
  const leafOf = (snapshot: string, id: string) =>
    ((pictures.find((each) => each.id === snapshot)?.areas ?? []) as Array<{ name: string; ids?: string[] }>).find((area) => area.ids?.includes(id))?.name;
  const anchor = (id: string) => ((result.scene.elements as Json[]) ?? []).find((element) => element.id === id)?.anchor;
  return { ...result, states, leafOf, anchor };
}

const p1 = { id: 'p1', areas: { template: 'main' }, contents: { main: { arrange: 'center', ids: ['goal'], size: 0.8 } } };
const headerMainFooter = (id: string, main: string[], extra: Json = {}): Json => ({ id, areas: { template: 'header-main-footer' }, contents: { header: { ids: ['title'] }, main: { ids: main } }, ...extra });
/** A source in the middle of the view, clear of its corners. */
const SMALL = { arrange: 'center', ids: ['schools'], size: 0.6 };
const mainOnly = (id: string, main: Json, extra: Json = {}): Json => ({ id, areas: { template: 'main' }, contents: { main }, ...extra });

describe('pin to an area (F9)', () => {
  it('goes to the footer without "to", compact, and stays there in the next two pictures', () => {
    const { faults, states, leafOf } = expanded([p1, headerMainFooter('p2', ['schools'], { pin: { ids: ['goal'] } }), headerMainFooter('p3', ['donors']), headerMainFooter('p4', ['schools'])]);
    expect(faults).toEqual([]);
    for (const picture of ['p2', 'p3', 'p4']) {
      expect(leafOf(picture, 'goal'), picture).toBe('footer');
      expect(states(picture).goal?.height, picture).toBeCloseTo(COMPACT_HEIGHT);
    }
  });

  it('goes to an aside when there is no footer', () => {
    const { faults, leafOf, states } = expanded([p1, { id: 'p2', areas: { template: 'aside-main' }, contents: { main: { ids: ['schools'] } }, pin: { ids: ['goal'] } }]);
    expect(faults).toEqual([]);
    expect(leafOf('p2', 'goal')).toBe('aside');
    expect(states('p2').goal?.height).toBeCloseTo(COMPACT_HEIGHT);
  });

  it('gives its faults', () => {
    const at = 'Snapshot "p2"';
    expect(expanded([p1, headerMainFooter('p2', ['schools'], { pin: { ids: ['goal'], to: 'main' } })]).faults).toEqual([
      `${at}: pin goes to a footer or aside area, or to a corner (top-left, top-right, bottom-left, bottom-right); "main" is neither.`,
    ]);
    expect(expanded([p1, headerMainFooter('p2', ['schools', 'goal'], { pin: { ids: ['goal'] } })]).faults).toEqual([`${at}: "goal" is pinned and placed in "main"; do one.`]);
    expect(expanded([p1, { id: 'p2', states: {}, pin: { ids: ['goal'] } }]).faults).toEqual([`${at}: pin needs areas.`]);
    expect(expanded([p1, headerMainFooter('p2', ['schools'], { pin: { ids: 'goal' } })]).faults).toEqual([`${at}: "pin" is { "ids": [ … ], "to"?: "<area or corner>" }.`]);
  });

  it('faults on an id that is no element, and on a part of a panel (review of P5, nit 5)', () => {
    const at = 'Snapshot "p2"';
    expect(expanded([p1, headerMainFooter('p2', ['schools'], { pin: { ids: ['gaol'] } })]).faults).toEqual([`${at}: pin names elements that do not exist: gaol.`]);
    const part = (expandFreeScene(scene([p1])).scene.elements as Json[]).find((element) => element.parentId === 'goal' && (element.content as Json).kind === 'text');
    const partId = String(part?.id);
    expect(expanded([p1, headerMainFooter('p2', ['schools'], { pin: { ids: [partId] } })]).faults).toEqual([`${at}: pin the panel "goal", not its part "${partId}".`]);
  });
});

describe('pin to a corner (F9)', () => {
  it('stands 32 × unit from the top and right edges of the view, and stays in the next picture, also with a camera', () => {
    const { faults, states } = expanded([
      mainOnly('p1', SMALL, { pin: { ids: ['goal'], to: 'top-right' } }),
      mainOnly('p2', SMALL, { camera: CLOSE }),
    ]);
    expect(faults).toEqual([]);
    const wide = states('p1').goal as State;
    expect([wide.y, wide.x + wide.width, wide.height]).toEqual([32, 1920 - 32, COMPACT_HEIGHT].map((value) => expect.closeTo(value)));
    const close = states('p2').goal as State;
    expect([close.y, close.x + close.width, close.height]).toEqual([CLOSE.y + 16, CLOSE.x + CLOSE.width - 16, COMPACT_HEIGHT / 2].map((value) => expect.closeTo(value)));
  });

  it('ends when a later picture places the id', () => {
    const { faults, states } = expanded([mainOnly('p1', SMALL, { pin: { ids: ['goal'], to: 'top-right' } }), mainOnly('p2', { ids: ['schools', 'goal'] })]);
    expect(faults).toEqual([]);
    expect(states('p2').goal?.height).toBeGreaterThan(COMPACT_HEIGHT * 1.5);
  });

  it('stands two ids in one corner in a row, inwards', () => {
    const { faults, states } = expanded([mainOnly('p1', SMALL, { pin: { ids: ['goal', 'logo'], to: 'bottom-left' } })]);
    expect(faults).toEqual([]);
    const goal = states('p1').goal as State;
    const logo = states('p1').logo as State;
    expect([goal.x, goal.y + goal.height]).toEqual([32, 1080 - 32].map((value) => expect.closeTo(value)));
    expect(logo.x).toBeCloseTo(goal.x + goal.width + 16);
    expect([logo.y, logo.height, logo.width]).toEqual([goal.y, COMPACT_HEIGHT, COMPACT_HEIGHT].map((value) => expect.closeTo(value)));
  });

  it('is a fault over a placed element', () => {
    const free = { free: { schools: { x: 0.7, y: 0, width: 0.3, height: 0.5 } } };
    expect(expanded([mainOnly('p1', free, { pin: { ids: ['goal'], to: 'top-right' } })]).faults).toEqual([
      'Snapshot "p1": "goal", pinned to a corner, covers "schools"; pin it to another corner or make room.',
    ]);
  });

  it('anchors a corner-pinned element in a camera move to the view', () => {
    const { faults, anchor } = expanded([mainOnly('p1', SMALL, { pin: { ids: ['goal'], to: 'top-left' } }), mainOnly('p2', SMALL, { camera: CLOSE })]);
    expect(faults).toEqual([]);
    expect(anchor('goal')).toBe('view');
    expect(anchor('schools')).toBeUndefined();
  });
});
