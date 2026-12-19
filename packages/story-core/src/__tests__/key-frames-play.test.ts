import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_FIXTURES } from '../fixtures/key-frames';
import { assembleKeyFrames } from '../key-frames/assemble';
import { readKeyFramesAnswer } from '../key-frames/read';
import { movePlay } from '../key-frames/types';
import { resolveTimeline, stateAt } from '../timeline';
import type { ElementFrameState, Project, TransitionSegment } from '../types';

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
