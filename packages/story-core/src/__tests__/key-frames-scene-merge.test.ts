import { describe, expect, it } from 'vitest';
import * as storyCore from '../index';
import { KEY_FRAMES_FIXTURES } from '../fixtures/key-frames';
import { KEY_FRAMES_SCENES_FIXTURE } from '../fixtures/key-frames-scenes';
import { assembleKeyFrames } from '../key-frames/assemble';
import { fixedFrameFaults, writtenAlike, type KeyFramesSide } from '../key-frames/compare';
import { sceneRunOf, type RunScene, type SceneRun } from '../key-frames/scene-run';
import { mergeSceneRun, settleJoints } from '../key-frames/scene-run-merge';

type Json = Record<string, unknown>;

const { base, segments, scenes, run: RUN_SCENES, changes, answer: MERGED } = KEY_FRAMES_SCENES_FIXTURE;

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

function sideOf(answer: unknown, words = segments): KeyFramesSide {
  const { project, sheet, faults } = assembleKeyFrames(answer, words, 'merge');
  if (project === null || sheet === null) throw new Error(`The answer did not assemble: ${faults.join(' ')}`);
  return { project, sheet };
}

const RUN: SceneRun = deepFreeze(sceneRunOf({ side: sideOf(base.answer, base.segments), answer: base.answer }, RUN_SCENES, []));
const listIn = (answer: Json | null, field: string): Json[] => (answer?.[field] ?? []) as Json[];
const idsIn = (answer: Json | null, field: string): unknown[] => listIn(answer, field).map((entry) => entry.id);
const frameIn = (answer: Json | null, id: string): Json => listIn(answer, 'snapshots').find((one) => one.id === id) ?? {};
const without = (value: Json, field: string): Json => Object.fromEntries(Object.entries(value).filter(([key]) => key !== field));
const [NEW_SCENE] = listIn(changes, 'scenes');
const P3_HINT = (changes.hints as Json).p3;
const withFrames = (answer: Json, change: (frame: Json) => Json): Json => ({ ...answer, snapshots: listIn(answer, 'snapshots').map(change) });
const mergeOf = (sent: unknown) => mergeSceneRun(RUN, deepFreeze(sent));
const wholeOf = (sent: unknown): Json => mergeOf(sent).answer ?? {};

describe('KEY_FRAMES_SCENES_FIXTURE', () => {
  it('is exported, and its segments, scenes and run fit each other', () => {
    expect(storyCore.KEY_FRAMES_SCENES_FIXTURE).toBe(KEY_FRAMES_SCENES_FIXTURE);
    expect(scenes.map(({ first }) => first)).toEqual(RUN_SCENES.map(({ first }) => first));
    expect(scenes.at(-1)?.last).toBe(segments.length);
  });

  it('merges into its answer, which has no faults and keeps every kept frame', () => {
    const { answer, faults } = mergeOf(changes);
    expect(faults).toEqual([]);
    expect(answer).toEqual(MERGED);
    expect(assembleKeyFrames(answer, segments, 'merge').faults).toEqual([]);
    expect(fixedFrameFaults(RUN.held, sideOf(answer), RUN.fixed, { palette: true })).toEqual([]);
    expect(settleJoints(RUN, answer ?? {}, sideOf(answer).project)).toBe(answer);
  });
});

describe('mergeSceneRun', () => {
  it('drops notApplied without a word', () => {
    expect(mergeOf({ ...changes, notApplied: [{ note: 'N1' }] })).toEqual({ answer: MERGED, faults: [] });
  });

  it('gives a beat of a new scene whose id is taken another one', () => {
    const beats = listIn(NEW_SCENE, 'beats').map((beat, index) => ({ ...beat, id: index === 0 ? 'b1' : 'b1-2' }));
    const { answer, faults } = mergeOf({ ...changes, scenes: [{ ...NEW_SCENE, beats }] });
    expect(faults).toEqual([]);
    expect(listIn(answer, 'scenes').flatMap((scene) => idsIn(scene, 'beats'))).toEqual(['b1', 'b2', 'b1-3', 'b1-2', 'b3', 'b4']);
  });

  it('says which scene is missing and which is not asked for', () => {
    expect(mergeOf({ ...changes, scenes: [{ ...NEW_SCENE, id: 'x' }] }).faults).toEqual([
      'Scene 2 "At the sorting hall" is missing: send it in "scenes" with the id "scene-1" and beats for s3 to s4.',
      'Scene "x" is not one of the scenes to make. Use the ids given: "scene-1".',
    ]);
  });

  it('says that the id of a new key frame is taken', () => {
    const [h1, h2] = listIn(changes, 'snapshots');
    const beats = listIn(NEW_SCENE, 'beats').map((beat) => (beat.snapshotId === 'h1' ? { ...beat, snapshotId: 'p3' } : beat));
    const { faults } = mergeOf({ ...changes, snapshots: [{ ...h1, id: 'p3' }, h2], scenes: [{ ...NEW_SCENE, beats }] });
    expect(faults).toEqual(['Key frame id "p3" is taken by a kept key frame: give the new key frame another id.']);
  });

  it('takes hints for kept frames only, and drops one for the first frame', () => {
    const { answer, faults } = mergeOf({ ...changes, hints: { p1: P3_HINT, p3: P3_HINT, p9: P3_HINT } });
    expect(faults).toEqual(['"hints" is for kept key frames; "p9" is none. Write the hint into the key frame itself.']);
    expect(answer).toEqual(MERGED);
    expect(mergeOf({ ...changes, hints: ['p3'] }).faults).toEqual([expect.stringMatching(/^"hints" is an object/)]);
  });

  it('takes a kept frame sent complete with its own hint', () => {
    expect(mergeOf({ ...without(changes, 'hints'), snapshots: [...listIn(changes, 'snapshots'), frameIn(MERGED, 'p3')] })).toEqual({ answer: MERGED, faults: [] });
  });

  it('puts scenes sent in the wrong order in the order of the run, unknown ones last', () => {
    const kept = listIn(RUN.answer, 'scenes');
    const { answer } = mergeOf({ ...changes, scenes: [{ id: 'x', title: 'X', beats: [] }, kept[1], NEW_SCENE, kept[0]] });
    expect(idsIn(answer, 'scenes')).toEqual(['warehouse', 'scene-1', 'delivery', 'x']);
    expect(idsIn(answer, 'snapshots')).toEqual(['p1', 'p2', 'h1', 'h2', 'p3', 'p4']);
  });

  it('keeps the titles of kept scenes and key frames', () => {
    const [warehouse] = listIn(RUN.answer, 'scenes');
    const { answer, faults } = mergeOf({ ...changes, scenes: [NEW_SCENE, { ...warehouse, title: 'Renamed' }], snapshots: [...listIn(changes, 'snapshots'), { ...frameIn(MERGED, 'p2'), title: 'Renamed' }] });
    expect(faults).toEqual([]);
    expect(answer).toEqual(MERGED);
  });

  it('keeps a kept scene as it was when it is sent with another beat, and drops the key frame of that beat', () => {
    const [warehouse] = listIn(RUN.answer, 'scenes');
    const extra = { ...frameIn(MERGED, 'p2'), id: 'extra', title: 'One more' };
    const sent = { ...warehouse, beats: [...listIn(warehouse, 'beats'), { id: 'b9', snapshotId: 'extra', speechSegmentId: 's3' }] };
    expect(mergeOf({ ...changes, scenes: [sent, NEW_SCENE], snapshots: [...listIn(changes, 'snapshots'), extra] })).toEqual({ answer: MERGED, faults: [] });
  });

  it('leaves a key frame of a new scene that no beat shows to the checks', () => {
    const beats = [{ id: 'h1', snapshotId: 'h1', speechSegmentId: 's3', moreSegmentIds: ['s4'] }];
    const { answer } = mergeOf({ ...changes, scenes: [{ ...NEW_SCENE, beats }] });
    expect(idsIn(answer, 'snapshots')).toContain('h2');
    expect(assembleKeyFrames(answer, segments, 'merge').faults).toEqual(['Key frame "h2" is shown by no beat: every key frame is shown by one beat.']);
  });

  it('keeps the order of the beats of a kept scene, and of its key frames', () => {
    const [, delivery] = listIn(RUN.answer, 'scenes');
    const [first, second] = listIn(delivery, 'beats');
    const beats = [{ ...second, speechSegmentId: first.speechSegmentId }, { ...first, speechSegmentId: second.speechSegmentId }];
    expect(mergeOf({ ...changes, scenes: [NEW_SCENE, { ...delivery, beats }] })).toEqual({ answer: MERGED, faults: [] });
  });

  it('keeps the entry of a fixed key visual that is sent in other words', () => {
    const [parcel] = listIn(RUN.answer, 'keyVisuals');
    expect(RUN.fixed.keyVisuals).toContain(parcel.id);
    expect(mergeOf({ ...changes, keyVisuals: [{ ...parcel, name: 'A small box', role: 'It goes along.' }] })).toEqual({ answer: MERGED, faults: [] });
  });

  it('keeps the hint of a kept frame that follows the same frame as before, sent otherwise or without one', () => {
    const p4 = frameIn(MERGED, 'p4');
    for (const sent of [without(p4, 'hint'), { ...p4, hint: P3_HINT }]) expect(wholeOf({ ...changes, snapshots: [...listIn(changes, 'snapshots'), sent] })).toEqual(MERGED);
    expect(wholeOf({ ...changes, hints: { p3: P3_HINT, p4: P3_HINT } })).toEqual(MERGED);
  });

  it('is no answer when the changes are not an object', () => {
    expect(mergeOf([])).toEqual({ answer: null, faults: ['The answer is not one JSON object.'] });
  });

  it('leaves an element used again with other content to the check of the kept frames', () => {
    const house = { id: 'house', tone: 'warning', content: { kind: 'icon', icon: 'lucide:truck', shape: 'circle' } };
    const { answer } = mergeOf({ ...changes, elements: [...listIn(changes, 'elements'), house] });
    const faults = fixedFrameFaults(RUN.held, sideOf(answer), RUN.fixed, { labels: RUN.labels, fixedBy: 'scenes', isWrittenAlike: writtenAlike(base.answer, answer) });
    expect(faults).toEqual([expect.stringMatching(/^Key frame "p3" \(3\.1\) is fixed \(its scene is kept\) but changed: "house" looks different/)]);
  });
});

describe('settleJoints', () => {
  const settledHint = (run: SceneRun, answer: Json, frameId: string, words = segments): unknown => frameIn(settleJoints(run, deepFreeze(answer), sideOf(answer, words).project), frameId).hint;

  it('takes the old hint without what is no longer seen on both sides', () => {
    const oldHint = { moves: ['move' as const, 'replace' as const], text: 'On it goes.', keeps: ['parcel', 'house', 'gone'] };
    const run = { ...RUN, joints: [{ frameId: 'p3', before: null, oldHint }] };
    expect(settledHint(run, wholeOf(without(changes, 'hints')), 'p3')).toEqual({ ...oldHint, keeps: ['parcel'] });
  });

  it('fades when nothing the old hint kept is left', () => {
    const run = { ...RUN, joints: [{ frameId: 'p3', before: null, oldHint: { moves: ['move' as const], text: 'The house stays.', keeps: ['house', 'gone'] } }] };
    expect(settledHint(run, wholeOf(without(changes, 'hints')), 'p3')).toMatchObject({ moves: ['fade'], keeps: [] });
  });

  it('keeps a changed title whose new words are on both sides', () => {
    const { project } = sideOf(wholeOf(without(changes, 'hints')));
    const parcel = project.story.elements.find(({ id }) => id === 'parcel');
    const renamed = JSON.parse(JSON.stringify(project).replaceAll('"parcel"', '"parcel--text-2"')) as typeof project;
    const both = { ...renamed, story: { ...renamed.story, elements: [...renamed.story.elements, ...(parcel ? [parcel] : [])] } };
    const oldHint = { moves: ['move' as const], text: 'On it goes.', keeps: ['parcel'] };
    const settled = settleJoints({ ...RUN, joints: [{ frameId: 'p3', before: null, oldHint }] }, wholeOf(without(changes, 'hints')), both);
    expect(frameIn(settled, 'p3').hint).toEqual(oldHint);
  });

  it('drops count when nothing counts, and fades when no word is left', () => {
    const FADE = { moves: ['fade'], text: 'The picture changes to the next scene.', keeps: [] };
    const answer = wholeOf(without(changes, 'hints'));
    const withOld = (moves: Array<'move' | 'count'>): SceneRun => ({ ...RUN, joints: [{ frameId: 'p3', before: null, oldHint: { moves, text: 'It counts.', keeps: [] } }] });
    expect(settledHint(withOld(['move', 'count']), answer, 'p3')).toEqual({ moves: ['move'], text: 'It counts.', keeps: [] });
    expect(settledHint(withOld(['count']), answer, 'p3')).toEqual(FADE);
    expect(settledHint({ ...RUN, joints: [{ frameId: 'p3', before: null, oldHint: null }] }, answer, 'p3')).toEqual(FADE);
  });

  it('drops a camera word the cameras no longer show', () => {
    const { shops } = KEY_FRAMES_FIXTURES;
    const beat = (index: number): Json => ({ id: `b${index}`, snapshotId: `p${index}`, speechSegmentId: `s${index}` });
    const cut: Json = { ...shops.answer, scenes: [1, 2, 3, 4].map((index) => ({ id: `c${index}`, title: `C${index}`, beats: [beat(index)] })) };
    const kept: RunScene[] = [{ kind: 'keep', sceneId: 'c1', first: 1 }, { kind: 'keep', sceneId: 'c3', first: 2 }];
    const run = sceneRunOf({ side: sideOf(cut, shops.segments), answer: cut }, kept, []);
    // p3 panned from p2; after the whole city of p1 it no longer does.
    expect(run.joints.map(({ frameId, before }) => [frameId, before])).toEqual([['p3', 'p1']]);
    expect(settledHint(run, run.answer, 'p3', shops.segments)).toMatchObject({ moves: ['fade'] });
    const settled = settleJoints(run, run.answer, sideOf(run.answer, shops.segments).project);
    expect(assembleKeyFrames(settled, shops.segments.slice(0, 2), 'merge').faults.filter((fault) => fault.includes('hint') || fault.includes('"pan"'))).toEqual([]);
  });

  it('never touches a hint of the model, not one with a fault either', () => {
    const odd = withFrames(MERGED, (frame) => (frame.id === 'p3' ? { ...frame, hint: { moves: ['jump'] } } : frame));
    expect(settleJoints(RUN, odd, sideOf(odd).project)).toBe(odd);
  });
});
