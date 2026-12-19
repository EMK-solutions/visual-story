import { describe, expect, it } from 'vitest';
import { matchedBoxes } from '../areas/panel-match';
import type { ArrangedCell } from '../free/arrange';
import { expandFreeScene } from '../free/helpers';
import { expandPanels } from '../free/panel';
import { huggedSizes, panelPlan, resolvedPlans, type PanelPlans } from '../free/panel-size';
import { assembleFreeStory } from '../free/story';
import { DEFAULT_FONT_ID } from '../fonts';
import { estimateMeasurer, type Measuring } from '../measure';
import { resolveWorldStates } from '../nesting';
import { labelFits, oneLineNeed } from '../text-lines';
import type { Element, ElementState } from '../types';
import type { Box } from '../verbs/arrange';
import { perCharMeasurer } from './measurer-helpers';

/** TM P8.5, D5 and D6: a panel that grows on its width for its one-line labels, and panels that match. */

type Json = Record<string, unknown>;

const MEASURERS: ReadonlyArray<[string, Measuring]> = [
  ['the estimate', { measurer: estimateMeasurer, font: DEFAULT_FONT_ID }],
  ['0.507 em per letter', { measurer: perCharMeasurer(0.507), font: DEFAULT_FONT_ID }],
];

const UNITS = { width: 480, height: 200 };
const LABEL_BOX = { x: 20, y: 55, width: 440, height: 90 };
const LONG = 'Team leads in every region we serve today';

const label = (id: string, text: string, extra: Json = {}, box: Box = LABEL_BOX): Json => ({ id, content: { kind: 'text', text, style: 'title', align: 'center', ...extra }, box });

/** A badge 480 × 200 with its children (by default one title in `LABEL_BOX`). */
const badge = (id: string, children: Json[], extra: Json = {}): Json => ({
  id,
  tone: 'primary',
  content: { kind: 'panel', type: 'badge', ...UNITS, paper: 'dark', children, ...extra },
});

/** The plan of the panel `id` among `written`, its words measured with `measuring`. */
function planOf(written: Json[], id: string, measuring: Measuring) {
  const panels = expandPanels(written, measuring);
  const elements = panels.elements as unknown as Element[];
  return resolvedPlans(panels.types, panels.sizings, panels.sizes, { elements, places: panels.places, measuring }).get(id);
}

describe.each(MEASURERS)('the width a badge asks for (D5), %s', (_name, measuring) => {
  it('is its units when its name fits', () => {
    expect(planOf([badge('a', [label('a-name', 'North')])], 'a', measuring)?.hugged).toEqual(UNITS);
  });

  it('grows by what its name needs past its box', () => {
    const need = oneLineNeed(measuring, LONG, LABEL_BOX.height, 'title');
    expect(need).toBeGreaterThan(LABEL_BOX.width);
    const hugged = planOf([badge('a', [label('a-name', LONG)])], 'a', measuring)?.hugged;
    expect(hugged?.width).toBeCloseTo(UNITS.width + need - LABEL_BOX.width, 9);
    expect(hugged?.height).toBe(UNITS.height);
  });

  it('does not grow for a text in two lines, a body, a text on a nested panel, or a text that gains nothing', () => {
    const nested = { id: 'inner', content: { kind: 'panel', type: 'generic', width: 480, height: 200, paper: 'none', children: [label('inner-name', LONG)] }, box: { x: 0, y: 0, width: 480, height: 200 } };
    const cases: Json[][] = [
      [label('a-name', LONG, { lines: 2 })],
      [label('a-name', LONG, { style: 'body' })],
      [nested],
      [label('a-name', LONG, {}, { x: 200, y: 55, width: 100, height: 90 })],
    ];
    for (const children of cases) expect(planOf([badge('a', children)], 'a', measuring)?.hugged.width).toBe(UNITS.width);
  });
});

const NAMES = ['Audience', 'Regional team leads', 'Team leads in every region we serve today, and the partners who work with each of them'];
const segments = [{ id: 's1', text: 'Three teams.' }];

/** Three badges named `NAMES`, placed by one entry of `main`. */
function badgeAnswer(type: string, entry: Json): Json {
  return {
    elements: ['a', 'b', 'c'].map((id, index) => badge(id, [label(`${id}-name`, NAMES[index] ?? '')], { type })),
    snapshots: [{ id: 'p1', title: 'Teams', kind: 'key', states: {}, areas: { template: 'main' }, contents: { main: { ids: ['a', 'b', 'c'], ...entry } } }],
    scenes: [{ id: 'main', title: 'Teams', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
    transitions: [],
  };
}

function assembled(type: string, entry: Json, measuring: Measuring) {
  const { project, faults } = assembleFreeStory(badgeAnswer(type, entry), segments, 'badges', { measurer: measuring.measurer });
  const snapshot = project?.story.snapshots.find((each) => each.id === 'p1');
  const world = resolveWorldStates(project?.story.elements ?? [], snapshot?.states ?? {});
  return { project, faults, world };
}

describe.each(MEASURERS)('three badges in a spread column of main, 1760 wide (D5), %s', (_name, measuring) => {
  const COLUMN = { arrange: 'column' };

  it('keeps the first at its shape, grows the second to hold its name, and stops the third at its cell with the cut fault', () => {
    const grown = assembled('badge', COLUMN, measuring);
    const shaped = assembled('tile', COLUMN, measuring);
    expect(grown.project).not.toBeNull();
    expect(grown.world.a).toEqual(shaped.world.a);
    expect(grown.world.b?.width ?? 0).toBeGreaterThan((shaped.world.b?.width ?? 0) + 1);
    expect(grown.world.b?.height).toBeCloseTo(shaped.world.b?.height ?? 0, 9);
    const nameB = grown.project?.story.elements.find((element) => element.id === 'b-name') as Element;
    expect(labelFits(measuring, nameB, grown.world['b-name'] as Box)).toBe(true);
    expect(grown.world.c?.width).toBeCloseTo(1760, 6);
    expect(grown.faults.some((fault) => fault.includes('text cut off') && fault.includes('"c-name"'))).toBe(true);
  });

  it('gives an `auto` column the room a growing badge asks for, and the badge grows longer in it: its name fits (P8.fix X1)', () => {
    const answer = (type: string): Json => ({
      ...badgeAnswer(type, {}),
      elements: [badge('a', [label('a-name', NAMES[1] ?? '')], { type })],
      snapshots: [{ id: 'p1', title: 'Teams', kind: 'key', states: {}, areas: { template: ['side main'], columns: ['auto', '1fr'] }, contents: { side: { ids: ['a'] } } }],
    });
    const run = (type: string) => {
      const { project, faults } = assembleFreeStory(answer(type), segments, 'side', { measurer: measuring.measurer });
      const snapshot = project?.story.snapshots.find((each) => each.id === 'p1');
      const world = snapshot && project ? resolveWorldStates(project.story.elements, snapshot.states) : {};
      return { project, faults, world, side: snapshot?.areas?.find((area) => area.name === 'side')?.box.width ?? 0 };
    };
    const [grown, shaped] = [run('badge'), run('tile')];
    expect(grown.side).toBeGreaterThan(shaped.side + 1);
    const name = grown.project?.story.elements.find((element) => element.id === 'a-name') as Element;
    expect(labelFits(measuring, name, grown.world['a-name'] as Box)).toBe(true);
    expect(grown.faults.filter((fault) => fault.includes('text cut off'))).toEqual([]);
  });
});

describe('huggedSizes', () => {
  it('is the sizes themselves when no panel grows', () => {
    const sizes = new Map([['a', UNITS]]);
    const plans: PanelPlans = new Map([['a', panelPlan('card', undefined, UNITS, UNITS)]]);
    expect(huggedSizes(sizes, plans)).toBe(sizes);
  });

  it('gives a growing panel the units its words ask for', () => {
    const sizes = new Map([['a', UNITS], ['b', UNITS]]);
    const plans: PanelPlans = new Map([['a', panelPlan('badge', undefined, UNITS, { width: 700, height: 200 })]]);
    expect([...huggedSizes(sizes, plans)]).toEqual([['a', { width: 700, height: 200 }], ['b', UNITS]]);
  });
});

const cellOf = (x: number, width: number): ArrangedCell => ({ cell: { x, y: 0, width, height: 200 }, layout: 'row', spread: true, isShape: true });
const matching = (ids: readonly string[], name = 'teams'): PanelPlans => new Map(ids.map((id) => [id, panelPlan('generic', { match: name }, UNITS, UNITS)]));

describe('matchedBoxes (D6)', () => {
  it('gives matched panels the largest length, but no more than the smallest cell', () => {
    const boxes = { a: { x: 150, y: 0, width: 300, height: 200 }, b: { x: 750, y: 0, width: 500, height: 200 } };
    const even = matchedBoxes(boxes, { a: cellOf(0, 600), b: cellOf(650, 600) }, matching(['a', 'b']), []);
    expect(even).toEqual({ a: { x: 50, y: 0, width: 500, height: 200 }, b: boxes.b });
    const narrow = matchedBoxes(boxes, { a: cellOf(0, 400), b: cellOf(650, 600) }, matching(['a', 'b']), []);
    expect([narrow.a?.width, narrow.b?.width]).toEqual([400, 400]);
    expect(narrow.b?.x).toBe(750);
  });

  it('is the boxes themselves without a match', () => {
    const boxes = { a: { x: 150, y: 0, width: 300, height: 200 }, b: { x: 750, y: 0, width: 500, height: 200 } };
    const plans: PanelPlans = new Map(['a', 'b'].map((id) => [id, panelPlan('generic', undefined, UNITS, UNITS)]));
    expect(matchedBoxes(boxes, { a: cellOf(0, 600), b: cellOf(650, 600) }, plans, [])).toBe(boxes);
    expect(matchedBoxes(boxes, { a: cellOf(0, 600), b: cellOf(650, 600) }, new Map([...matching(['a'], 'one'), ...matching(['b'], 'two')]), [])).toBe(boxes);
  });
});

/** Tiles of the given units with `sizing.match` "teams", each with a short title. */
const tile = (id: string, width: number, height: number): Json => ({
  id,
  tone: 'primary',
  content: { kind: 'panel', type: 'tile', width, height, paper: 'dark', sizing: { match: 'teams' }, children: [label(`${id}-name`, id.toUpperCase(), {}, { x: 10, y: 10, width: 80, height: 60 })] },
});

function placedScene(elements: Json[], snapshot: Json, beat: Json = {}) {
  const scene = { title: 'Match', elements, snapshots: [{ id: 'p1', title: 'Match', kind: 'key', states: {}, ...snapshot }], beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1', ...beat }], transitions: [] };
  const expanded = expandFreeScene(scene);
  expect(expanded.faults).toEqual([]);
  const pictures = expanded.scene.snapshots as Array<{ id: string; states: Record<string, ElementState> }>;
  return (id: string) => pictures.find((picture) => picture.id === id)?.states ?? {};
}

describe('panels that match in a picture (D6)', () => {
  it('matches panels across two areas', () => {
    const states = placedScene([tile('a', 480, 200), tile('b', 480, 200), tile('c', 300, 300)], { areas: { template: 'rows' }, contents: { top: { ids: ['a'] }, bottom: { ids: ['b', 'c'] } } })('p1');
    const sizes = ['a', 'b', 'c'].map((id) => [states[id]?.width, states[id]?.height]);
    expect(sizes[1]).toEqual(sizes[0]);
    expect(sizes[2]).toEqual(sizes[0]);
  });

  it('packs a packed column again when a panel grew, so none overlaps', () => {
    const states = placedScene([tile('a', 600, 100), tile('b', 600, 200)], { areas: { template: 'main' }, contents: { main: { arrange: 'column', align: 'start', ids: ['a', 'b'] } } })('p1');
    const a = states.a as Box;
    const b = states.b as Box;
    expect([a.width, a.height]).toEqual([b.width, b.height]);
    expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
  });

  it('leaves compact panels as they are', () => {
    const compactNames = { a: 'North', b: 'Regional team leads' };
    const elements = Object.entries(compactNames).map(([id, name]) => ({ ...tile(id, 400, 300), content: { ...(tile(id, 400, 300).content as Json), children: [label(`${id}-name`, name, {}, { x: 20, y: 170, width: 360, height: 70 })] } }));
    const scene = {
      title: 'Compact',
      elements,
      snapshots: [
        { id: 'p1', title: 'p1', kind: 'key', states: {}, areas: { template: 'main' }, contents: { main: { ids: ['a', 'b'] } } },
        { id: 'p2', title: 'p2', kind: 'key', states: {}, areas: { template: 'aside-main' }, contents: { aside: { arrange: 'column', align: 'start', ids: ['a', 'b'] } } },
      ],
      beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }, { id: 'b2', snapshotId: 'p2', speechSegmentId: 's2' }],
      transitions: [{ id: 't1', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 1, ease: 'settle' }],
    };
    const expanded = expandFreeScene(scene);
    expect(expanded.faults).toEqual([]);
    expect(expanded.compact?.p2).toEqual(['a', 'b']);
    const p2 = (expanded.scene.snapshots as Array<{ id: string; states: Record<string, ElementState> }>).find((picture) => picture.id === 'p2')?.states ?? {};
    expect(p2.b?.width ?? 0).toBeGreaterThan((p2.a?.width ?? 0) + 1);
  });

  it('gives a reveal step that shows one of two its own size', () => {
    const states = placedScene([tile('a', 600, 100), tile('b', 600, 200)], { areas: { template: 'main' }, contents: { main: { arrange: 'column', align: 'start', ids: ['a', 'b'] } }, reveal: { steps: ['a', 'b'], reflow: true } }, { moreSegmentIds: ['s2'] });
    const alone = placedScene([tile('a', 600, 100)], { areas: { template: 'main' }, contents: { main: { arrange: 'column', align: 'start', ids: ['a'] } } })('p1');
    const step = states('p1--step-1');
    expect(step.a).toMatchObject({ width: alone.a?.width, height: alone.a?.height });
    expect(states('p1').a?.height).toBeGreaterThan((alone.a?.height ?? 0) + 1);
  });
});
