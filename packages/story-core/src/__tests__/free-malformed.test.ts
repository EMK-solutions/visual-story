import { describe, expect, it } from 'vitest';
import { assembleFreeScene } from '../free/assemble';

/**
 * Malformed answers give an "Invalid project" fault, as before P5, and never throw: the P5 helpers (`viewAnchors`,
 * `countOnce`, `fadedStates`) skip what the project's validation reports.
 */

type Json = Record<string, unknown>;

const segments = ['One.', 'Two.'].map((text, index) => ({ id: `s${index + 1}`, text }));
const icon = (id: string, name: string) => ({ id, content: { kind: 'icon', icon: `lucide:${name}`, shape: 'circle' } });
const title = { id: 'title', content: { kind: 'text', text: 'Title words', style: 'title' } };
const box = (x: number) => ({ x, y: 100, width: 200, height: 200, opacity: 1 });

/** A camera move from `header-main` into a zoomed `header-main`, with the given `via`. */
function viaScene(via: unknown): Json {
  return {
    title: 'x',
    mode: 'free',
    elements: [title, icon('a', 'star')],
    snapshots: [
      { id: 'p1', title: 'p1', kind: 'key', states: {}, areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { ids: ['a'] } } },
      { id: 'p2', title: 'p2', kind: 'key', states: {}, camera: { x: 480, y: 270, width: 960, height: 540 }, areas: { template: 'header-main' }, contents: { main: { ids: ['a'] } } },
    ],
    beats: [
      { id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' },
      { id: 'b2', snapshotId: 'p2', speechSegmentId: 's2' },
    ],
    transitions: [{ id: 't1', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 1, via }],
  };
}

/** One picture of three icons, spoken over both segments. */
function onePicture(snapshot: Json): Json {
  return {
    title: 'x',
    mode: 'free',
    elements: [icon('a', 'star'), icon('b', 'users'), icon('c', 'rocket')],
    snapshots: [{ id: 'p1', title: 'p1', kind: 'key', ...snapshot }],
    beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1', moreSegmentIds: ['s2'] }],
    transitions: [],
  };
}

const firstFault = (scene: Json): string => {
  const result = assembleFreeScene(scene, segments, 'x');
  expect(result.project).toBeNull();
  return result.faults[0] ?? '';
};

describe('malformed answers fault instead of throwing', () => {
  it('a via that is a string', () => {
    expect(firstFault(viaScene('p1b'))).toBe('Invalid project: story.transitions["t1"].via: Invalid input: expected array, received string');
  });

  it('a via entry that is null', () => {
    expect(firstFault(viaScene([null]))).toBe('Invalid project: story.transitions["t1"].via.0: Invalid input: expected object, received null');
  });

  it('a via that is a number', () => {
    expect(firstFault(viaScene(42))).toBe('Invalid project: story.transitions["t1"].via: Invalid input: expected array, received number');
  });

  it('a reveal (build) over a picture with a null state', () => {
    const scene = onePicture({ states: { a: box(100), b: box(400), c: null }, build: { steps: [['a'], ['b']] } });
    expect(firstFault(scene)).toBe('Invalid project: story.snapshots["p1--step-1"].states.c: Invalid input: expected object, received null');
  });

  it('a dim of a null state', () => {
    const scene = onePicture({ states: { a: box(100), b: null }, dim: { ids: ['b'] } });
    expect(firstFault(scene)).toBe('Invalid project: story.snapshots["p1"].states.b: Invalid input: expected object, received null');
  });

  it('areas and a reveal beside a null state', () => {
    const scene = onePicture({ states: { c: null }, areas: { template: 'main' }, contents: { main: { ids: ['a', 'b'] } }, reveal: 'one by one' });
    expect(firstFault(scene)).toBe('Invalid project: story.snapshots["p1--step-1"].states.c: Invalid input: expected object, received null');
  });
});
