import { describe, expect, it } from 'vitest';
import fixture from '../../../../apps/story/frame-areas/fixtures/panel-sizes.json';
import genetics from '../../../../apps/story/frame-areas/fa-genetics.project.json';
import keepGoal from '../../../../apps/story/frame-areas/fa-keep-goal.project.json';
import launchReview from '../../../../apps/story/frame-areas/fa-launch-review.project.json';
import { assembleFreeScene } from '../free/assemble';
import { assembleFreeStory } from '../free/story';
import { DEFAULT_FONT_ID } from '../fonts';
import { estimateMeasurer, type Measuring } from '../measure';
import { resolveWorldStates } from '../nesting';
import { labelFits } from '../text-lines';
import { resolveTimeline, stateAt } from '../timeline';
import type { Element, Project } from '../types';
import type { Box } from '../verbs/arrange';
import { perCharMeasurer } from './measurer-helpers';

/** TM P8.fix2: the findings of the P8 re-review (titles mid-move, X1 with several panels and capped tracks, X2's seed, B3 by mode). */

type Json = Record<string, unknown>;

const MEASURERS: ReadonlyArray<[string, Measuring]> = [
  ['the estimate', { measurer: estimateMeasurer, font: DEFAULT_FONT_ID }],
  ['0.507 em per letter', { measurer: perCharMeasurer(0.507), font: DEFAULT_FONT_ID }],
];
const SAMPLES = 200;
/** Float error a blended length may carry. */
const EPSILON = 1e-6;

/** The children of a panel's paper that keep their height while it moves: icons, and texts that are not bodies (D4). */
function keptChildren(project: Project): Map<string, Element> {
  const byId = new Map(project.story.elements.map((element) => [element.id, element]));
  const isPaper = (element: Element | undefined): boolean => element !== undefined && (element.content.kind === 'plate' || (element.content.kind === 'group' && element.content.layout === undefined));
  const isKept = ({ content }: Element): boolean => content.kind === 'icon' || (content.kind === 'text' && content.style !== 'body');
  return new Map(project.story.elements.filter((element) => element.parentId !== undefined && isPaper(byId.get(element.parentId)) && isKept(element)).map((element) => [element.id, element]));
}

/** The top-level element of a child. */
const rootOf = (project: Project, id: string): Element | undefined => {
  const byId = new Map(project.story.elements.map((element) => [element.id, element]));
  let element = byId.get(id);
  while (element?.parentId !== undefined) element = byId.get(element.parentId);
  return element;
};

/**
 * For every move of a project: how far a kept child's height leaves the range of its two ends (as seen, for a child of a
 * panel anchored to the view), and how far an icon is from square. Both 0 when the children keep their length mid-move.
 */
function worstMidMove(project: Project): { outside: number; where: string; unsquare: number } {
  const kept = keptChildren(project);
  const inView = new Set([...kept.keys()].filter((id) => rootOf(project, id)?.anchor === 'view'));
  let worst = { outside: 0, where: '', unsquare: 0 };
  for (const move of resolveTimeline(project).segments.filter((segment) => segment.kind === 'transition')) {
    const heights = new Map<string, number[]>();
    for (let step = 0; step <= SAMPLES; step += 1) {
      const frame = stateAt(project, move.startSeconds + (move.durationSeconds * step) / SAMPLES);
      for (const state of frame.elements) {
        const element = kept.get(state.elementId);
        if (!element || !state.visible || state.opacity <= 0.05 || state.height <= 0) continue;
        const seen = inView.has(state.elementId) ? state.height / frame.camera.height : state.height;
        heights.set(state.elementId, [...(heights.get(state.elementId) ?? []), seen]);
        if (element.content.kind === 'icon') worst = { ...worst, unsquare: Math.max(worst.unsquare, Math.abs(state.width / state.height - 1)) };
      }
    }
    for (const [id, list] of heights) {
      const [first = 0, last = 0] = [list[0], list[list.length - 1]];
      const outside = Math.max(Math.max(...list) - Math.max(first, last), Math.min(first, last) - Math.min(...list)) / Math.max(first, last);
      if (outside > worst.outside) worst = { ...worst, outside, where: `${String(move.kind === 'transition' ? move.fromSnapshotId : '')} ${id}` };
    }
  }
  return worst;
}

describe('a title keeps its height between its two ends mid-move (P8.fix2)', () => {
  const assembledFixture = assembleFreeStory(fixture.answer, fixture.segments, fixture.id).project;
  const projects: ReadonlyArray<[string, Project | null]> = [
    ['Launch review', launchReview as unknown as Project],
    ['Goal stays visible (its goal panel anchored to the view)', keepGoal as unknown as Project],
    ['Zoom into Genetics', genetics as unknown as Project],
    ['the panel-size fixture', assembledFixture],
  ];

  it.each(projects)('%s: every title and icon of a panel stays within its two ends, every icon square', (_name, project) => {
    expect(project).not.toBeNull();
    const worst = worstMidMove(project as Project);
    expect(worst.outside, worst.where).toBeLessThan(EPSILON);
    expect(worst.unsquare).toBeLessThan(EPSILON);
  });

  it('Launch review p1 to p2: the name of "audience" only shrinks, from 104 to 66', () => {
    const project = launchReview as unknown as Project;
    const move = resolveTimeline(project).segments.find((segment) => segment.kind === 'transition' && segment.fromSnapshotId === 'p1' && segment.toSnapshotId === 'p2');
    expect(move).toBeDefined();
    const heights = Array.from({ length: SAMPLES + 1 }, (_, step) => stateAt(project, (move?.startSeconds ?? 0) + ((move?.durationSeconds ?? 0) * step) / SAMPLES).elements.find((state) => state.elementId === 'audience--name')?.height ?? 0);
    expect(heights[0]).toBeCloseTo(104, 6);
    expect(heights[SAMPLES]).toBeCloseTo(66, 6);
    heights.slice(1).forEach((height, index) => expect(height).toBeLessThanOrEqual((heights[index] ?? 0) + EPSILON));
  });

  it('Goal stays visible p2 to p3: the goal icon keeps its share of its panel while the camera zooms', () => {
    const project = keepGoal as unknown as Project;
    const move = resolveTimeline(project).segments.find((segment) => segment.kind === 'transition' && segment.fromSnapshotId === 'p2' && segment.toSnapshotId === 'p3');
    expect(move).toBeDefined();
    for (let step = 0; step <= SAMPLES; step += 1) {
      const { elements } = stateAt(project, (move?.startSeconds ?? 0) + ((move?.durationSeconds ?? 0) * step) / SAMPLES);
      const [panel, icon] = ['goal', 'goal--icon'].map((id) => elements.find((state) => state.elementId === id));
      expect((icon?.height ?? 0) / (panel?.height ?? 1)).toBeCloseTo(78 / 110, 6);
    }
  });
});

/** A badge 480 × 200 with one name. */
const badge = (id: string, text: string, sizing?: Json): Json => ({
  id,
  tone: 'primary',
  content: { kind: 'panel', type: 'badge', width: 480, height: 200, paper: 'dark', ...(sizing ? { sizing } : {}), children: [{ id: `${id}-name`, content: { kind: 'text', text, style: 'title', align: 'center' }, box: { x: 20, y: 55, width: 440, height: 90 } }] },
});
const main = { id: 'm', content: { kind: 'text', text: 'Main', style: 'title' } };

/** One key picture, as a one-scene answer. */
function oneOf(elements: Json[], picture: Json, measuring: Measuring) {
  const answer = { elements, snapshots: [picture], scenes: [{ id: 'main', title: 'Tags', beats: [{ id: 'b1', snapshotId: String(picture.id), speechSegmentId: 's1' }] }], transitions: [] };
  return assembleFreeStory(answer, [{ id: 's1', text: 'One.' }], 'tags', { measurer: measuring.measurer });
}

describe.each(MEASURERS)('X1: two growing badges in an `auto` column share one letter size, %s', (_name, measuring) => {
  const layouts: ReadonlyArray<[string, Json]> = [
    ['a spread column', { arrange: 'column', ids: ['a', 'b'] }],
    ['a packed column', { arrange: 'column', align: 'start', ids: ['a', 'b'] }],
  ];
  const sizings: ReadonlyArray<[string, Json | undefined]> = [
    ['without match', undefined],
    ['with match', { match: 'tags' }],
  ];
  for (const [layout, side] of layouts) {
    it.each(sizings)(`${layout}, %s: one letter size, no name cut`, (label, sizing) => {
      const picture = { id: 'p1', title: 'Tags', kind: 'key', states: {}, areas: { template: ['side main'], columns: ['auto', '1fr'] }, contents: { side, main: { ids: ['m'] } } };
      const { project, faults } = oneOf([badge('a', 'North', sizing), badge('b', 'Regional team leads in the north', sizing), main], picture, measuring);
      const snapshot = project?.story.snapshots[0];
      const world = snapshot && project ? resolveWorldStates(project.story.elements, snapshot.states) : {};
      expect(world['a-name']?.height).toBeCloseTo(world['b-name']?.height ?? 0, 9);
      expect(world.a?.height).toBeCloseTo(world.b?.height ?? 0, 9);
      for (const id of ['a-name', 'b-name']) {
        const element = project?.story.elements.find((each) => each.id === id) as Element;
        expect(labelFits(measuring, element, world[id] as Box)).toBe(true);
      }
      expect(faults.filter((fault) => fault.includes('text cut off'))).toEqual([]);
      // With `match`, the two take the longer one's width.
      if (label === 'with match') expect(world.a?.width).toBeCloseTo(world.b?.width ?? 0, 9);
      else expect(world.a?.width ?? 0).toBeLessThan(world.b?.width ?? 0);
    });
  }
});

describe('X2: a seeded height reaches only the interim pictures before the key picture that decides it', () => {
  const LONG = 'Each region sent its numbers on time. Two of them grew faster than planned, one held steady, and one fell behind because a large customer moved its orders to the spring. The plan for the next quarter keeps the targets and adds one more person in the north.';
  const note = { id: 'n', tone: 'neutral', content: { kind: 'panel', type: 'note', width: 1000, height: 300, paper: 'dark', children: [{ id: 'n-words', content: { kind: 'text', text: LONG, style: 'body', align: 'left' }, box: { x: 40, y: 40, width: 920, height: 120 } }] } };
  const picture = (id: string, kind: string, extra: Json = {}, size = 0.6): Json => ({ id, title: id, kind, states: {}, areas: { template: 'main' }, contents: { main: { arrange: 'center', ids: ['n'], size } }, ...extra });
  const boxesOf = (snapshots: Json[]) => {
    const keys = snapshots.filter((snapshot) => snapshot.kind === 'key');
    const beats = keys.map((snapshot, index) => ({ id: `b${index + 1}`, snapshotId: String(snapshot.id), speechSegmentId: `s${index + 1}` }));
    const transitions = snapshots.slice(1).map((snapshot, index) => ({ id: `t${index + 1}`, fromSnapshotId: String(snapshots[index]?.id), toSnapshotId: String(snapshot.id), durationSeconds: 1, ease: 'settle' }));
    const { project } = assembleFreeStory({ elements: [note], snapshots, scenes: [{ id: 'main', title: 'Note', beats }], transitions }, keys.map((_, index) => ({ id: `s${index + 1}`, text: `P${index + 1}.` })), 'note');
    return new Map(project?.story.snapshots.map((snapshot) => [snapshot.id, snapshot.states.n]));
  };

  it('keeps an earlier key picture, drawn as a tile, at its own size', () => {
    const alone = boxesOf([picture('p1', 'key', { types: { n: 'tile' } }), picture('p2', 'key', { types: { n: 'note' } })]);
    const seeded = boxesOf([picture('p0', 'interim', {}, 1), picture('p1', 'key', { types: { n: 'tile' } }), picture('p2', 'key', { types: { n: 'note' } })]);
    expect(seeded.get('p1')).toEqual(alone.get('p1'));
    expect(seeded.get('p2')).toEqual(alone.get('p2'));
    // The interim picture before p2 takes the height p2 decided: taller than its units' shape in its cell.
    expect((seeded.get('p0')?.height ?? 0) / (seeded.get('p0')?.width ?? 1)).toBeGreaterThan(300 / 1000 + 0.1);
  });
});

describe('B3 by mode: a panel width that is not a number', () => {
  const panel = { id: 'a', tone: 'primary', content: { kind: 'panel', type: 'card', width: 'hug', height: 200, paper: 'dark', children: [{ id: 'a-name', content: { kind: 'text', text: 'North', style: 'title' }, box: { x: 20, y: 55, width: 440, height: 90 } }] } };
  const snapshot = { id: 'p1', title: 'One', kind: 'key', states: { a: { x: 100, y: 100, width: 960, height: 400, opacity: 1 } } };

  it('is a fault in spec v3, whose guide teaches `sizing`', () => {
    const answer = { elements: [panel], snapshots: [snapshot], scenes: [{ id: 'main', title: 'One', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }], transitions: [] };
    expect(assembleFreeStory(answer, [{ id: 's1', text: 'One.' }], 'one').faults).toContain('Panel "a": "width" is its units, a positive number; to let it grow write "sizing": { "width": "hug" }.');
  });

  it('is read as the preset size in mixed mode, as before P8, so its answers do not newly fail', () => {
    const scene = { title: 'One', elements: [panel], snapshots: [snapshot], beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }], transitions: [] };
    const { project, faults } = assembleFreeScene(scene, [{ id: 's1', text: 'One.' }], 'one');
    expect(project).not.toBeNull();
    expect(faults.filter((fault) => fault.includes('is its units'))).toEqual([]);
  });
});
