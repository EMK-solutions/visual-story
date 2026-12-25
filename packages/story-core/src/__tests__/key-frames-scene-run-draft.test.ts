import { describe, expect, it } from 'vitest';
import { DRAFT_SCENES } from '../fixtures/draft-scenes';
import { DRAFT_UPDATE } from '../fixtures/draft-update';
import type { FreeSegment } from '../free/faults';
import { assembleFreeStory } from '../free/story';
import { fixedFrameDifferences, type KeyFramesSide } from '../key-frames/compare';
import { keptSceneFits, sceneRunDrift, sceneRunOf, type RunScene, type SceneRun } from '../key-frames/scene-run';
import { tornScenes } from '../key-frames/scene-run-draft';
import { mergeSceneRun } from '../key-frames/scene-run-merge';
import { sceneRunRequest, sceneRunRetryNote } from '../key-frames/scene-run-request';
import { draftSheet } from '../key-frames/sheet';

/** A run of scenes on an animated draft (DN5): kept scenes keep their pictures and moves. */

type Json = Record<string, unknown>;
const { answer } = DRAFT_UPDATE;
const { changes, run: MIDDLE, segments: SIX } = DRAFT_SCENES;
const words = (count: number): FreeSegment[] => Array.from({ length: count }, (_, index) => ({ id: `s${index + 1}`, text: `Words of segment ${index + 1}.` }));

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}
function sideOf(value: unknown, segments = words(20)): KeyFramesSide {
  const { project, faults } = assembleFreeStory(value, segments, 'v3-story', { requirePanelTypes: false });
  if (project === null) throw new Error(`The draft did not assemble: ${faults.join(' ')}`);
  return { project, sheet: draftSheet(project, value) };
}
const keep = (sceneId: string, first: number): RunScene => ({ kind: 'keep', sceneId, first });
const make = (sceneId: string, first: number, last: number): RunScene => ({ kind: 'make', sceneId, title: 'New', first, last });
const runOf = (value: Json, scenes: readonly RunScene[], approved: string[] = []): SceneRun => sceneRunOf(deepFreeze({ side: sideOf(value), answer: value }), deepFreeze([...scenes]), approved, { isDraft: true });
const listIn = (value: unknown, field: string): Json[] => ((value as Json | null)?.[field] ?? []) as Json[];
const pairs = (value: unknown): string[] => listIn(value, 'transitions').map((move) => `${String(move.fromSnapshotId)}>${String(move.toSnapshotId)}`);
const ids = (value: unknown, field: string): unknown[] => listIn(value, field).map(({ id }) => id);
const moveInto = (value: unknown, frame: string): Json | undefined => listIn(value, 'transitions').find((move) => move.toSnapshotId === frame);
const KEPT = ['p1', 'p2', 'p3', 'p4'];

/** The moves into p2, p3 and p4 each pass through a still. */
const WITH_STOPS: Json = {
  ...answer,
  snapshots: listIn(answer, 'snapshots').flatMap((frame) => (frame.id === 'p1' ? [frame] : [{ ...listIn(answer, 'snapshots')[0], id: `v-${String(frame.id)}`, kind: 'interim' }, frame])),
  transitions: listIn(answer, 'transitions').map((move) => ({ ...move, via: [{ snapshotId: `v-${String(move.toSnapshotId)}`, durationSeconds: 0.5 }] })),
};

describe('the draft cut to its kept scenes', () => {
  it('drops the move into the joint, keeps the others and the reveal, and shifts the segments', () => {
    const withReveal: Json = { ...answer, scenes: listIn(answer, 'scenes').map((scene) => ({ ...scene, beats: listIn(scene, 'beats').map((beat) => (beat.snapshotId === 'p3' ? { ...beat, reveal: { durationSeconds: 0.6 } } : beat)) })) };
    const run = runOf(withReveal, MIDDLE, ['p4', 'gone']);
    expect(run.isDraft).toBe(true);
    expect(run.joints).toMatchObject([{ frameId: 'p3', before: null, oldHint: null }]);
    expect(pairs(run.answer)).toEqual(['p1>p2', 'p3>p4']);
    expect(listIn(run.answer, 'scenes').flatMap((scene) => listIn(scene, 'beats').map((beat) => beat.speechSegmentId))).toEqual(['s1', 's2', 's5', 's6']);
    expect(listIn(listIn(run.answer, 'scenes')[1], 'beats')[0]?.reveal).toEqual({ durationSeconds: 0.6 });
    expect(run.held.sheet.rows.map((row) => row.segmentIds)).toEqual([['s1'], ['s2'], ['s5'], ['s6']]);
    expect(run.fixed).toMatchObject({ frames: KEPT, approved: ['p4'] });
  });

  it('keeps the stills that kept moves cross, and drops those of moves that go', () => {
    const run = runOf(WITH_STOPS, MIDDLE);
    expect(ids(run.answer, 'snapshots')).toEqual(['p1', 'v-p2', 'p2', 'p3', 'v-p4', 'p4']);
    expect(moveInto(run.answer, 'p2')).toEqual(moveInto(WITH_STOPS, 'p2'));
  });

  it('keeps every move when the new scene comes last', () => {
    const run = runOf(answer, [keep('warehouse', 1), keep('delivery', 3), make('scene-1', 5, 6)]);
    expect(run.joints).toEqual([]);
    expect(run.answer.transitions).toEqual(answer.transitions);
  });

  it('makes the first frame of a kept scene a joint when it opens the story or no longer does', () => {
    expect(runOf(answer, [make('warehouse', 1, 2), keep('delivery', 3)]).joints.map(({ frameId }) => frameId)).toEqual(['p3']);
    expect(runOf(answer, [make('scene-1', 1, 1), keep('warehouse', 2), keep('delivery', 4)]).joints.map(({ frameId }) => frameId)).toEqual(['p1']);
    const turned = runOf(WITH_STOPS, [keep('delivery', 1), keep('warehouse', 3), make('scene-1', 5, 5)]);
    expect(turned.joints.map(({ frameId }) => frameId)).toEqual(['p1']);
    expect(ids(turned.answer, 'snapshots')).toEqual(['p3', 'v-p4', 'p4', 'p1', 'v-p2', 'p2']);
  });

  it('drifts nowhere and fits when the pictures do not change', () => {
    const run = runOf(answer, MIDDLE);
    const { answer: whole } = mergeSceneRun({ ...run, scenes: run.scenes.filter(({ kind }) => kind === 'keep') }, {});
    const reduced = sideOf(whole);
    expect(sceneRunDrift(run, reduced)).toEqual([]);
    expect(keptSceneFits(run, reduced)).toEqual([{ sceneId: 'warehouse', drifting: [] }, { sceneId: 'delivery', drifting: [] }]);
  });
});

describe('a kept scene that opens "one by one"', () => {
  const ONE_BY_ONE: Json = { ...answer, scenes: listIn(answer, 'scenes').map((scene) => ({ ...scene, beats: listIn(scene, 'beats').map((beat) => (beat.snapshotId === 'p3' ? { ...beat, moreSegmentIds: ['s4'] } : beat.snapshotId === 'p4' ? { ...beat, speechSegmentId: 's5' } : beat)) })), snapshots: listIn(answer, 'snapshots').map((frame) => (frame.id === 'p3' ? { ...frame, reveal: 'one by one', contents: { main: { arrange: 'row', ids: ['parcel', 'house', 'on-time'] } } } : frame)) };
  const opened = (scenes: readonly RunScene[]): unknown => listIn(runOf(ONE_BY_ONE, scenes).answer, 'snapshots').find(({ id }) => id === 'p3')?.reveal;

  it('keeps the steps it had, whatever comes before it now', () => {
    expect(opened([make('warehouse', 1, 2), keep('delivery', 3)])).toEqual({ steps: [['house'], ['on-time']] });
  });

  it('is left as written where nothing changed before it', () => {
    expect(opened([keep('warehouse', 1), keep('delivery', 3), make('scene-1', 6, 6)])).toBe('one by one');
  });
});

describe('a picture that two scenes show', () => {
  const beat = (n: number, snapshotId: string): Json => ({ id: `b${n}`, snapshotId, speechSegmentId: `s${n}` });
  const move = (from: string, to: string): Json => ({ id: `m-${from}-${to}`, fromSnapshotId: from, toSnapshotId: to, durationSeconds: 1.2, ease: 'settle', path: 'straight' });
  const twice = (scenes: Json[], transitions: Json[]): Json => ({ ...answer, snapshots: listIn(answer, 'snapshots').filter(({ id }) => id !== 'p4'), scenes, transitions });
  const RETURN = twice([{ id: 'a', title: 'A', beats: [beat(1, 'p1'), beat(2, 'p2')] }, { id: 'c', title: 'C', beats: [beat(3, 'p1'), beat(4, 'p3')] }], [move('p1', 'p2'), move('p2', 'p1'), move('p1', 'p3')]);
  const wordsOf = (run: SceneRun): unknown[] => run.held.sheet.rows.map((row) => [row.snapshotId, row.sceneId, row.segmentIds]);

  it('keeps the words of the kept scenes only, in their new order', () => {
    expect(wordsOf(runOf(RETURN, [keep('a', 1), make('c', 3, 4)]))).toEqual([['p1', 'a', ['s1']], ['p2', 'a', ['s2']]]);
    const turned = runOf(RETURN, [keep('c', 1), keep('a', 3), make('scene-1', 5, 5)]);
    expect(wordsOf(turned)).toEqual([['p1', 'c', ['s1', 's3']], ['p3', 'c', ['s2']], ['p2', 'a', ['s4']]]);
  });

  it('names the scene before the joint, not the one before its first showing', () => {
    const again = twice([{ id: 'a', title: 'A', beats: [beat(1, 'p1'), beat(2, 'p2')] }, { id: 'c', title: 'C', beats: [beat(3, 'p2'), beat(4, 'p3')] }], [move('p1', 'p2'), move('p2', 'p3')]);
    const run = runOf(again, [keep('a', 1), make('scene-1', 3, 3), keep('c', 4)]);
    expect(sceneRunRequest(run, { storyNotes: [], leftOut: [] })).toMatch(/- p2 \(1\.2 .*\), after scene 2/);
  });
});

describe('tornScenes', () => {
  const SHARED: Json = { ...answer, scenes: [...listIn(answer, 'scenes'), { id: 'end', title: 'Again', beats: [{ id: 'b5', snapshotId: 'p1', speechSegmentId: 's5' }] }] };
  it('names a kept scene that shows a picture of a scene that goes, not one whose picture that scene shows again', () => {
    expect(tornScenes(SHARED, [keep('warehouse', 1), keep('delivery', 3), make('end', 5, 5)])).toEqual([]);
    expect(tornScenes(SHARED, [make('warehouse', 1, 2), keep('delivery', 3), keep('end', 5)])).toEqual(['end']);
    expect(tornScenes(SHARED, [keep('warehouse', 1), make('delivery', 3, 4), keep('end', 5)])).toEqual([]);
    expect(tornScenes(null, MIDDLE)).toEqual([]);
  });
});

describe('the new scenes merged into a draft', () => {
  const RUN = runOf(answer, MIDDLE);
  const mergeOf = (sent: unknown) => mergeSceneRun(RUN, deepFreeze(sent));
  const same = (value: unknown): void => {
    const side = sideOf(value, SIX);
    KEPT.forEach((frame) => expect(fixedFrameDifferences(RUN.held, side, frame, { moves: true }).filter(({ kind }) => kind !== 'move' || frame !== 'p3')).toEqual([]));
    ['p2', 'p4'].forEach((frame) => expect(moveInto(value, frame)).toEqual(moveInto(answer, frame)));
  };

  it('puts the scene in its place with its moves and the one into the joint', () => {
    const { answer: whole, faults } = mergeOf(changes);
    expect(faults).toEqual([]);
    expect(ids(whole, 'scenes')).toEqual(['warehouse', 'scene-1', 'delivery']);
    expect([...pairs(whole)].sort()).toEqual(['h1>h2', 'h2>p3', 'p1>p2', 'p2>h1', 'p3>p4']);
    expect(moveInto(whole, 'p3')?.durationSeconds).toBe(1.8);
    same(whole);
  });

  it('makes a plain move at a joint the model forgot', () => {
    const { answer: whole, faults } = mergeOf({ ...changes, transitions: listIn(changes, 'transitions').slice(0, 2) });
    expect(faults).toEqual([]);
    expect(moveInto(whole, 'p3')).toMatchObject({ fromSnapshotId: 'h2', durationSeconds: 1 });
    same(whole);
  });

  it('leaves out, without a fault, what is sent for a kept scene or its moves', () => {
    const sent = {
      ...changes,
      scenes: [...listIn(changes, 'scenes'), { id: 'warehouse', title: 'Other', beats: [] }],
      transitions: [...listIn(changes, 'transitions'), { ...moveInto(answer, 'p2'), durationSeconds: 5 }, { ...moveInto(answer, 'p4'), id: 'mine', durationSeconds: 5 }],
      remove: { transitions: ['kf-p2'] },
    };
    const { answer: whole, faults } = mergeOf(sent);
    expect(faults).toEqual([]);
    expect(whole).toEqual(mergeOf(changes).answer);
  });

  it('takes no picture that only a kept scene sent again shows', () => {
    const extra = { ...listIn(answer, 'snapshots')[1], id: 'extra' };
    const [warehouse] = listIn(answer, 'scenes');
    const sent = {
      ...changes,
      snapshots: [...listIn(changes, 'snapshots'), extra],
      scenes: [...listIn(changes, 'scenes'), { ...warehouse, beats: [...listIn(warehouse, 'beats'), { id: 'bx', snapshotId: 'extra', speechSegmentId: 's2' }] }],
      transitions: [...listIn(changes, 'transitions'), { id: 'mx', fromSnapshotId: 'p2', toSnapshotId: 'extra' }],
    };
    expect(mergeOf(sent)).toEqual(mergeOf(changes));
  });

  it('keeps an interim picture that a beat shows, and the move into it', () => {
    const interim: Json = { ...answer, snapshots: listIn(answer, 'snapshots').map((frame) => (frame.id === 'p2' ? { ...frame, kind: 'interim' } : frame)) };
    const run = runOf(interim, MIDDLE);
    const sent = { ...changes, snapshots: [...listIn(changes, 'snapshots'), { ...listIn(interim, 'snapshots')[1], contents: { main: { ids: ['parcel'] } } }], transitions: [...listIn(changes, 'transitions'), { ...moveInto(answer, 'p2'), durationSeconds: 5 }] };
    expect(mergeSceneRun(run, sent)).toEqual(mergeSceneRun(run, changes));
  });

  it('gives a new move with the id of a kept one another id', () => {
    const { answer: whole, faults } = mergeOf({ ...changes, transitions: listIn(changes, 'transitions').map((move, index) => (index === 0 ? { ...move, id: 'kf-p2' } : move)) });
    expect(faults).toEqual([]);
    expect(new Set(ids(whole, 'transitions')).size).toBe(5);
    expect(moveInto(whole, 'h1')).toMatchObject({ durationSeconds: 1.4 });
    same(whole);
  });
});

describe('the request', () => {
  const request = { storyNotes: [], leftOut: [] };
  it('asks for pictures and moves, names the joint, and says nothing of hints or key visuals', () => {
    const text = sceneRunRequest(runOf(answer, MIDDLE), request);
    expect(text).toContain('Make the pictures and the moves for these');
    expect(text).toContain('- p3 (3.1 "To the door"), after scene 2');
    expect(text).not.toMatch(/hint|key visual|storyboard/i);
  });

  it('names no joint when there is none', () => {
    const text = sceneRunRequest(runOf(answer, [keep('warehouse', 1), keep('delivery', 3), make('scene-1', 5, 6)]), request);
    expect(text).not.toContain('come after another key frame');
    expect(text).not.toContain('listed below need one');
  });

  it('has a retry note without hints', () => {
    expect(sceneRunRetryNote(['A fault.'], true)).toContain('A fault.');
    expect(sceneRunRetryNote(['A fault.'], true)).not.toMatch(/hint|storyboard/i);
  });
});
