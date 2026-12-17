import { describe, expect, it } from 'vitest';
import { toView } from '../anchor';
import { assembleFreeScene } from '../free/assemble';
import { resolveTimeline, stateAt } from '../timeline';
import type { Project } from '../types';

type Json = Record<string, unknown>;

const segments = ['One.', 'Two.', 'Three.', 'Four.', 'Five.'].map((text, index) => ({ id: `s${index + 1}`, text }));

const icon = (id: string, name: string) => ({ id, content: { kind: 'icon', icon: `lucide:${name}`, shape: 'circle' } });
const title = { id: 'title', content: { kind: 'text', text: 'The plan for spring', style: 'title', align: 'left' } };
const words = (id: string, text: string) => ({ id, content: { kind: 'text', text, style: 'title' } });
const elements = [title, icon('a', 'star'), icon('b', 'users'), icon('c', 'rocket'), words('goal', 'Plant trees'), words('note', 'Spring')];

/** The right half of the view, closer. */
const CLOSE = { x: 960, y: 270, width: 960, height: 540 };
const HEADER_MAIN = { template: 'header-main' };
const HEADER_MAIN_FOOTER = { template: 'header-main-footer' };

const transition = (id: string, from: string, to: string) => ({ id, fromSnapshotId: from, toSnapshotId: to, durationSeconds: 1, ease: 'settle' });

/** A free scene of the given pictures, one beat each (the last speaks what is left). */
function scene(snapshots: Json[], own: Json[] = elements, spoken = segments): Json {
  const ids = snapshots.map((snapshot) => String(snapshot.id));
  const beats = ids.map((snapshotId, index) => ({ id: `b${index + 1}`, snapshotId, speechSegmentId: `s${index + 1}` }));
  const more = spoken.slice(ids.length).map((segment) => segment.id);
  const last = beats[beats.length - 1];
  if (last && more.length > 0) Object.assign(last, { moreSegmentIds: more });
  return {
    title: 'Anchor',
    mode: 'free',
    elements: own,
    snapshots: snapshots.map((snapshot) => ({ title: String(snapshot.id), kind: 'key', states: {}, ...snapshot })),
    beats,
    transitions: ids.slice(1).map((id, index) => transition(`t${index + 1}`, ids[index] as string, id)),
  };
}

function assembled(written: Json, spoken = segments): Project {
  const { project, faults } = assembleFreeScene(written, spoken, 'anchor');
  expect(faults).toEqual([]);
  if (!project) throw new Error('no project');
  return project;
}

const anchors = (project: Project): Record<string, string> =>
  Object.fromEntries(project.story.elements.flatMap((element) => (element.anchor === undefined ? [] : [[element.id, element.anchor]])));

const p1 = { id: 'p1', areas: HEADER_MAIN, contents: { header: { ids: ['title'] }, main: { ids: ['a'] } } };
const p2 = { id: 'p2', areas: HEADER_MAIN, contents: { main: { ids: ['a', 'b'] } } };
const p3 = { id: 'p3', areas: HEADER_MAIN, camera: CLOSE, contents: { main: { ids: ['a', 'b', 'c'] } } };

describe('the engine anchors elements to the view (F5)', () => {
  it('anchors a header title kept into a picture with a camera, and not the main items', () => {
    expect(anchors(assembled(scene([p1, p2, p3])))).toEqual({ title: 'view' });
  });

  it('anchors nothing without a camera', () => {
    const p3Wide = { ...p3, camera: undefined };
    expect(anchors(assembled(scene([p1, p2, p3Wide])))).toEqual({});
  });

  it('anchors an element that moves into the footer before the camera moves', () => {
    const first = { id: 'p1', areas: HEADER_MAIN_FOOTER, contents: { header: { ids: ['title'] }, main: { ids: ['goal'] }, footer: { ids: ['note'] } } };
    const second = { id: 'p2', areas: HEADER_MAIN_FOOTER, contents: { main: { ids: ['a'] }, footer: { ids: ['goal'] } } };
    const third = { id: 'p3', areas: HEADER_MAIN_FOOTER, camera: CLOSE, contents: { main: { ids: ['b'] } } };
    const result = anchors(assembled(scene([first, second, third])));
    expect(result.goal).toBe('view');
    expect(result.title).toBe('view');
    expect(result.a).toBeUndefined();
    expect(result.b).toBeUndefined();
  });

  it('does not anchor an element in main at both ends of a camera move', () => {
    const second = { id: 'p2', areas: HEADER_MAIN, camera: CLOSE, contents: { main: { ids: ['a'] } } };
    expect(anchors(assembled(scene([p1, second]))).a).toBeUndefined();
  });

  it('leaves the anchor the answer writes', () => {
    const own = [{ ...title, anchor: 'world' }, ...elements.slice(1)];
    expect(anchors(assembled(scene([p1, p2, p3], own)))).toEqual({ title: 'world' });
  });

  it('anchors the backdrop of a header with its header', () => {
    const shown = { ...HEADER_MAIN, show: { header: {} } };
    const result = anchors(assembled(scene([{ ...p1, areas: shown }, { ...p2, areas: shown }, { ...p3, areas: shown }])));
    expect(result).toEqual({ 'header--area': 'view', title: 'view' });
  });

  it('counts a step picture as its picture', () => {
    const revealed = { id: 'p2', areas: HEADER_MAIN, camera: CLOSE, contents: { main: { ids: ['a', 'b', 'c'] } }, reveal: 'one by one' };
    const spoken = segments.slice(0, 3);
    const project = assembled(scene([p1, revealed], elements, spoken), spoken);
    expect(project.story.snapshots.some((snapshot) => snapshot.id === 'p2--step-1')).toBe(true);
    expect(anchors(project)).toEqual({ title: 'view' });
  });
});

describe('frame parts stand still on screen while the camera moves (review of P5, nit 3)', () => {
  const SIDE_MAIN = { template: ['header header', 'aside main'], divider: true };
  const first = { id: 'p1', areas: SIDE_MAIN, contents: { header: { ids: ['title'] }, aside: { ids: ['note'] }, main: { ids: ['a', 'b'] } } };
  const second = { id: 'p2', areas: SIDE_MAIN, camera: { x: 700, y: 300, width: 960, height: 540 }, contents: { main: { ids: ['b'] } } };

  /** The box of an element as seen, in design pixels, at shares of the camera move. */
  function seenDuringMove(project: Project, id: string): Array<{ x: number; y: number; width: number; height: number }> {
    const move = resolveTimeline(project).segments.find((segment) => segment.kind === 'transition');
    if (!move) throw new Error('no move');
    return [0, 0.25, 0.5, 0.75, 1].map((share) => {
      const frame = stateAt(project, move.startSeconds + share * move.durationSeconds);
      const state = frame.elements.find((each) => each.elementId === id);
      if (!state) throw new Error(`no ${id}`);
      const seen = toView(state, frame.camera);
      return { x: seen.x * 1920, y: seen.y * 1080, width: seen.width * 1920, height: seen.height * 1080 };
    });
  }

  const expectStill = (boxes: ReturnType<typeof seenDuringMove>) => {
    const [start] = boxes;
    for (const box of boxes) for (const side of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(box[side] - (start?.[side] ?? 0))).toBeLessThanOrEqual(1);
  };

  it('anchors a divider of the grid and it stands still', () => {
    const project = assembled(scene([first, second]));
    expect(anchors(project)['view--divider-1']).toBe('view');
    expectStill(seenDuringMove(project, 'view--divider-1'));
  });

  it('anchors the elements of an aside the next picture keeps and they stand still', () => {
    const project = assembled(scene([first, second]));
    expect(anchors(project).note).toBe('view');
    expectStill(seenDuringMove(project, 'note'));
  });

  it('does not anchor an aside element that the next picture places in main', () => {
    const moved = { ...second, contents: { aside: { ids: ['c'] }, main: { ids: ['note'] } } };
    expect(anchors(assembled(scene([first, moved]))).note).toBeUndefined();
  });
});
