import { describe, expect, it } from 'vitest';
import { expandFreeScene } from '../free/helpers';
import { ESTIMATE_MEASURING, measuredSize, type Measuring } from '../measure';
import { perCharMeasurer } from './measurer-helpers';

type Json = Record<string, unknown>;
type State = { x: number; y: number; width: number; height: number };

const m: Measuring = { measurer: perCharMeasurer(0.5), font: 'inter' };

/** One template for every panel: an icon over a name (as in `areas-diagrams.test.ts`). */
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

const ICONS = ['star', 'users', 'rocket'];
const card = (id: string, index: number) => ({ id, use: 'card', with: { name: id.toUpperCase(), icon: `lucide:${ICONS[index % ICONS.length]}` } });
const title = { id: 'title', content: { kind: 'text', text: 'The plan', style: 'title', align: 'left' } };

/** A free scene of one picture of `header-main`: the title in the header, `main` in main. */
function scene(elements: Json[], main: Json): Json {
  return {
    title: 'Diagrams',
    mode: 'free',
    templates,
    elements,
    snapshots: [{ id: 'p1', title: 'p1', kind: 'key', states: {}, areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main } }],
    beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }],
    transitions: [],
  };
}

function statesOf(written: Json, measuring?: Measuring): { faults: string[]; states: Record<string, State> } {
  const result = expandFreeScene(written, measuring ? { measuring } : {});
  const snapshots = (result.scene.snapshots as Json[]) ?? [];
  return { faults: result.faults, states: (snapshots[0]?.states ?? {}) as Record<string, State> };
}

const TEXTS = ['Plan the work', 'Build the first version with the team', 'Test it with users', 'Ship it to every customer we have'];
const ITEMS = TEXTS.map((text, index) => ({ id: `i${index}`, content: { kind: 'text', text, style: 'title' } }));
const plain = scene([title, ...ITEMS], { diagram: 'flow', ids: ITEMS.map(({ id }) => id), direction: 'down' });

describe('a diagram of plain titles', () => {
  it('measures its items with the measurer', () => {
    const estimate = statesOf(plain);
    const measured = statesOf(plain, m);
    expect(estimate.faults).toEqual([]);
    expect(measured.faults).toEqual([]);
    const widths = ITEMS.map(({ id }) => measured.states[id]?.width ?? 0);
    expect(widths).not.toEqual(ITEMS.map(({ id }) => estimate.states[id]?.width ?? 0));
    const scale = (measured.states.i0?.height ?? 0) / 64;
    TEXTS.forEach((text, index) => expect(widths[index]).toBeGreaterThanOrEqual(measuredSize(m, text, 'title', 64).width * scale - 0.5));
    const longest = TEXTS.indexOf(TEXTS.reduce((a, b) => (b.length > a.length ? b : a)));
    expect(Math.max(...widths)).toBe(widths[longest]);
  });

  it('is the estimate when the estimate is passed', () => {
    expect(expandFreeScene(plain, { measuring: ESTIMATE_MEASURING })).toEqual(expandFreeScene(plain));
  });

  it("keeps the estimate's boxes from before P5 (computed on fe73d09)", () => {
    const { faults, states } = statesOf(plain);
    expect(faults).toEqual([]);
    expect(ITEMS.map(({ id }) => states[id])).toEqual([
      { x: 826, y: 379, width: 268, height: 64, opacity: 1 },
      { x: 602, y: 515, width: 716, height: 64, opacity: 1 },
      { x: 779, y: 651, width: 362, height: 64, opacity: 1 },
      { x: 639.5, y: 787, width: 641, height: 64, opacity: 1 },
    ]);
  });
});

describe('a diagram of panels', () => {
  it('keeps the panels sizes with a measurer', () => {
    const ids = ['a', 'b', 'c'];
    const written = scene([title, ...ids.map(card)], { diagram: 'flow', ids });
    const estimate = statesOf(written);
    const measured = statesOf(written, m);
    expect(measured.faults).toEqual(estimate.faults);
    for (const id of ids) expect(measured.states[id]).toEqual(estimate.states[id]);
  });
});
