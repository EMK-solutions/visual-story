import { describe, expect, it } from 'vitest';
import { DRAFT_UPDATE } from '../fixtures/draft-update';
import { assembleFreeStory } from '../free/story';
import { withColourSlots } from '../key-frames/colour-slots';
import { compareKeyFrames, fixedFrameFaults, type CompareOptions, type KeyFramesSide } from '../key-frames/compare';
import { mergeUpdateAnswer } from '../key-frames/merge';
import { sameMove, writtenMoveInto } from '../key-frames/moves';
import { draftSheet } from '../key-frames/sheet';
import { fixedInputOf, ignoredNotes, keyFramesUpdateRequest, notesToCheck, withoutEngineMoves } from '../key-frames/update';
import type { Project } from '../types';

const { answer, segments, request, goodChanges, movesFixedFrame } = DRAFT_UPDATE;
type Json = Record<string, unknown>;

/** The draft with a still that the move from p1 to p2 passes through. */
const VIA: Json = (() => {
  const [first, ...rest] = answer.snapshots as Json[];
  return {
    ...answer,
    snapshots: [first, { ...first, id: 'v', kind: 'interim' }, ...rest],
    transitions: (answer.transitions as Json[]).map((one) => (one.toSnapshotId === 'p2' ? { ...one, via: [{ snapshotId: 'v', durationSeconds: 0.5 }] } : one)),
  };
})();

const sideOf = (value: unknown): KeyFramesSide => {
  const { project } = assembleFreeStory(value, segments, 'v3-story', { requirePanelTypes: false });
  if (project === null) throw new Error('The draft assembles');
  return { project, sheet: draftSheet(project, value) };
};
const base = sideOf(answer);
const fixed = fixedInputOf(base.sheet, request);
const merged = (changes: unknown): Json => mergeUpdateAnswer(answer, changes, { isDraft: true }).answer as Json;
const options: CompareOptions = { moves: true, writtenMove: writtenMoveInto(answer) };
const movesOf = (value: Json) => value.transitions as Json[];
const pairs = (value: Json) => movesOf(value).map((one) => `${String(one.fromSnapshotId)}>${String(one.toSnapshotId)}`);

describe('the merge of a draft', () => {
  it('merges transitions by id and keeps the others', () => {
    const result = merged(goodChanges);
    expect(pairs(result)).toEqual(['p1>p2', 'p2>p3', 'p3>p4']);
    expect(movesOf(result).map((one) => one.durationSeconds)[1]).toBe(2.4);
    expect(movesOf(result)[0]).toEqual(movesOf(answer)[0]);
  });

  it('takes a transition sent under a new id in place of the one of the same frames', () => {
    const result = merged({ transitions: [{ ...movesOf(answer)[1], id: 'new', durationSeconds: 3 }] });
    expect(movesOf(result)).toHaveLength(3);
    expect(movesOf(result).find((one) => one.toSnapshotId === 'p3')?.id).toBe('new');
  });

  it('drops the moves of frames that no longer follow each other and makes one for a new pair', () => {
    const scenes = (answer.scenes as Json[]).map((scene) => ({ ...scene, beats: (scene.beats as Json[]).filter((beat) => beat.snapshotId !== 'p2') }));
    const result = merged({ scenes, remove: { snapshots: ['p2'] } });
    expect(pairs(result).sort()).toEqual(['p1>p3', 'p3>p4']);
    expect(movesOf(result).find((one) => one.id === 'move-p1-p3')).toMatchObject({ durationSeconds: 1, ease: 'settle' });
  });

  it('removes a transition by id, and a default one takes its place', () => {
    const id = String(movesOf(answer)[0]?.id);
    const { answer: result, faults } = mergeUpdateAnswer(answer, { remove: { transitions: [id] } }, { isDraft: true });
    expect(faults).toEqual([]);
    expect(movesOf(result as Json).find((one) => one.toSnapshotId === 'p2')?.id).toBe('move-p1-p2');
  });

  it('changes nothing when nothing is sent, also with a still that a move passes through', () => {
    expect(merged({})).toEqual(answer);
    expect(mergeUpdateAnswer(VIA, {}, { isDraft: true }).answer).toEqual(VIA);
  });

  it('keeps the base move and says so when a sent one cannot be played', () => {
    const { answer: result, faults } = mergeUpdateAnswer(answer, { transitions: [{ id: movesOf(answer)[1]?.id, durationSeconds: 2.4 }] }, { isDraft: true });
    expect(faults).toHaveLength(1);
    expect(movesOf(result as Json)).toEqual(movesOf(answer));
  });

  it('knows no removal of transitions in a storyboard', () => {
    expect(mergeUpdateAnswer(answer, { remove: { transitions: ['t1'] } }).faults).toHaveLength(1);
  });
});

describe('moves in the comparison', () => {
  it('counts a change of motion only, so its note is carried out', () => {
    const comparison = compareKeyFrames(base, sideOf(merged(goodChanges)), options);
    expect(comparison.frames.map(({ change }) => change)).toEqual(['same', 'same', 'changed', 'same']);
    expect(comparison.frames[2]?.differences).toEqual([{ kind: 'move', from: ['p2'], reveal: false }]);
    expect(ignoredNotes(base, comparison, request, []).handles).toEqual([]);
  });

  it('does not see moves without the option', () => {
    const comparison = compareKeyFrames(base, sideOf(merged(goodChanges)));
    expect(comparison.frames.every(({ change }) => change === 'same')).toBe(true);
  });

  it('faults a changed move into a fixed frame and quotes the one to keep', () => {
    const faults = fixedFrameFaults(base, sideOf(merged(movesFixedFrame)), fixed, options);
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain('Key frame "p2"');
    expect(faults[0]).toContain('the move into it changed');
    expect(faults[0]).toContain(JSON.stringify(movesOf(answer)[0]));
  });

  it('sees a change of a still the move passes through, and of where a hidden element waits', () => {
    const interim = (value: Json, id: string, change: (snapshot: Json) => Json): Json => ({ ...value, snapshots: (value.snapshots as Json[]).map((one) => (one.id === id ? change(one) : one)) });
    const moved = interim(VIA, 'v', (one) => ({ ...one, camera: { x: 0, y: 0, width: 960, height: 540 } }));
    const comparison = compareKeyFrames(sideOf(VIA), sideOf(moved), options);
    expect(comparison.frames[1]?.differences).toEqual([{ kind: 'move', from: ['p1'], reveal: false }]);
  });

  it('sees where a hidden child of a panel waits, and no rounding of the engine', () => {
    const move = (x: number) => ({ hidden: { 'from child': { x, y: 0.2, width: 0.1, height: 0.1, opacity: 0 } }, move: { durationSeconds: 2.4 } });
    expect(sameMove(move(0.2), move(0.4))).toBe(false);
    expect(sameMove({ states: { a: { x: 100 } } }, { states: { a: { x: 100.3 } } })).toBe(true);
    expect(sameMove({ durationSeconds: 2.4 }, { durationSeconds: 2.6 })).toBe(false);
  });

  it('puts a new still that a move passes through before the frame it leads to', () => {
    const still = { ...(answer.snapshots as Json[])[1], id: 'w', kind: 'interim' };
    const result = merged({ snapshots: [still], transitions: [{ ...movesOf(answer)[1], via: [{ snapshotId: 'w', durationSeconds: 0.5 }] }] });
    expect((result.snapshots as Json[]).map((one) => one.id)).toEqual(['p1', 'p2', 'w', 'p3', 'p4']);
  });

  it('does not ask to check a note on a part when only the motion changed', () => {
    const part = { kind: 'element' as const, id: Object.keys(base.project.story.snapshots[2]?.states ?? {})[0] ?? '' };
    const onPart = { ...request, notes: request.notes.map((note) => ({ ...note, on: { frameId: 'p3', part } })) };
    const after = sideOf(merged(goodChanges));
    expect(notesToCheck(base, after, { request: onPart, fixed, notApplied: [] }, options)).toEqual([]);
    expect(notesToCheck(base, after, { request: onPart, fixed, notApplied: [] })).toEqual(['N1']);
  });

  it('takes a move resent with its defaults written out for the same', () => {
    const [first, ...rest] = movesOf(answer);
    const { ease: _ease, path: _path, via: _via, ...bare } = first as Json;
    const side = (move: Json) => sideOf({ ...answer, transitions: [move, ...rest] });
    const full = { ...bare, ease: 'settle', path: 'straight', via: [] };
    expect(compareKeyFrames(side(bare), side(full), options).frames.every(({ change }) => change === 'same')).toBe(true);
  });

  it('keeps the move of the base when one is sent without an id', () => {
    const { id: _id, ...nameless } = movesOf(answer)[1] as Json;
    const { answer: result, faults } = mergeUpdateAnswer(answer, { transitions: [{ ...nameless, durationSeconds: 3 }] }, { isDraft: true });
    expect(faults).toHaveLength(1);
    expect(movesOf(result as Json)[1]).toEqual(movesOf(answer)[1]);
  });

  it('counts no move that only the engine changed as carrying out a note', () => {
    const comparison = compareKeyFrames(base, sideOf(merged(goodChanges)), options);
    expect(withoutEngineMoves(comparison, answer, merged(goodChanges)).frames[2]?.change).toBe('changed');
    expect(withoutEngineMoves(comparison, answer, answer).frames[2]?.change).toBe('same');
  });

  it('lets the move into a fixed frame change when the frame before it changed', () => {
    const before = sideOf(merged(movesFixedFrame));
    const firstStill = before.project.story.snapshots[0];
    if (!firstStill) throw new Error('The draft has a first frame');
    const states = Object.fromEntries(Object.entries(firstStill.states).map(([id, state]) => [id, { ...state, x: state.x + 40 }]));
    const changedFirst: KeyFramesSide = { ...before, project: { ...before.project, story: { ...before.project.story, snapshots: before.project.story.snapshots.map((one) => (one.id === firstStill.id ? { ...one, states } : one)) } } };
    const faults = fixedFrameFaults(base, changedFirst, { ...fixed, frames: ['p2'] }, options);
    expect(faults).toEqual([]);
  });
});

describe('the request of a draft', () => {
  const text = keyFramesUpdateRequest(base, request, fixed, { isDraft: true });

  it('asks for transitions and says nothing of hints or key visuals', () => {
    expect(text).toContain('"transitions"');
    expect(text).toContain('A note about motion');
    expect(text).not.toMatch(/hint|key visual|storyboard/i);
  });
});

describe('colour slots', () => {
  const untoned = (project: Project, ids: string[]): Project => ({ ...project, story: { ...project.story, elements: ids.map((id) => ({ ...(project.story.elements[0] as Project['story']['elements'][number]), id, tone: undefined })) } });
  const slotsOf = (project: Project) => project.story.elements.map((element, index) => [element.id, element.colorSlot ?? index]);

  it('keeps the colour of every element without a tone over two updates', () => {
    const first = untoned(base.project, ['a', 'b', 'c']);
    const second = withColourSlots(first, untoned(base.project, ['new', 'c', 'b']));
    expect(slotsOf(second)).toEqual([['new', 0], ['c', 2], ['b', 1]]);
    const third = withColourSlots(second, untoned(base.project, ['b', 'c']));
    expect(slotsOf(third)).toEqual([['b', 1], ['c', 2]]);
    expect(withColourSlots(first, first)).toBe(first);
  });
});
