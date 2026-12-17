import { describe, expect, it } from 'vitest';
import { AREA_MOVE_WINDOWS } from '../areas/move-timing';
import { assembleFreeScene } from '../free/assemble';
import { assembleFreeStory } from '../free/story';
import type { ElementState, Project } from '../types';

type Json = Record<string, unknown>;

const segments = [
  { id: 's1', text: 'This is the plan.' },
  { id: 's2', text: 'Three teams carry it.' },
  { id: 's3', text: 'And one more joins.' },
];

const icon = (id: string, name: string) => ({ id, content: { kind: 'icon', icon: `lucide:${name}`, shape: 'circle' } });
const elements = [{ id: 'title', content: { kind: 'text', text: 'The plan for spring' } }, icon('a', 'star'), icon('b', 'users'), icon('c', 'rocket'), icon('d', 'flag')];

const HEADER_MAIN = { template: 'header-main' };
const picture = (id: string, extra: Json): Json => ({ id, title: id, kind: 'key', states: {}, ...extra });
const transition = (id: string, from: string, to: string) => ({ id, fromSnapshotId: from, toSnapshotId: to, durationSeconds: 1, ease: 'settle', path: 'straight' });

const p1 = picture('p1', { areas: HEADER_MAIN, contents: { header: { ids: ['title'] }, main: { ids: ['a'] } } });
const p2 = picture('p2', { areas: HEADER_MAIN, contents: { main: { ids: ['b'] } } });

/** Two scenes, `one` (p1, s1) and `two` (p2, s2 and s3), and a move p1→p2. */
const answer = (extra: Json = {}): Json => ({
  elements,
  snapshots: [p1, p2],
  scenes: [
    { id: 'one', title: 'One', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] },
    { id: 'two', title: 'Two', beats: [{ id: 'b2', snapshotId: 'p2', speechSegmentId: 's2', moreSegmentIds: ['s3'] }] },
  ],
  transitions: [transition('t1', 'p1', 'p2')],
  ...extra,
});

const statesOf = (project: Project | null, id: string): Record<string, ElementState> => project?.story.snapshots.find((snapshot) => snapshot.id === id)?.states ?? {};
const beatIds = (project: Project | null, scene: string): string[] => project?.story.scenes[scene]?.beats.map((beat) => beat.id) ?? [];

describe('assembleFreeStory: several scenes, one chain of pictures', () => {
  it('assembles two scenes without faults and keeps the header across the boundary', () => {
    const { project, faults } = assembleFreeStory(answer(), segments, 'story');
    expect(faults).toEqual([]);
    expect(project?.story.sceneIds).toEqual(['one', 'two']);
    expect(beatIds(project, 'one')).toEqual(['b1']);
    expect(beatIds(project, 'two')).toEqual(['b2']);
    expect(project?.story.scenes.two?.title).toBe('Two');
    expect(statesOf(project, 'p2').title).toEqual(statesOf(project, 'p1').title);
    expect(project?.story.snapshots.find((snapshot) => snapshot.id === 'p2')?.areas).toBeDefined();
  });

  it('times the move across the boundary by D11', () => {
    const { project } = assembleFreeStory(answer(), segments, 'story');
    const timing = project?.story.transitions.find((one) => one.id === 't1')?.timing ?? {};
    expect(timing.title).toBeUndefined();
    expect(timing.a).toEqual(AREA_MOVE_WINDOWS.leaving);
    expect(timing.b).toEqual(AREA_MOVE_WINDOWS.entering);
  });

  it('moves an element across the boundary under the same id', () => {
    const second = picture('p2', { areas: { template: 'aside-main' }, contents: { aside: { ids: ['a'] }, main: { ids: ['b'] } } });
    const { project, faults } = assembleFreeStory(answer({ snapshots: [p1, second] }), segments, 'story');
    expect(faults).toEqual([]);
    const before = statesOf(project, 'p1').a;
    const after = statesOf(project, 'p2').a;
    expect(after).toBeDefined();
    expect(after?.opacity).toBe(1);
    expect(after?.x).not.toBe(before?.x);
  });

  it('groups the steps of a reveal into the scene of their beat', () => {
    const revealed = picture('p2', { areas: HEADER_MAIN, contents: { main: { arrange: 'row', ids: ['b', 'c'] } }, reveal: { steps: ['b', 'c'] } });
    const { project, faults } = assembleFreeStory(answer({ snapshots: [p1, revealed] }), segments, 'story');
    expect(faults).toEqual([]);
    expect(beatIds(project, 'one')).toEqual(['b1']);
    expect(beatIds(project, 'two')).toEqual(['b2--step-1', 'b2--step-2']);
    expect(project?.story.scenes.two?.beats.map((beat) => beat.snapshotId)).toEqual(['p2--step-1', 'p2']);
  });

  it('reads a v1 free answer as assembleFreeScene does', () => {
    const v1 = (id: string, x: number): Json => picture(id, { states: { title: { x: 160, y: 100, width: 1600, height: 140, opacity: 1 }, a: { x, y: 400, width: 300, height: 300, opacity: 1 } } });
    const parts = { elements, snapshots: [v1('p1', 200), v1('p2', 1200)], transitions: [transition('t1', 'p1', 'p2')] };
    const beats = [
      { id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' },
      { id: 'b2', snapshotId: 'p2', speechSegmentId: 's2', moreSegmentIds: ['s3'] },
    ];
    const story = assembleFreeStory({ ...parts, scenes: [{ id: 'main', title: 'Plan', beats }] }, segments, 'v1');
    const scene = assembleFreeScene({ ...parts, title: 'Plan', beats }, segments, 'v1');
    expect(story.project).not.toBeNull();
    expect(story).toEqual(scene);
  });

  it('carries the palette and the icons of the answer', () => {
    const palette = { primary: '#123456' };
    const icons = { spark: { viewBox: '0 0 24 24', paths: ['M0 0L24 24'] } };
    const { project } = assembleFreeStory(answer({ palette, icons }), segments, 'story');
    expect(project?.theme?.palette).toMatchObject(palette);
    expect(project?.assets?.icons).toEqual(icons);
  });
});

describe('assembleFreeStory: faults', () => {
  const faultsOf = (written: unknown) => {
    const result = assembleFreeStory(written, segments, 'story');
    expect(result.project).toBeNull();
    return result.faults;
  };
  const scenes = (list: unknown[]) => answer({ scenes: list });
  const beat = (id: string) => ({ id, snapshotId: 'p1', speechSegmentId: 's1' });

  it('faults an answer that is not an object', () => {
    expect(faultsOf([])).toEqual(['The answer is not one JSON object.']);
  });

  it('faults an answer without scenes', () => {
    expect(faultsOf(scenes([]))).toEqual(['The answer has no scenes.']);
  });

  it('faults a scene without an id', () => {
    expect(faultsOf(scenes([{ beats: [beat('b1')] }]))).toEqual(['Scene 1 has no "id".']);
  });

  it('faults two scenes with one id', () => {
    expect(faultsOf(scenes([{ id: 'one', beats: [beat('b1')] }, { id: 'one', beats: [beat('b2')] }]))).toEqual(['Scene "one" is listed twice.']);
  });

  it('faults a scene without beats', () => {
    expect(faultsOf(scenes([{ id: 'one', beats: [] }]))).toEqual(['Scene "one" has no beats.']);
  });

  it('faults a beat without an id', () => {
    expect(faultsOf(scenes([{ id: 'one', beats: [{ snapshotId: 'p1', speechSegmentId: 's1' }] }]))).toEqual(['Scene "one": every beat needs an "id".']);
  });

  it('faults one beat id in two scenes', () => {
    expect(faultsOf(scenes([{ id: 'one', beats: [beat('b1')] }, { id: 'two', beats: [beat('b1')] }]))).toEqual(['Beat "b1" is listed twice.']);
  });

  it('faults a contents entry naming an unknown element', () => {
    const unknown = picture('p2', { areas: HEADER_MAIN, contents: { main: { ids: ['ghost'] } } });
    expect(faultsOf(answer({ snapshots: [p1, unknown] })).length).toBeGreaterThan(0);
  });

  it('returns the project and the fault of an empty main', () => {
    const empty = picture('p2', { areas: HEADER_MAIN, contents: { main: { ids: ['b'] } }, states: { b: { opacity: 0 } } });
    const { project, faults } = assembleFreeStory(answer({ snapshots: [p1, empty] }), segments, 'story');
    expect(project).not.toBeNull();
    expect(faults).toContain('Picture "p2": the area "main" is empty. A main replaces what it held: place elements in it, or leave the area out.');
  });
});
