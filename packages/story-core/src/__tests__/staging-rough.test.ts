import { describe, expect, it } from 'vitest';
import { assembleKeyFrames } from '../key-frames/assemble';
import { withRoughTiming } from '../key-frames/rough';
import type { HintMove } from '../key-frames/types';
import { DEMO_FRAME, SCHEMA_VERSION, VERTICAL_FRAME, type Element, type ElementState, type Frame, type Project } from '../types';
import { moveLooks, type Look } from './staging-helpers';

type Json = Record<string, unknown>;

const BESIDE = { kind: 'beside', side: 'left' };
const STACKED = { kind: 'stacked', speaker: 'top' };
const TOLERANCE = 0.5;
const CARDS = ['one', 'two', 'three'];

const card = (id: string): Json => ({
  id,
  content: {
    kind: 'panel',
    type: 'card',
    width: 480,
    height: 320,
    paper: 'dark',
    children: [
      { id: `${id}-icon`, content: { kind: 'icon', icon: 'lucide:star' }, box: { x: 30, y: 30, width: 110, height: 110 } },
      { id: `${id}-name`, content: { kind: 'text', text: 'Shops', style: 'title', align: 'left' }, box: { x: 30, y: 180, width: 420, height: 100 } },
    ],
  },
});

/** Two frames with one title of the full width and one row of three cards, in two layouts. */
function storyboard(stagings: [Json | undefined, Json | undefined], moves: HintMove[]): Json {
  return {
    keyVisuals: [{ id: 'card', name: 'Card', role: 'A card.', elementId: 'one' }],
    elements: [{ id: 'title', content: { kind: 'text', text: 'The plan', style: 'title', align: 'left' } }, ...CARDS.map(card)],
    snapshots: stagings.map((staging, index) => ({
      id: `p${index + 1}`,
      title: `P${index + 1}`,
      ...(staging ? { staging } : {}),
      areas: { template: 'header-main' },
      contents: { header: { ids: ['title'] }, main: { ids: CARDS, arrange: 'row' } },
      ...(index > 0 ? { hint: { moves, text: 'The move.', keeps: ['title'] } } : {}),
    })),
    scenes: [{ id: 'main', title: 'Main', beats: [1, 2].map((n) => ({ id: `b${n}`, snapshotId: `p${n}`, speechSegmentId: `s${n}` })) }],
  };
}

function assembled(stagings: [Json | undefined, Json | undefined], moves: HintMove[], frame: Frame): Project {
  const { project, faults } = assembleKeyFrames(storyboard(stagings, moves), ['s1', 's2'].map((id) => ({ id, text: 'Some words to say.' })), 'rough', { frame });
  if (project === null) throw new Error(faults.join('\n'));
  return project;
}

/** What shows past the edge of the viewport, each with its moment. */
const pastEdge = ({ seconds, viewport, boxes }: Look): string[] =>
  [...boxes].flatMap(([id, { x, y, width, height }]) => {
    const past = Math.max(viewport.x - x, viewport.y - y, x + width - viewport.x - viewport.width, y + height - viewport.y - viewport.height);
    return past > TOLERANCE ? [`${id} is ${Math.round(past)} px past the edge at ${seconds.toFixed(2)} s`] : [];
  });

const CHANGES: Array<[string, [Json | undefined, Json | undefined], Frame]> = [
  ['content to beside', [undefined, BESIDE], DEMO_FRAME],
  ['beside to content', [BESIDE, undefined], DEMO_FRAME],
  ['content to stacked', [undefined, STACKED], VERTICAL_FRAME],
  ['stacked to content', [STACKED, undefined], VERTICAL_FRAME],
];
const WORDS: HintMove[][] = [['move'], ['replace'], ['morph'], ['build'], ['build', 'move'], ['fade'], ['cut']];

describe('a key frame of another layout, timed by its hint', () => {
  it.each(CHANGES.flatMap(([name, stagings, frame]) => WORDS.map((moves): [string, [Json | undefined, Json | undefined], Frame, HintMove[]] => [`${name}, ${moves.join(' + ')}`, stagings, frame, moves])))(
    '%s: nothing shows past the edge',
    (_name, stagings, frame, moves) => {
      const [looks] = moveLooks(assembled(stagings, moves, frame));
      expect(looks[0].viewport).not.toEqual(looks[looks.length - 1].viewport);
      expect(looks.every(({ boxes }) => ['title', ...CARDS].every((id) => boxes.has(id)))).toBe(true);
      expect(looks.flatMap(pastEdge)).toEqual([]);
    },
  );

  it('keeps the windows of what stays when only the side changes', () => {
    const states = (x: number): Json => ({ one: { x, y: 300, width: 480, height: 320, opacity: 1 } });
    const answer = storyboard([BESIDE, { ...BESIDE, side: 'right' }], ['move']);
    const snapshots = (answer.snapshots as Json[]).map(({ areas: _areas, contents: _contents, hint, ...rest }, index) => ({ ...rest, states: states(100 + 300 * index), ...(hint ? { hint: { ...(hint as Json), keeps: [] } } : {}) }));
    const { project } = assembleKeyFrames({ ...answer, snapshots }, ['s1', 's2'].map((id) => ({ id, text: 'Words.' })), 'rough');
    expect(project?.story.transitions[0]?.timing?.one).toEqual({ start: 0.2, end: 1 });
  });
});

describe('lines and children in a move whose viewport changes its size', () => {
  const box = (x: number, opacity = 1): ElementState => ({ x, y: 300, width: 200, height: 200, opacity });
  const part = (x: number, opacity = 1): ElementState => ({ x, y: 0.1, width: 0.2, height: 0.2, opacity });
  const line = (opacity: number): ElementState => ({ x: 0, y: 0, width: 0, height: 0, opacity });
  const icon = (id: string, parentId?: string): Element => ({ id, content: { kind: 'icon', icon: 'star' }, ...(parentId ? { parentId } : {}) });
  const connector = (fromId: string, toId: string): Element => ({ id: `${fromId}--${toId}`, content: { kind: 'connector', fromId, toId } });

  /** Beside to content: `a` and `b` stay in new places, `c` enters; so do the lines a to b and b to c. The card `a` keeps one part in a new place, one goes and one comes. */
  const project: Project = {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: ['s1', 's2'].map((id) => ({ id, text: 'Words.', durationSeconds: 2 })) },
    story: {
      id: 'lines',
      elements: [icon('a'), icon('b'), icon('c'), icon('kept', 'a'), icon('old', 'a'), icon('new', 'a'), connector('a', 'b'), connector('b', 'c')],
      snapshots: [
        { id: 'p1', title: 'One', staging: { kind: 'beside', side: 'left' }, states: { a: box(100), b: box(800), c: box(800, 0), kept: part(0.1), old: part(0.5), new: part(0.5, 0), 'a--b': line(0), 'b--c': line(0) } },
        { id: 'p2', title: 'Two', states: { a: box(200), b: box(900), c: box(1600), kept: part(0.3), old: part(0.5, 0), new: part(0.5), 'a--b': line(1), 'b--c': line(1) } },
      ],
      sceneIds: ['main'],
      scenes: { main: { id: 'main', beats: ['1', '2'].map((n) => ({ id: `b${n}`, snapshotId: `p${n}`, speechSegmentId: `s${n}` })) } },
      transitions: [{ id: 'kf-p2', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 1, ease: 'settle' }],
    },
  };
  const timing = (moves: HintMove[]) => withRoughTiming(project, { hints: { p2: { moves, text: 'The move.', keeps: [] } } }).story.transitions[0]?.timing;

  it.each<[HintMove[], { leaving: Json; entering: Json }]>([
    [['move'], { leaving: { start: 0, end: 0.4 }, entering: { start: 0.5, end: 1 } }],
    [['build'], { leaving: { start: 0, end: 0.3 }, entering: { start: 0.3, end: 1 } }],
  ])('%s: what stays has no window; what leaves and enters keeps its own, inside a card too', (moves, { leaving, entering }) => {
    const windows = timing(moves);
    expect([windows?.a, windows?.b, windows?.kept]).toEqual([undefined, undefined, undefined]);
    expect(windows?.old).toEqual(leaving);
    expect([windows?.new, windows?.c]).toEqual([entering, entering]);
  });

  it.each<[HintMove[]]>([[['move']], [['build']]])('%s: a line that enters draws once its ends, which move to the last moment, are there', (moves) => {
    const windows = timing(moves);
    expect(windows?.['a--b']).toEqual({ start: 0.9, end: 1 });
    expect(windows?.['b--c']).toEqual({ start: 0.9, end: 1 });
  });

  /** The same story with `a` and what is in it, and `b` too when asked, in their old places. */
  const still = (ids: readonly string[]): Project => {
    const [from, to] = project.story.snapshots;
    const states = Object.fromEntries(Object.entries(to.states).map(([id, state]) => [id, ids.includes(id) ? from.states[id] : state]));
    return { ...project, story: { ...project.story, snapshots: [from, { ...to, states }] } };
  };
  const lineOf = (story: Project, moves: HintMove[]) => withRoughTiming(story, { hints: { p2: { moves, text: 'The move.', keeps: [] } } }).story.transitions[0]?.timing?.['a--b'];

  it('draws a line between two ends that stand still in the window of what enters', () => {
    expect(lineOf(still(['a', 'b', 'kept']), ['move'])).toEqual({ start: 0.5, end: 1 });
    expect(lineOf(still(['a', 'b', 'kept']), ['build'])).toEqual({ start: 0.3, end: 1 });
  });

  it('waits for the one end that moves', () => {
    expect(lineOf(still(['a', 'kept']), ['move'])).toEqual({ start: 0.9, end: 1 });
  });
});
