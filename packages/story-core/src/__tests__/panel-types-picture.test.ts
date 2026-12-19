import { describe, expect, it } from 'vitest';
import { assembleFreeStory } from '../free/story';
import { resolveTimeline, stateAt } from '../timeline';
import type { Project } from '../types';

/** TM P8.8, D7: a panel drawn as another type from one picture on, still one element that moves. */

type Json = Record<string, unknown>;

/** Three panels 400 × 420 (an icon and a name), written as cards. */
const card = (id: string): Json => ({
  id,
  tone: 'primary',
  content: {
    kind: 'panel',
    type: 'card',
    width: 400,
    height: 420,
    paper: 'dark',
    children: [
      { id: `${id}-icon`, content: { kind: 'icon', icon: 'lucide:users', shape: 'circle' }, box: { x: 110, y: 40, width: 180, height: 180 } },
      { id: `${id}-name`, content: { kind: 'text', text: 'Team', style: 'title', align: 'center' }, box: { x: 20, y: 250, width: 360, height: 100 } },
    ],
  },
});
const title = { id: 'title', content: { kind: 'text', text: 'Teams', style: 'title', align: 'left' } };

/** A picture with the three panels in a spread row of `main`; `types` when given. */
const picture = (id: string, types?: Json): Json => ({
  id,
  title: id,
  kind: 'key',
  states: {},
  areas: { template: 'header-main' },
  contents: { header: { ids: ['title'] }, main: { arrange: 'row', ids: ['a', 'b', 'c'] } },
  ...(types === undefined ? {} : { types }),
});

function assembled(snapshots: Json[], elements: Json[] = [title, card('a'), card('b'), card('c')]) {
  const segments = snapshots.map((_, index) => ({ id: `s${index + 1}`, text: `Picture ${index + 1}.` }));
  const beats = snapshots.map((snapshot, index) => ({ id: `b${index + 1}`, snapshotId: String(snapshot.id), speechSegmentId: `s${index + 1}` }));
  const transitions = snapshots.slice(1).map((snapshot, index) => ({ id: `t${index + 1}`, fromSnapshotId: String(snapshots[index]?.id), toSnapshotId: String(snapshot.id), durationSeconds: 1, ease: 'settle' }));
  return assembleFreeStory({ elements, snapshots, scenes: [{ id: 'main', title: 'Teams', beats }], transitions }, segments, 'types');
}

const stateOf = (project: Project | null, snapshotId: string, id: string) => project?.story.snapshots.find((snapshot) => snapshot.id === snapshotId)?.states[id];
const aspect = (project: Project | null, snapshotId: string): number => (stateOf(project, snapshotId, 'a')?.width ?? 0) / (stateOf(project, snapshotId, 'a')?.height ?? 1);

describe('a type per picture (D7)', () => {
  const { project, faults } = assembled([picture('p1'), picture('p2', { a: 'tile' }), picture('p3'), picture('p4', { a: 'card' })]);

  it('draws a card as a tile from the picture that says so on, and back as a card when another says so', () => {
    expect(faults).toEqual([]);
    expect(aspect(project, 'p1')).toBeLessThan(400 / 420 - 0.05);
    expect(aspect(project, 'p2')).toBeCloseTo(400 / 420, 9);
    expect(aspect(project, 'p3')).toBeCloseTo(400 / 420, 9);
    expect(stateOf(project, 'p4', 'a')).toEqual(stateOf(project, 'p1', 'a'));
    // The other panels keep their type.
    for (const snapshotId of ['p2', 'p3']) expect(stateOf(project, snapshotId, 'b')).toEqual(stateOf(project, 'p1', 'b'));
  });

  it('keeps the panel one element, which moves from one size to the other', () => {
    expect(project?.story.elements.filter((element) => element.id === 'a')).toHaveLength(1);
    const move = resolveTimeline(project as Project).segments.find((segment) => segment.kind === 'transition' && segment.fromSnapshotId === 'p1' && segment.toSnapshotId === 'p2');
    const midway = stateAt(project as Project, (move?.startSeconds ?? 0) + (move?.durationSeconds ?? 0) / 2).elements.find((element) => element.elementId === 'a');
    const [from, to] = [stateOf(project, 'p1', 'a')?.height ?? 0, stateOf(project, 'p2', 'a')?.height ?? 0];
    expect(midway?.height).toBeLessThan(Math.max(from, to) - 1);
    expect(midway?.height).toBeGreaterThan(Math.min(from, to) + 1);
  });

  it('draws a card as a note by the note\'s size and keeps the paper of the element: it stays dark', () => {
    const noted = assembled([picture('p1'), picture('p2', { a: 'note' })]);
    expect(noted.faults).toEqual([]);
    // A note keeps its own height in a spread row (a card takes the row's), so the panel is its units' shape there.
    expect(aspect(noted.project, 'p1')).toBeLessThan(400 / 420 - 0.05);
    expect(aspect(noted.project, 'p2')).toBeCloseTo(400 / 420, 9);
    expect(noted.project?.story.elements.find((element) => element.id === 'a')?.content.kind).toBe('group');
  });

  it('keeps a height decided for a body when the panel is drawn as a type that does not grow (P8.fix B5)', () => {
    const LONG = 'Each region sent its numbers on time. Two of them grew faster than planned, one held steady, and one fell behind because a large customer moved its orders to the spring. The plan for the next quarter keeps the targets and adds one more person in the north.';
    const note = { id: 'n', tone: 'neutral', content: { kind: 'panel', type: 'note', width: 1000, height: 300, paper: 'dark', children: [{ id: 'n-words', content: { kind: 'text', text: LONG, style: 'body', align: 'left' }, box: { x: 40, y: 40, width: 920, height: 120 } }] } };
    const centred = (id: string, types?: Json): Json => ({ id, title: id, kind: 'key', states: {}, areas: { template: 'main' }, contents: { main: { arrange: 'center', ids: ['n'], size: 0.6 } }, ...(types === undefined ? {} : { types }) });
    const { project, faults } = assembled([centred('p1'), centred('p2', { n: 'tile' })], [note]);
    expect(stateOf(project, 'p1', 'n')?.height ?? 0).toBeGreaterThan((stateOf(project, 'p1', 'n')?.width ?? 0) * 0.3 + 1);
    expect(stateOf(project, 'p2', 'n')).toEqual(stateOf(project, 'p1', 'n'));
    expect(stateOf(project, 'p2', 'n-words')).toEqual(stateOf(project, 'p1', 'n-words'));
    expect(faults.filter((fault) => fault.includes('body text longer'))).toEqual([]);
  });

  it('faults a name that is no panel and a value that is no type', () => {
    expect(assembled([picture('p1', { title: 'bar' })]).faults).toContain('Snapshot "p1": types names "title", which is not a panel.');
    expect(assembled([picture('p1', { a: 'box' })]).faults).toContain('Snapshot "p1": types gives "a" the type "box"; the types are card, tile, bar, note, badge and generic.');
  });
});
