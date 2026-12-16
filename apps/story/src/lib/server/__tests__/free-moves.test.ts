import { describe, expect, it } from 'vitest';
import type { ElementState } from '@visual-flow/story-core';
import { expandFreeScene } from '../free-helpers';
import { helperTiming, readHelpers } from '../free-moves';

const camera = { x: 0, y: 0, width: 1920, height: 1080 };
type Json = Record<string, unknown>;
const icon = (id: string): Json => ({ id, tone: 'primary', content: { kind: 'icon', icon: 'lucide:armchair', shape: 'rounded' } });
const plate = (id: string): Json => ({ id, content: { kind: 'panel', width: 400, height: 360, paper: 'dark', children: [{ id: `${id}-name`, content: { kind: 'text', text: id, style: 'title' }, box: { x: 20, y: 120, width: 360, height: 120 } }] } });

function scene(elements: Json[], snapshots: Json[]): Json {
  return {
    title: 'Boxes',
    mode: 'free',
    elements,
    snapshots: snapshots.map((snapshot, index) => ({ id: `p${index + 1}`, title: `p${index + 1}`, kind: 'key', camera, states: {}, ...snapshot })),
    beats: snapshots.map((_, index) => ({ id: `b${index + 1}`, snapshotId: `p${index + 1}`, speechSegmentId: `s${index + 1}` })),
    transitions: snapshots.slice(1).map((_, index) => ({ id: `t${index + 1}`, fromSnapshotId: `p${index + 1}`, toSnapshotId: `p${index + 2}`, durationSeconds: 1.5 })),
  };
}
const statesOf = (expanded: Json, index: number): Record<string, ElementState> => ((expanded.snapshots as Json[])[index]?.states ?? {}) as Record<string, ElementState>;
const timingOf = (expanded: Json, index: number): Record<string, { start: number; end: number }> => ((expanded.transitions as Json[])[index]?.timing ?? {}) as Record<string, { start: number; end: number }>;

describe('fill', () => {
  const seats = ['a', 'b', 'c', 'd'];
  const area = { x: 100, y: 100, width: 1000, height: 300 };

  it('puts the items in square slots with placeholders behind them, shows the first count, and brings the new ones in one by one', () => {
    const { scene: out, faults, choreographed } = expandFreeScene(scene(seats.map(icon), [{ fill: { ids: seats, capacity: 6, count: 1, columns: 3, area } }, { fill: { ids: seats, capacity: 6, count: 3, columns: 3, area } }]));
    expect(faults).toEqual([]);
    expect((out.elements as Json[]).slice(0, 6).map((element) => element.id)).toEqual(['a--slot-1', 'a--slot-2', 'a--slot-3', 'a--slot-4', 'a--slot-5', 'a--slot-6']);
    const second = statesOf(out, 1);
    expect(second.a).toMatchObject({ width: second['a--slot-1']?.width, height: second['a--slot-1']?.width, opacity: 1 });
    expect(second.d?.opacity).toBe(0);
    const timing = timingOf(out, 0);
    expect(Object.keys(timing)).toEqual(['b', 'c']);
    expect(timing.b?.start).toBeLessThan(timing.c?.start ?? 0);
    expect(choreographed).toEqual(['p1', 'p2']);
  });

  it('draws no placeholders when asked, sets items inside their slot with an inset, and fills the box of a container', () => {
    const tray = { id: 'tray', content: { kind: 'shape', shape: 'rect' } };
    const { scene: out, faults } = expandFreeScene(scene([tray, ...seats.map(icon)], [{ fill: { ids: seats, in: 'tray', padding: 50, placeholders: false, inset: 10, columns: 4 }, states: { tray: { x: 0, y: 0, width: 1000, height: 400, opacity: 1 } } }]));
    expect(faults).toEqual([]);
    expect((out.elements as Json[]).some((element) => String(element.id).includes('--slot-'))).toBe(false);
    const a = statesOf(out, 0).a;
    // Area 900 × 300 in 4 columns with gaps of 24: slots 207 wide, squares of 207 → inset 10 leaves 187.
    expect(a?.width).toBeCloseTo(187, 0);
    expect(a?.x).toBeCloseTo(60, 0);
  });

  it('keeps a box the model wrote', () => {
    const { scene: out } = expandFreeScene(scene(seats.map(icon), [{ fill: { ids: seats, area }, states: { a: { x: 5, y: 6, width: 70, height: 70, opacity: 1 } } }]));
    expect(statesOf(out, 0).a).toMatchObject({ x: 5, y: 6, width: 70 });
  });

  it('makes slots of the shape asked for: wide cards, or the whole cell', () => {
    const cards = ['a', 'b', 'c', 'd', 'e', 'f'];
    const column = { x: 100, y: 100, width: 400, height: 800 };
    const { scene: out, faults } = expandFreeScene(scene(cards.map(plate), [{ fill: { ids: cards, area: column, columns: 1, aspect: 3, gap: 20 } }]));
    expect(faults).toEqual([]);
    const a = statesOf(out, 0)['a--slot-1'];
    // Six cells of 400 × 116.7 in one column: a card three times as wide as high takes the width, 400 × 133 would be too high, so 350 × 116.7.
    expect(a?.width).toBeCloseTo(350, 0);
    expect(a?.height).toBeCloseTo(116.7, 0);
    const whole = expandFreeScene(scene(cards.map(plate), [{ fill: { ids: cards, area: column, columns: 1, aspect: 'cell', gap: 20 } }])).scene;
    expect(statesOf(whole, 0)['a--slot-1']).toMatchObject({ x: 100, width: 400 });
  });

  it('fills column by column from the top, also when the last column is short', () => {
    const seven = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const { scene: out } = expandFreeScene(scene(seven.map(icon), [{ fill: { ids: seven, area: { x: 0, y: 0, width: 900, height: 900 }, columns: 3, order: 'columns', gap: 0 } }]));
    const at = (id: string): [number, number] => [Math.round(statesOf(out, 0)[id]?.x ?? -1), Math.round(statesOf(out, 0)[id]?.y ?? -1)];
    expect(['a', 'b', 'c', 'd', 'g'].map(at)).toEqual([[0, 0], [0, 300], [0, 600], [300, 0], [600, 0]]);
  });

  it('names what is wrong', () => {
    const shapes = readHelpers({ fill: { ids: ['a'], area, aspect: 0, order: 'diagonal' } }, 'Snapshot "p1"', new Set(['a']));
    expect(shapes.faults).toEqual(['Snapshot "p1": fill: "aspect" must be a number from 0.1 to 20 (width ÷ height of a slot) or "cell".', 'Snapshot "p1": fill: "order" must be rows or columns.']);
    const { faults } = readHelpers({ fill: { ids: ['x'] } }, 'Snapshot "p1"', new Set(['a']));
    expect(faults).toEqual(['Snapshot "p1": fill names elements that do not exist: x.', 'Snapshot "p1": fill needs an "area" { "x", "y", "width", "height" } or "in": the id of its container.']);
  });
});

describe('open', () => {
  const ids = ['plan', 'build', 'test', 'front', 'back'];
  const row = { arrange: [{ ids: ['plan', 'build', 'test'], layout: 'row', area: { x: 100, y: 360, width: 1720, height: 360 } }] };

  it('puts the others in a dimmed rail, the opened one at the top, its parts in a row under it with lines, and times the move', () => {
    const { scene: out, faults } = expandFreeScene(scene(ids.map(plate), [row, { open: { id: 'build', into: ['front', 'back'], others: ['plan', 'test'] } }]));
    expect(faults).toEqual([]);
    const states = statesOf(out, 1);
    expect(states.plan?.opacity).toBe(0.45);
    expect(states.plan?.x).toBeLessThan(states.build?.x ?? 0);
    expect(states.build?.y).toBeLessThan(states.front?.y ?? 0);
    expect(states.front?.y).toBeCloseTo(states.back?.y ?? 0, 3);
    expect(states['build--to-front']).toMatchObject({ opacity: 1, draw: 1 });
    expect((out.elements as Json[]).find((element) => element.id === 'build--to-back')?.content).toMatchObject({ kind: 'connector', fromId: 'build', toId: 'back' });
    const timing = timingOf(out, 0);
    expect(timing.build).toEqual({ start: 0, end: 0.35 });
    expect(timing.front?.start).toBeGreaterThan(timing.plan?.start ?? 1);
  });

  it('lets the others leave with rail hide, and needs a camera or an area', () => {
    const { scene: out } = expandFreeScene(scene(ids.map(plate), [row, { open: { id: 'build', into: ['front'], others: ['plan', 'test'], rail: 'hide', lines: false } }]));
    expect(statesOf(out, 1).plan).toBeUndefined();
    const { faults } = expandFreeScene({ ...scene(ids.map(plate), [{ open: { id: 'build', into: ['front'] } }]), snapshots: [{ id: 'p1', title: 'p1', kind: 'key', states: {}, open: { id: 'build', into: ['front'] } }] });
    expect(faults).toContain('Snapshot "p1": open needs the snapshot\'s "camera" or an "area".');
  });
});

describe('move', () => {
  const box = (x: number, y: number): ElementState => ({ x, y, width: 400, height: 120, opacity: 1 });

  it('moves what changes column first, one by one, then what makes room, on an arc unless told', () => {
    const before = { a: box(100, 200), b: box(100, 350), c: box(100, 500) };
    const after = { a: box(700, 200), b: box(100, 200), c: box(100, 350) };
    const { timing, path } = helperTiming({ fill: [], open: null, move: { order: [], path: 'arc' } }, before, after);
    expect(path).toBe('arc');
    expect(timing.a?.start).toBe(0);
    expect(timing.b?.start).toBeGreaterThan(0);
    expect(timing.c?.start).toBeGreaterThanOrEqual(timing.b?.start ?? 0);
  });

  it('keeps the timing the model wrote for an element', () => {
    const tile = (id: string): Json => ({ id, content: { kind: 'shape', shape: 'rounded' } });
    const written = scene([tile('a'), tile('b')], [{ states: { a: box(100, 200), b: box(100, 400) } }, { move: true, states: { a: box(800, 200), b: box(800, 400) } }]);
    (written.transitions as Json[])[0] = { ...(written.transitions as Json[])[0], timing: { a: { start: 0.5, end: 1 } } };
    const { scene: out } = expandFreeScene(written);
    expect(timingOf(out, 0).a).toEqual({ start: 0.5, end: 1 });
    expect((out.transitions as Json[])[0]?.path).toBe('arc');
  });
});
