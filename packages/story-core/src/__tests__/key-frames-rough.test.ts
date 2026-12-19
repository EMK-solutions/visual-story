import { describe, expect, it } from 'vitest';
import { stagger } from '../free/moves';
import { ROUGH_WINDOWS, roughTiming, withRoughTiming } from '../key-frames/rough';
import type { HintMove, KeyFrameHint } from '../key-frames/types';
import { DEMO_FRAME, SCHEMA_VERSION, type ElementState, type Project, type Transition } from '../types';

type States = Record<string, ElementState>;

const box = (x: number, y: number, opacity = 1, size = 200): ElementState => ({ x, y, width: size, height: size, opacity });
const noParent = (): string | undefined => undefined;

/** `gone` leaves, `slide` moves, `still` stays, `fresh` enters. */
const BEFORE: States = { gone: box(100, 100), slide: box(500, 100), still: box(900, 100), fresh: box(1300, 100, 0) };
const AFTER: States = { gone: box(100, 100, 0), slide: box(500, 400), still: box(900, 100), fresh: box(1300, 100) };

const timed = (moves: HintMove[]) => roughTiming(moves, BEFORE, AFTER, noParent);

describe('roughTiming: the windows of each rule', () => {
  it.each<[string, HintMove[], keyof typeof ROUGH_WINDOWS]>([
    ['cut', ['cut'], 'cut'],
    ['fade', ['fade'], 'fade'],
    ['fade with a camera word', ['fade', 'zoom-out'], 'fade'],
    ['replace', ['replace'], 'replace'],
    ['move', ['move'], 'otherwise'],
    ['morph', ['morph'], 'otherwise'],
    ['count', ['count'], 'otherwise'],
    ['pan', ['pan'], 'otherwise'],
  ])('%s: leaving, moving and entering windows of its row', (_name, moves, rule) => {
    const row = ROUGH_WINDOWS[rule];
    expect(timed(moves)).toEqual({ gone: row.leaving, slide: row.moving, fresh: row.entering });
  });

  it('gives the rows the windows of the table', () => {
    expect(timed(['cut'])).toEqual({ gone: { start: 0, end: 0.5 }, slide: { start: 0, end: 1 }, fresh: { start: 0.5, end: 1 } });
    expect(timed(['fade'])).toEqual({ gone: { start: 0, end: 0.6 }, slide: { start: 0, end: 1 }, fresh: { start: 0.4, end: 1 } });
    expect(timed(['replace'])).toEqual({ gone: { start: 0, end: 0.5 }, slide: { start: 0.2, end: 1 }, fresh: { start: 0.5, end: 1 } });
    expect(timed(['move'])).toEqual({ gone: { start: 0, end: 0.4 }, slide: { start: 0.2, end: 1 }, fresh: { start: 0.5, end: 1 } });
  });

  it('build: leaving 0 to 0.3, moving 0 to 0.5, one entering element from 0.3 to 1', () => {
    expect(timed(['build'])).toEqual({ gone: { start: 0, end: 0.3 }, slide: { start: 0, end: 0.5 }, fresh: { start: 0.3, end: 1 } });
  });

  it('gives an element that stays no window', () => {
    for (const moves of [['cut'], ['fade'], ['replace'], ['build'], ['move']] as HintMove[][]) expect(timed(moves)).not.toHaveProperty('still');
  });
});

describe('roughTiming: words together', () => {
  const three: States = { a: box(100, 500), b: box(900, 200), c: box(100, 200) };
  const hidden: States = { a: box(100, 500, 0), b: box(900, 200, 0), c: box(100, 200, 0) };

  it('build + replace staggers the entering elements from 0.5', () => {
    const windows = roughTiming(['build', 'replace'], hidden, three, noParent);
    const starts = ['c', 'b', 'a'].map((id) => windows[id]?.start);
    expect(starts[0]).toBe(0.5);
    expect(starts).toEqual([...starts].sort((x, y) => (x ?? 0) - (y ?? 0)));
    expect(Object.values(windows).every((window) => window.start >= 0.5 && window.end <= 1)).toBe(true);
  });

  it('build + move gives the moving elements 0.2 to 1', () => {
    expect(timed(['build', 'move']).slide).toEqual({ start: 0.2, end: 1 });
    expect(timed(['build', 'morph']).slide).toEqual({ start: 0.2, end: 1 });
  });

  it('a camera word adds no window: zoom-in + build equals build', () => {
    expect(timed(['zoom-in', 'build'])).toEqual(timed(['build']));
  });

  it('count adds no window: move + count equals move', () => {
    expect(timed(['move', 'count'])).toEqual(timed(['move']));
  });

  it('build: three entering elements one after another in reading order, all within 0.3 to 1', () => {
    const windows = roughTiming(['build'], hidden, three, noParent);
    const order = Object.keys(windows).sort((x, y) => (windows[x]?.start ?? 0) - (windows[y]?.start ?? 0));
    expect(order).toEqual(['c', 'b', 'a']);
    const starts = order.map((id) => windows[id]?.start ?? 0);
    expect(starts[0]).toBe(0.3);
    expect(starts[1]).toBeGreaterThan(starts[0] ?? 0);
    expect(starts[2]).toBeGreaterThan(starts[1] ?? 0);
    expect(Object.values(windows).every((window) => window.start >= 0.3 && window.end <= 1)).toBe(true);
  });
});

describe('roughTiming: children', () => {
  const parents: Record<string, string> = { 'panel--a': 'panel', 'panel--a--b': 'panel--a', 'box--a': 'box' };
  const parentOf = (id: string): string | undefined => parents[id];

  it('a child of an entering panel, at any depth, takes the panel window', () => {
    const before: States = { panel: box(100, 100, 0), 'panel--a': box(0, 0, 0, 0.5), 'panel--a--b': box(0, 0, 0, 0.5), other: box(800, 100, 0) };
    const after: States = { panel: box(100, 100), 'panel--a': box(0, 0, 1, 0.5), 'panel--a--b': box(0, 0, 1, 0.5), other: box(800, 100) };
    const windows = roughTiming(['build'], before, after, parentOf);
    expect(windows['panel--a']).toEqual(windows.panel);
    expect(windows['panel--a--b']).toEqual(windows.panel);
    expect(windows.panel).not.toEqual(windows.other);
  });

  it('a child of a panel that stays keeps its own window', () => {
    const before: States = { box: box(100, 100), 'box--a': box(0, 0, 0, 0.5) };
    const after: States = { box: box(100, 100), 'box--a': box(0, 0, 1, 0.5) };
    const windows = roughTiming(['move'], before, after, parentOf);
    expect(windows).not.toHaveProperty('box');
    expect(windows['box--a']).toEqual(ROUGH_WINDOWS.otherwise.entering);
  });
});

/** Two frames p1 → p2 with `BEFORE` and `AFTER`, the move `transition`, and one hand transition that is not code-made. */
function project(transition: Partial<Transition> = {}): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: ['s1', 's2', 's3'].map((id) => ({ id, text: `${id}.`, durationSeconds: 2 })) },
    story: {
      id: 'rough',
      elements: ['gone', 'slide', 'still', 'fresh'].map((id) => ({ id, content: { kind: 'icon', icon: 'star' } })),
      snapshots: [
        { id: 'p1', title: 'One', states: BEFORE },
        { id: 'p2', title: 'Two', states: AFTER },
        { id: 'p3', title: 'Three', states: BEFORE },
      ],
      sceneIds: ['main'],
      scenes: {
        main: {
          id: 'main',
          beats: [
            { id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' },
            { id: 'b2', snapshotId: 'p2', speechSegmentId: 's2' },
            { id: 'b3', snapshotId: 'p3', speechSegmentId: 's3' },
          ],
        },
      },
      transitions: [
        { id: 'kf-p2', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 1.2, path: 'straight', ...transition },
        { id: 'hand', fromSnapshotId: 'p2', toSnapshotId: 'p3', durationSeconds: 1 },
      ],
    },
  };
}

const hint = (moves: HintMove[]): KeyFrameHint => ({ moves, text: 'The move.', keeps: [] });
const timingOf = (result: Project, id = 'kf-p2') => result.story.transitions.find((transition) => transition.id === id)?.timing;

describe('withRoughTiming', () => {
  it('times a code-made move by its hint words, and by FALLBACK_MOVES without a hint', () => {
    expect(timingOf(withRoughTiming(project(), { hints: { p2: hint(['cut']) } }))).toEqual(timed(['cut']));
    expect(timingOf(withRoughTiming(project(), { hints: {} }))).toEqual(timed(['move']));
  });

  it('keeps a window the engine already gave', () => {
    const engine = { slide: { start: 0.1, end: 0.9 }, fresh: { start: 0.6, end: 0.95 } };
    const timing = timingOf(withRoughTiming(project({ timing: engine }), { hints: { p2: hint(['move']) } }));
    expect(timing).toEqual({ ...timed(['move']), ...engine });
  });

  it('with build, the rough window of an entering element wins over the engine; the others keep the engine one', () => {
    const engine = { slide: { start: 0.1, end: 0.9 }, fresh: { start: 0.6, end: 0.95 } };
    const timing = timingOf(withRoughTiming(project({ timing: engine }), { hints: { p2: hint(['build']) } }));
    expect(timing?.fresh).toEqual(timed(['build']).fresh);
    expect(timing?.slide).toEqual(engine.slide);
  });

  it('leaves a transition that is not code-made alone', () => {
    const result = withRoughTiming(project(), { hints: { p2: hint(['cut']), p3: hint(['cut']) } });
    expect(result.story.transitions.find((transition) => transition.id === 'hand')).toEqual(project().story.transitions[1]);
  });

  it('never changes the project it is given, and gives the same result twice', () => {
    const input = project({ timing: { slide: { start: 0.1, end: 0.9 } } });
    const copy = JSON.parse(JSON.stringify(input)) as Project;
    const read = { hints: { p2: hint(['build']) } };
    const first = withRoughTiming(input, read);
    expect(input).toEqual(copy);
    expect(withRoughTiming(input, read)).toEqual(first);
  });
});

describe('roughTiming: lines follow their ends (review round 1, blocking 1)', () => {
  const before: States = { a: box(100, 400), b: box(500, 400, 0), c: box(900, 400, 0), 'a--b': box(0, 0, 0, 0), 'b--c': box(0, 0, 0, 0) };
  const after: States = { a: box(100, 400), b: box(500, 400), c: box(900, 400), 'a--b': box(0, 0, 1, 0), 'b--c': box(0, 0, 1, 0) };
  const lines = new Map([
    ['a--b', { fromId: 'a', toId: 'b' }],
    ['b--c', { fromId: 'b', toId: 'c' }],
  ]);

  it('build: a line never joins the stagger; it starts when its last end is done, at most 0.9', () => {
    const windows = roughTiming(['build'], before, after, noParent, lines);
    expect({ b: windows.b, c: windows.c }).toEqual(stagger(['b', 'c'], 0.3, 1));
    expect(windows['a--b']).toEqual({ start: windows.b?.end, end: 1 });
    expect(windows['b--c']).toEqual({ start: 0.9, end: 1 });
  });

  it('without lines named, a connector box is staggered as any element (the old reading)', () => {
    const windows = roughTiming(['build'], before, after, noParent);
    expect(windows['a--b']?.start).toBe(0.3);
  });
});
