import { VERTICAL_FRAME, type Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { compareScenes, type ScenesSide } from '../compare-scenes';
import { compareVersions, type CompareRow, type CompareSide } from '../storyboard-compare';
import type { FrameView, SceneView } from '../storyboard-view';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_V1, SCENES_ANSWER, SCENES_PROJECT, scenesVersion } from './parcel-versions';

/** A scene by its id in the answer, the document's scene (null: not said) and its key frames. */
type Made = [answerId: string, documentId: string | null, ...frames: string[]];

const frameOf = (snapshotId: string, label: string): FrameView => ({ snapshotId, label, title: snapshotId, seconds: 0, segments: [], isFirst: false, hint: null, keeps: [] });
const viewOf = ([sceneId, , ...frames]: Made, index: number): SceneView => ({ sceneId, number: index + 1, title: sceneId, frames: frames.map((id, at) => frameOf(id, `${index + 1}.${at + 1}`)) });

/** A version that says its scenes, one segment each. */
function side(id: string, ...made: Made[]): ScenesSide {
  const scenes = made.map(([answerSceneId, sceneId], index) => ({ sceneId, title: answerSceneId, shows: '', first: index + 1, last: index + 1, answerSceneId }));
  return { version: { ...PARCEL_V1, id, scenes }, project: PARCEL_PROJECT as Project, scenes: made.map(viewOf) };
}

const framesOf = ({ scenes }: ScenesSide): FrameView[] => scenes.flatMap((scene) => scene.frames);

/** The rows as `compareVersions` gives them: the right side's, then those that are gone. */
function rowsOf(left: ScenesSide, right: ScenesSide): CompareRow[] {
  const rowOf = (frame: FrameView, change: CompareRow['change']): CompareRow => ({ frameId: frame.snapshotId, label: frame.label, title: frame.title, change, left: null, right: null, lines: [], kinds: [] });
  const [before, after] = [framesOf(left), framesOf(right)];
  const isIn = (frames: readonly FrameView[], { snapshotId }: FrameView) => frames.some((one) => one.snapshotId === snapshotId);
  return [...after.map((frame) => rowOf(frame, isIn(before, frame) ? 'same' : 'new')), ...before.filter((frame) => !isIn(after, frame)).map((frame) => rowOf(frame, 'gone'))];
}

/** `label | words | frames` of each group. */
function compared(left: ScenesSide, right: ScenesSide) {
  const { groups, counts } = compareScenes(left, right, rowsOf(left, right));
  expect(new Set(groups.map(({ key }) => key)).size).toBe(groups.length);
  expect(groups.flatMap(({ rows }) => rows)).toHaveLength(rowsOf(left, right).length);
  return { groups: groups.map(({ label, words, rows }) => [label, words, rows.map(({ frameId }) => frameId).join(' ')]), counts };
}

const V1 = side('v1', ['a', 'doc-a', 'a1', 'a2'], ['b', 'doc-b', 'b1'], ['c', 'doc-c', 'c1']);

describe('compareScenes', () => {
  it('names a scene only the right side has as new', () => {
    const { groups, counts } = compared(V1, side('v2', ['a', 'doc-a', 'a1', 'a2'], ['n', 'doc-n', 'n1'], ['b', 'doc-b', 'b1'], ['c', 'doc-c', 'c1']));
    expect(groups).toEqual([
      ['Scene 1 · a', null, 'a1 a2'],
      ['Scene 2 · n', 'New scene', 'n1'],
      ['Scene 3 · b', null, 'b1'],
      ['Scene 4 · c', null, 'c1'],
    ]);
    expect(counts).toEqual({ added: 1, madeAgain: 0, gone: 0 });
  });

  it('names a scene made again: under another id in the answer, or with no frame in common; its old frames stand after the new ones', () => {
    const { groups, counts } = compared(V1, side('v2', ['a', 'doc-a', 'x1'], ['scene-2', 'doc-b', 'b1'], ['scene-3', 'doc-c', 'y1']));
    expect(groups).toEqual([
      ['Scene 1 · a', 'Made again', 'x1 a1 a2'],
      ['Scene 2 · scene-2', 'Made again', 'b1'],
      ['Scene 3 · scene-3', 'Made again', 'y1 c1'],
    ]);
    expect(counts).toEqual({ added: 0, madeAgain: 3, gone: 0 });
  });

  it('names every scene made again when the story has another shape', () => {
    const v2 = side('v2', ['a', 'doc-a', 'a1', 'a2'], ['n', 'doc-n', 'n1'], ['c', 'doc-c', 'c1']);
    const { groups, counts } = compared(V1, { ...v2, project: { ...v2.project, frame: VERTICAL_FRAME } });
    expect(groups.map(([, words]) => words)).toEqual(['Made again', 'Not in v2', 'New scene', 'Made again']);
    expect(counts).toEqual({ added: 1, madeAgain: 2, gone: 1 });
  });

  it.each<[string, Made[], string[]]>([
    ['first', [['b', 'doc-b', 'b1'], ['c', 'doc-c', 'c1']], ['Scene 1 · a', 'Scene 1 · b', 'Scene 2 · c']],
    ['in the middle', [['a', 'doc-a', 'a1', 'a2'], ['c', 'doc-c', 'c1']], ['Scene 1 · a', 'Scene 2 · b', 'Scene 2 · c']],
    ['last', [['a', 'doc-a', 'a1', 'a2'], ['b', 'doc-b', 'b1']], ['Scene 1 · a', 'Scene 2 · b', 'Scene 3 · c']],
    ['two in a row', [['a', 'doc-a', 'a1', 'a2']], ['Scene 1 · a', 'Scene 2 · b', 'Scene 3 · c']],
  ])('puts a scene that is gone after the one before it: %s', (_, made, labels) => {
    const { groups, counts } = compared(V1, side('v2', ...made));
    expect(groups.map(([label]) => label)).toEqual(labels);
    expect(groups.filter(([, words]) => words === 'Not in v2')).toHaveLength(3 - made.length);
    expect(counts).toEqual({ added: 0, madeAgain: 0, gone: 3 - made.length });
  });

  it('follows the order of the right side; a scene that is gone stays behind the one it followed', () => {
    const { groups } = compared(V1, side('v2', ['c', 'doc-c', 'c1'], ['a', 'doc-a', 'a1', 'a2']));
    expect(groups.map(([label, words]) => [label, words])).toEqual([
      ['Scene 1 · c', null],
      ['Scene 2 · a', null],
      ['Scene 2 · b', 'Not in v2'],
    ]);
  });

  it('shows a frame that moved to another scene in its scene on the right', () => {
    const { groups } = compared(V1, side('v2', ['a', 'doc-a', 'a1'], ['b', 'doc-b', 'a2', 'b1'], ['c', 'doc-c', 'c1']));
    expect(groups.map(([, words, frames]) => [words, frames])).toEqual([
      [null, 'a1'],
      [null, 'a2 b1'],
      [null, 'c1'],
    ]);
  });

  it('keeps two scenes apart that have the same id in the answer but are other scenes of the document', () => {
    const { groups } = compared(side('v1', ['a', 'doc-a', 'a1']), side('v2', ['a', 'doc-b', 'b1']));
    expect(groups).toEqual([
      ['Scene 1 · a', 'Not in v2', 'a1'],
      ['Scene 1 · a', 'New scene', 'b1'],
    ]);
  });

  it('goes by the id in the answer when one side, or both, do not say the scene of the document', () => {
    const old = side('v1', ['a', null, 'a1', 'a2'], ['b', null, 'b1'], ['c', null, 'c1']);
    for (const right of [side('v2', ['b', 'doc-b', 'b1'], ['n', 'doc-n', 'n1']), side('v2', ['b', null, 'b1'], ['n', null, 'n1'])]) {
      expect(compared(old, right).groups.map(([label, words]) => [label, words])).toEqual([
        ['Scene 1 · a', 'Not in v2'],
        ['Scene 1 · b', null],
        ['Scene 3 · c', 'Not in v2'],
        ['Scene 2 · n', 'New scene'],
      ]);
    }
  });

  it('never changes its inputs', () => {
    const before = structuredClone(V1);
    compared(V1, side('v2', ['b', 'doc-b', 'b1']));
    expect(V1).toEqual(before);
  });
});

describe('the scenes of two stored versions', () => {
  const OLD: CompareSide = { version: PARCEL_V1, project: PARCEL_PROJECT as Project, answer: PARCEL_ANSWER };
  const NEW: CompareSide = { version: scenesVersion(), project: SCENES_PROJECT as Project, answer: SCENES_ANSWER };
  const named = (left: CompareSide, right: CompareSide) => compareVersions(left, right).groups.map(({ label, words }) => [label, words]);

  it('are found when the older one was stored without its scenes', () => {
    expect(PARCEL_V1.scenes).toBeUndefined();
    expect(named(OLD, NEW)).toEqual([
      ['Scene 1 · In the warehouse', null],
      ['Scene 2 · At the sorting hall', 'New scene'],
      ['Scene 3 · On the road', null],
    ]);
  });

  it('say which scene is gone, also in the summary', () => {
    expect(named(NEW, { ...OLD, version: { ...PARCEL_V1, id: 'v3' } })).toEqual([
      ['Scene 1 · In the warehouse', null],
      ['Scene 2 · At the sorting hall', 'Not in v3'],
      ['Scene 2 · On the road', null],
    ]);
    expect(compareVersions(NEW, OLD).summary).toBe('1 of 4 key frames changed · 2 gone · 1 scene gone');
  });
});
