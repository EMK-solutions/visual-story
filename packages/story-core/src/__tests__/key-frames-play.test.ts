import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_FIXTURES } from '../fixtures/key-frames';
import { assembleKeyFrames } from '../key-frames/assemble';
import { readKeyFramesAnswer } from '../key-frames/read';
import { withRoughTiming } from '../key-frames/rough';
import { movePlay, type KeyFrameHint } from '../key-frames/types';
import { resolveTimeline, stateAt } from '../timeline';
import { DEMO_FRAME, SCHEMA_VERSION, type ElementFrameState, type Project, type TransitionSegment } from '../types';

/**
 * AC-SB-004-1, -2: a storyboard plays with rough moves made by code, with no model and no I/O. Both fixtures go
 * through `assembleKeyFrames` and the engine's own timeline.
 */

const { parcel, shops } = KEY_FRAMES_FIXTURES;

function built(name: 'parcel' | 'shops'): Project {
  const fixture = KEY_FRAMES_FIXTURES[name];
  const { project } = assembleKeyFrames(fixture.answer, fixture.segments, name);
  if (project === null) throw new Error(`${name} did not assemble`);
  return project;
}

/** The move into a frame on the timeline. */
function moveInto(project: Project, id: string): TransitionSegment {
  const segment = resolveTimeline(project).segments.find((each): each is TransitionSegment => each.kind === 'transition' && each.toSnapshotId === id);
  if (!segment) throw new Error(`no move into ${id}`);
  return segment;
}

/** The time at `share` of a move. */
const at = (move: TransitionSegment, share: number): number => move.startSeconds + move.durationSeconds * share;

function element(project: Project, time: number, id: string): ElementFrameState {
  const found = stateAt(project, time).elements.find((each) => each.elementId === id);
  if (!found) throw new Error(`no ${id} at ${time}`);
  return found;
}

const opacity = (project: Project, time: number, id: string): number => element(project, time, id).opacity;

describe('the storyboard plays (AC-SB-004-1)', () => {
  it.each(['parcel', 'shops'] as const)('%s: the timeline resolves and lasts its holds and moves together', (name) => {
    const timeline = resolveTimeline(built(name));
    const total = timeline.segments.reduce((sum, segment) => sum + segment.durationSeconds, 0);
    expect(timeline.durationSeconds).toBeCloseTo(total, 6);
  });

  it.each([
    ['parcel', parcel],
    ['shops', shops],
  ] as const)('%s: a move between every two frames, as long as its hint words say', (name, fixture) => {
    const project = built(name);
    const read = readKeyFramesAnswer(fixture.answer);
    const moves = resolveTimeline(project).segments.filter((segment): segment is TransitionSegment => segment.kind === 'transition');
    expect(moves.map(({ fromSnapshotId, toSnapshotId }) => [fromSnapshotId, toSnapshotId])).toEqual(read.frameIds.slice(1).map((id, index) => [read.frameIds[index], id]));
    for (const move of moves) {
      const hint = read.hints[move.toSnapshotId];
      expect(hint).toBeDefined();
      expect(move.durationSeconds).toBe(movePlay(hint?.moves ?? []).durationSeconds);
    }
  });

  it('parcel: the move into p4 lasts 1.6 s (move + count: the longest word)', () => {
    expect(moveInto(built('parcel'), 'p4').durationSeconds).toBe(1.6);
  });
});

describe('what stays moves, what is new fades in, what leaves fades out (AC-SB-004-2)', () => {
  const project = built('parcel');

  it('p2 → p3 (move + replace): the parcel goes on, the house comes, the warehouse goes', () => {
    const move = moveInto(project, 'p3');
    const start = element(project, at(move, 0), 'parcel');
    const middle = element(project, at(move, 0.5), 'parcel');
    const end = element(project, at(move, 1), 'parcel');
    expect(start.x).not.toBe(end.x);
    expect(middle.x).toBeGreaterThan(Math.min(start.x, end.x));
    expect(middle.x).toBeLessThan(Math.max(start.x, end.x));
    expect(opacity(project, at(move, 0), 'house')).toBe(0);
    expect(opacity(project, at(move, 1), 'house')).toBeCloseTo(1, 6);
    expect(opacity(project, at(move, 1), 'warehouse')).toBeCloseTo(0, 6);
  });

  it('p1 → p2 (build): the parcel enters after 0.3 of the move (the rough window wins over the engine one, 0.5 to 1)', () => {
    const move = moveInto(project, 'p2');
    expect(opacity(project, at(move, 0.29), 'parcel')).toBe(0);
    expect(opacity(project, at(move, 0.45), 'parcel')).toBeGreaterThan(0);
    expect(opacity(project, at(move, 1), 'parcel')).toBeCloseTo(1, 6);
  });

  it('p3 → p4: the share counts up to 98 during the hold of p4', () => {
    const end = resolveTimeline(project).durationSeconds - 0.001;
    const figure = element(project, end, 'on-time');
    expect(figure.value ?? 98).toBe(98);
    expect(figure.counted ?? 1).toBeCloseTo(1, 2);
  });
});

describe('the camera eases between the frames (shops)', () => {
  const project = built('shops');

  it('p1 → p2 (zoom-in + build): the camera narrows over the move while the label arrives after 0.3', () => {
    const move = moveInto(project, 'p2');
    const width = (share: number): number => stateAt(project, at(move, share)).camera.width;
    expect(width(0.5)).toBeLessThan(width(0));
    expect(width(0.5)).toBeGreaterThan(width(1));
    expect(opacity(project, at(move, 0.29), 'old-label')).toBe(0);
    expect(opacity(project, at(move, 1), 'old-label')).toBeCloseTo(1, 6);
  });
});

describe('a line never shows while one of its ends is unseen (review rounds 1 and 2)', () => {
  type Json = Record<string, unknown>;
  const panel = (id: string, label: string): Json => ({ id, content: { kind: 'icon', icon: 'lucide:box', shape: 'circle', label } });
  const text = (id: string, words: string): Json => ({ id, content: { kind: 'text', text: words, style: 'title', align: 'center' } });
  const segments = [
    { id: 's1', text: 'It starts with A.' },
    { id: 's2', text: 'Then the others, one after another.' },
  ];
  const scenes = [{ id: 'one', title: 'One', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }, { id: 'b2', snapshotId: 'p2', speechSegmentId: 's2' }] }];

  /** p1: the title and `a`; p2: a flow diagram of `ids` under the header `header`, reached by `moves`. */
  const flowInto = (ids: string[], moves: string[], header = 'title'): Json => ({
    title: 'Steps',
    keyVisuals: [{ id: 'a', name: 'Step A', role: 'Where it starts.', elementId: 'a' }],
    elements: [text('title', 'Steps'), text('next', 'Then the others'), ...['a', 'b', 'c', 'd'].map((id) => panel(id, id.toUpperCase()))],
    snapshots: [
      { id: 'p1', title: 'A', areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { ids: ['a'] } } },
      { id: 'p2', title: 'All', areas: { template: 'header-main' }, contents: { header: { ids: [header] }, main: { diagram: 'flow', ids } }, hint: { moves, text: 'They arrive one after another.', keeps: ['a'] } },
    ],
    scenes,
  });

  const assembled = (answer: Json): Project => {
    const { project } = assembleKeyFrames(answer, segments, 'lines');
    if (project === null) throw new Error('did not assemble');
    return project;
  };

  /** p1: `a`; p2: three groups, each with a child, joined by lines between the children; the engine timed the lines 0.6 to 1. */
  const nested = (): Project => {
    const box = (x: number, y: number, opacity = 1) => ({ x, y, width: 200, height: 200, opacity });
    const line = (opacity: number) => ({ x: 0, y: 0, width: 0, height: 0, opacity });
    const groups = (opacity: number) => ({ g1: box(100, 400, opacity), x: box(120, 420, opacity), g2: box(600, 400, opacity), y: box(620, 420, opacity), g3: box(1100, 400, opacity), z: box(1120, 420, opacity) });
    const project: Project = {
      schemaVersion: SCHEMA_VERSION,
      frame: DEMO_FRAME,
      speech: { segments: [{ id: 's1', text: 'One.', durationSeconds: 2 }, { id: 's2', text: 'Two.', durationSeconds: 2 }] },
      story: {
        id: 'nested',
        elements: [
          { id: 'a', content: { kind: 'icon', icon: 'star' } },
          ...['1', '2', '3'].map((n) => ({ id: `g${n}`, content: { kind: 'group' as const } })),
          { id: 'x', parentId: 'g1', content: { kind: 'icon', icon: 'star' } },
          { id: 'y', parentId: 'g2', content: { kind: 'icon', icon: 'star' } },
          { id: 'z', parentId: 'g3', content: { kind: 'icon', icon: 'star' } },
          { id: 'xy', content: { kind: 'connector', fromId: 'x', toId: 'y' } },
          { id: 'yz', content: { kind: 'connector', fromId: 'y', toId: 'z' } },
        ],
        snapshots: [
          { id: 'p1', title: 'One', states: { a: box(100, 100), ...groups(0), xy: line(0), yz: line(0) } },
          { id: 'p2', title: 'Two', states: { a: box(100, 100), ...groups(1), xy: line(1), yz: line(1) } },
        ],
        sceneIds: ['main'],
        scenes: { main: { id: 'main', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }, { id: 'b2', snapshotId: 'p2', speechSegmentId: 's2' }] } },
        transitions: [{ id: 'kf-p2', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 1.6, path: 'straight', timing: { xy: { start: 0.6, end: 1 }, yz: { start: 0.6, end: 1 } } }],
      },
    };
    const hints: Record<string, KeyFrameHint> = { p2: { moves: ['build'], text: 'They arrive.', keeps: [] } };
    return withRoughTiming(project, { hints });
  };

  it.each<[string, () => Project]>([
    ['build, flow a → a, b, c, d', () => assembled(flowInto(['a', 'b', 'c', 'd'], ['build']))],
    ['build, a new header text and two nodes', () => assembled(flowInto(['a', 'b', 'c'], ['build'], 'next'))],
    ['replace + build, flow a → a, b, c, d', () => assembled(flowInto(['a', 'b', 'c', 'd'], ['replace', 'build']))],
    ['zoom-in + build, flow a → a, b, c, d', () => assembled(flowInto(['a', 'b', 'c', 'd'], ['zoom-in', 'build']))],
    ['build, lines between nested children with an engine window', nested],
  ])('%s: sampled over the whole move, no line is seen while an end is unseen', (_name, make) => {
    const project = make();
    const move = moveInto(project, 'p2');
    const lines = project.story.elements.flatMap((each) => (each.content.kind === 'connector' ? [{ id: each.id, ends: [each.content.fromId, each.content.toId] }] : []));
    expect(lines.length).toBeGreaterThan(1);
    for (let step = 0; step <= 200; step += 1) {
      const time = at(move, step / 200);
      for (const line of lines) {
        if (line.ends.some((end) => opacity(project, time, end) === 0)) expect(opacity(project, time, line.id)).toBe(0);
      }
    }
    for (const line of lines) expect(opacity(project, at(move, 1), line.id)).toBeGreaterThan(0.99);
  });
});
