import { describe, expect, it } from 'vitest';
import launchReview from '../../../../apps/story/frame-areas/fa-launch-review.project.json';
import { designFaults } from '../free/design-faults';
import { assembleFreeStory } from '../free/story';
import { DEFAULT_FONT_ID } from '../fonts';
import { estimateMeasurer, type Measuring } from '../measure';
import { resolveWorldStates } from '../nesting';
import { labelFits } from '../text-lines';
import { resolveTimeline, stateAt } from '../timeline';
import type { Element, Project } from '../types';
import type { Box } from '../verbs/arrange';
import { perCharMeasurer } from './measurer-helpers';

/** TM P8.fix: the findings of the P8 review (B1, B3, B4, X1, X2, N5, N12); TM P8.fix3: the `auto` track's unit caps X1, X2's trigger. */

type Json = Record<string, unknown>;

const MEASURERS: ReadonlyArray<[string, Measuring]> = [
  ['the estimate', { measurer: estimateMeasurer, font: DEFAULT_FONT_ID }],
  ['0.507 em per letter', { measurer: perCharMeasurer(0.507), font: DEFAULT_FONT_ID }],
];

const LONG = 'Each region sent its numbers on time. Two of them grew faster than planned, one held steady, and one fell behind because a large customer moved its orders to the spring. The plan for the next quarter keeps the targets and adds one more person in the north.';
const BODY_BOX = { x: 40, y: 40, width: 920, height: 120 };
const note = (extra: Json = {}): Json => ({
  id: 'n',
  tone: 'neutral',
  content: { kind: 'panel', type: 'note', width: 1000, height: 300, paper: 'dark', children: [{ id: 'n-words', content: { kind: 'text', text: LONG, style: 'body', align: 'left' }, box: BODY_BOX }], ...extra },
});
const below = { id: 'f', content: { kind: 'text', text: 'Below', style: 'title' } };

/** An answer of one scene: each picture one beat, a move between neighbours. */
function answerOf(elements: Json[], snapshots: Json[]): Json {
  const beats = snapshots.map((snapshot, index) => ({ id: `b${index + 1}`, snapshotId: String(snapshot.id), speechSegmentId: `s${index + 1}` }));
  const transitions = snapshots.slice(1).map((snapshot, index) => ({ id: `t${index + 1}`, fromSnapshotId: String(snapshots[index]?.id), toSnapshotId: String(snapshot.id), durationSeconds: 1, ease: 'settle' }));
  return { elements, snapshots, scenes: [{ id: 'main', title: 'Panels', beats }], transitions };
}

function assembled(elements: Json[], snapshots: Json[], measuring?: Measuring) {
  const segments = snapshots.map((_, index) => ({ id: `s${index + 1}`, text: `Picture ${index + 1}.` }));
  return assembleFreeStory(answerOf(elements, snapshots), segments, 'fix', measuring ? { measurer: measuring.measurer } : {});
}

const worldOf = (project: Project | null, snapshotId: string) => {
  const snapshot = project?.story.snapshots.find((each) => each.id === snapshotId);
  return snapshot && project ? resolveWorldStates(project.story.elements, snapshot.states) : {};
};

describe('B1: a child that keeps its length keeps it mid-move', () => {
  it('keeps every icon of Launch review square all through its first move (a card that fills its row, then drawn small)', () => {
    const project = launchReview as unknown as Project;
    const icons = new Set(project.story.elements.filter((element) => element.content.kind === 'icon' && element.parentId !== undefined).map((element) => element.id));
    const move = resolveTimeline(project).segments.find((segment) => segment.kind === 'transition' && segment.fromSnapshotId === 'p1' && segment.toSnapshotId === 'p2');
    expect(move).toBeDefined();
    const start = move?.startSeconds ?? 0;
    const length = move?.durationSeconds ?? 0;
    let worst = 1;
    for (let step = 0; step <= 200; step += 1) {
      for (const state of stateAt(project, start + (length * step) / 200).elements) {
        if (!icons.has(state.elementId) || !state.visible || state.opacity <= 0.05 || state.width <= 0 || state.height <= 0) continue;
        worst = Math.max(worst, state.width / state.height, state.height / state.width);
      }
    }
    expect(worst).toBeCloseTo(1, 6);
  });
});

describe('B3: a panel width or height that is not a number', () => {
  it('is a fault that says how to let it grow', () => {
    const panel = (content: Json): Json => ({ id: 'a', tone: 'primary', content: { kind: 'panel', type: 'card', paper: 'dark', children: [{ id: 'a-name', content: { kind: 'text', text: 'North', style: 'title' }, box: { x: 20, y: 55, width: 440, height: 90 } }], ...content } });
    const picture = { id: 'p1', title: 'One', kind: 'key', states: {}, areas: { template: 'main' }, contents: { main: { arrange: 'center', ids: ['a'] } } };
    const width = assembled([panel({ width: 'hug', height: 200 })], [picture]);
    expect(width.project).toBeNull();
    expect(width.faults).toEqual(['Panel "a": "width" is its units, a positive number; to let it grow write "sizing": { "width": "hug" }.']);
    expect(assembled([panel({ width: 480, height: -1 })], [picture]).faults).toEqual(['Panel "a": "height" is its units, a positive number; to let it grow write "sizing": { "height": "hug" }.']);
    expect(assembled([panel({ width: 480, height: 200 })], [picture]).project).not.toBeNull();
  });
});

describe.each(MEASURERS)('B4 and X1: a panel that grows in an `auto` track, %s', (_name, measuring) => {
  it('gives two equal pictures with a note in an `auto` row the same boxes; a row capped below the need takes the plain rule (P8.fix2)', () => {
    const picture = (id: string): Json => ({ id, title: id, kind: 'key', states: {}, areas: { template: ['top', 'bottom'], rows: ['auto', '1fr'] }, contents: { top: { arrange: 'center', ids: ['n'] }, bottom: { ids: ['f'] } } });
    const { project, faults } = assembled([note(), below], [picture('p1'), picture('p2')], measuring);
    const [first, second] = [worldOf(project, 'p1'), worldOf(project, 'p2')];
    for (const id of ['n', 'n-words', 'f']) expect(second[id]).toEqual(first[id]);
    // The `auto` row is capped at half the frame (440), below what the grown note asks for: the note keeps the scale of its
    // units in the row (1.47, wider than its 1000) and grows on height to the row, so its body wraps wider and fits.
    const row = project?.story.snapshots.find((snapshot) => snapshot.id === 'p1')?.areas?.find((area) => area.name === 'top');
    expect(row?.box.height).toBeCloseTo(440, 6);
    expect(first.n?.height).toBeCloseTo(440, 6);
    expect(first.n?.width ?? 0).toBeGreaterThan(1000);
    expect(faults.filter((fault) => fault.includes('body text longer'))).toEqual([]);
  });

  it('makes a note in an `auto` row that holds its grown height longer on height only (X1)', () => {
    const fewer = { ...note(), content: { ...(note().content as Json), children: [{ id: 'n-words', content: { kind: 'text', text: 'Each region sent its numbers on time. Two of them grew faster than planned, and one held steady through the quarter, as the plan said it would.', style: 'body', align: 'left' }, box: BODY_BOX }] } };
    const picture = { id: 'p1', title: 'p1', kind: 'key', states: {}, areas: { template: ['top', 'bottom'], rows: ['auto', '1fr'] }, contents: { top: { arrange: 'center', ids: ['n'] }, bottom: { ids: ['f'] } } };
    const { project, faults } = assembled([fewer, below], [picture], measuring);
    const world = worldOf(project, 'p1');
    expect(world.n?.width).toBeCloseTo(1000, 6);
    expect(world.n?.height ?? 0).toBeGreaterThan(300);
    expect(faults.filter((fault) => fault.includes('body text longer'))).toEqual([]);
  });

  it('makes a badge in an `auto` column longer for its name: its letters keep their size, the name fits, no cut fault', () => {
    const badge = { id: 'a', tone: 'primary', content: { kind: 'panel', type: 'badge', width: 480, height: 200, paper: 'dark', children: [{ id: 'a-name', content: { kind: 'text', text: 'Regional team leads in the north', style: 'title', align: 'center' }, box: { x: 20, y: 55, width: 440, height: 90 } }] } };
    const main = { id: 'm', content: { kind: 'text', text: 'Main', style: 'title' } };
    const picture = { id: 'p1', title: 'Teams', kind: 'key', states: {}, areas: { template: ['side main'], columns: ['auto', '1fr'] }, contents: { side: { ids: ['a'] }, main: { ids: ['m'] } } };
    const { project, faults } = assembled([badge, main], [picture], measuring);
    const world = worldOf(project, 'p1');
    expect(world.a?.width ?? 0).toBeGreaterThan(480 + 1);
    expect(world.a?.height).toBeCloseTo(200, 6);
    expect(world['a-name']?.height).toBeCloseTo(90, 6);
    const name = project?.story.elements.find((element) => element.id === 'a-name') as Element;
    expect(labelFits(measuring, name, world['a-name'] as Box)).toBe(true);
    expect(faults.filter((fault) => fault.includes('text cut off'))).toEqual([]);
  });
});

describe.each(MEASURERS)('X2: the first key picture decides a body panel height, %s', (_name, measuring) => {
  it('gives an interim picture before it the key picture height', () => {
    const narrow = (id: string, kind: string): Json => ({ id, title: id, kind, states: {}, areas: { template: 'main' }, contents: { main: { arrange: 'center', ids: ['n'], size: 0.6 } } });
    const wide = (id: string, kind: string): Json => ({ id, title: id, kind, states: {}, areas: { template: 'main' }, contents: { main: { arrange: 'center', ids: ['n'] } } });
    const keyed = assembled([note()], [narrow('p1', 'key')], measuring);
    const { project, faults } = assembled([note()], [wide('p0', 'interim'), narrow('p1', 'key')], measuring);
    const aspect = (world: ReturnType<typeof worldOf>): number => (world.n?.width ?? 0) / (world.n?.height ?? 1);
    const key = worldOf(keyed.project, 'p1');
    // The key picture decides a height above the units' 300: the note grows to hold its body there.
    expect(aspect(key)).toBeLessThan(1000 / 300 - 0.1);
    expect(worldOf(project, 'p1').n).toEqual(key.n);
    expect(aspect(worldOf(project, 'p0'))).toBeCloseTo(aspect(key), 9);
    expect(faults.filter((fault) => fault.includes('body text longer'))).toEqual([]);
  });
});

describe('N5: a circle on a panel keeps its length', () => {
  it('stays round in a card that fills its row', () => {
    const card = (id: string): Json => ({
      id,
      tone: 'primary',
      content: { kind: 'panel', type: 'card', width: 400, height: 420, paper: 'dark', children: [
        { id: `${id}-dot`, content: { kind: 'shape', shape: 'circle' }, box: { x: 110, y: 40, width: 180, height: 180 } },
        { id: `${id}-name`, content: { kind: 'text', text: 'Team', style: 'title', align: 'center' }, box: { x: 20, y: 250, width: 360, height: 100 } },
      ] },
    });
    const picture = { id: 'p1', title: 'Teams', kind: 'key', states: {}, areas: { template: 'main' }, contents: { main: { arrange: 'row', ids: ['a', 'b', 'c'] } } };
    const world = worldOf(assembled(['a', 'b', 'c'].map(card), [picture]).project, 'p1');
    expect((world.a?.height ?? 0) / (world.a?.width ?? 1)).toBeGreaterThan(420 / 400 + 0.1);
    expect(world['a-dot']?.width).toBeCloseTo(world['a-dot']?.height ?? 0, 9);
  });
});

describe('N12: a label on a light panel is checked against the panel limit', () => {
  it('names a label 50 high as seen on a plate of the answer', () => {
    const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height, opacity: 1 });
    const project = {
      frame: { designWidth: 1920, designHeight: 1080 },
      story: {
        elements: [{ id: 'title', content: { kind: 'text', text: 'Nine days' } }, { id: 'paper', content: { kind: 'plate' } }, { id: 'low', parentId: 'paper', content: { kind: 'text', text: 'Rota', style: 'title' } }],
        snapshots: [{ id: 'p1', title: 'P1', states: { title: box(160, 100, 1600, 160), paper: box(560, 300, 800, 600), low: box(0.05, 0.1, 0.4, 50 / 600) } }],
      },
    } as unknown as Project;
    expect(designFaults(project).some((fault) => fault.includes('labels in panels'))).toBe(false);
    expect(designFaults(project, new Map(), estimateMeasurer, new Set(['paper'])).some((fault) => fault.startsWith('Picture "P1": labels in panels too small to read: "low" (50).'))).toBe(true);
  });
});

describe.each(MEASURERS)('P8.fix3: a fit-content panel takes at most the unit of its `auto` track, %s', (_name, measuring) => {
  const main = { id: 'm', content: { kind: 'text', text: 'Main', style: 'title' } };
  const badge = (id: string, text: string): Json => ({ id, tone: 'primary', content: { kind: 'panel', type: 'badge', width: 480, height: 200, paper: 'dark', children: [{ id: `${id}-name`, content: { kind: 'text', text, style: 'title', align: 'center' }, box: { x: 20, y: 55, width: 440, height: 90 } }] } });
  const tile = (id: string, width: number, height: number): Json => ({ id, tone: 'primary', content: { kind: 'panel', type: 'tile', width, height, paper: 'dark', children: [{ id: `${id}-figure`, content: { kind: 'figure', value: 4.2, label: 'revenue' }, box: { x: width * 0.1, y: height * 0.1, width: width * 0.8, height: height * 0.8 } }] } });

  it('keeps a short badge at its units in one leaf of an `auto` column while a long one grows in the other', () => {
    const picture = { id: 'p1', title: 'p1', kind: 'key', states: {}, areas: { template: ['t1 main', 't2 main'], columns: ['auto', '1fr'] }, contents: { t1: { ids: ['a'] }, t2: { ids: ['b'] }, main: { ids: ['m'] } } };
    const { project, faults } = assembled([badge('a', 'North'), badge('b', 'Regional team leads in the north'), main], [picture], measuring);
    const world = worldOf(project, 'p1');
    expect(world.a?.width).toBeCloseTo(480, 6);
    expect(world.a?.height).toBeCloseTo(200, 6);
    expect(world['a-name']?.height).toBeCloseTo(90, 6);
    expect(world['b-name']?.height).toBeCloseTo(90, 6);
    expect(faults.filter((fault) => fault.includes('text cut off'))).toEqual([]);
  });

  it('leaves tiles, which do not grow, as large as their cell allows in an `auto` row', () => {
    const picture = { id: 'p1', title: 'p1', kind: 'key', states: {}, areas: { template: ['top', 'bottom'], rows: ['auto', '1fr'] }, contents: { top: { arrange: 'row', ids: ['a', 'b'] }, bottom: { ids: ['m'] } } };
    const { project } = assembled([tile('a', 480, 270), tile('b', 300, 300), main], [picture], measuring);
    const world = worldOf(project, 'p1');
    expect(world.a?.height).toBeCloseTo(300, 6);
    expect(world.a?.width).toBeCloseTo(1600 / 3, 6);
    expect(world.b?.height).toBeCloseTo(300, 6);
  });
});

describe('P8.fix3: the second run of X2 only when the key picture made the panel taller', () => {
  it('lets an interim picture that measured the panel taller than the key picture keep its own height', () => {
    const at = (id: string, kind: string, size: number): Json => ({ id, title: id, kind, states: {}, areas: { template: 'main' }, contents: { main: { arrange: 'center', ids: ['n'], size } } });
    const { project } = assembled([note()], [at('p0', 'interim', 0.5), at('p1', 'key', 0.7)]);
    const unitsHeight = (world: ReturnType<typeof worldOf>): number => ((world.n?.height ?? 0) * 1000) / (world.n?.width ?? 1);
    expect(unitsHeight(worldOf(project, 'p0'))).toBeGreaterThan(unitsHeight(worldOf(project, 'p1')) + 1);
  });
});
