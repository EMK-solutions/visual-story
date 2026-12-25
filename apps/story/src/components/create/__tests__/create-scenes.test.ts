import type { Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_STORY_FORMAT, type StoryFormat } from '@/lib/story-format';
import type { StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import { createSceneRows, keptStoryboard, type SceneBase } from '../create-scenes';
import { canTick, isTickedAtFirst } from '../scene-ticks';
import type { LoadedBoard } from '../loaded-board';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import { PARCEL_ANSWER, PARCEL_APPROVALS, PARCEL_NOTES, PARCEL_PROJECT, PARCEL_SCENES, PARCEL_SEGMENTS, PARCEL_V1, asDraft, updateVersion } from './parcel-versions';

const project = PARCEL_PROJECT as Project;
const SHEET = sheetOfVersion(project, PARCEL_ANSWER);
const VIEW = storyboardView(project, SHEET);
const [WAREHOUSE, ROAD] = PARCEL_SCENES as [StoryboardScene, StoryboardScene];
const NEW_SCENE: StoryboardScene = { id: 'scene-cccc3333', title: 'At the door', shows: '', speech: 'The customer opens the door.\nShe is happy.' };

describe('keptStoryboard', () => {
  const v2 = updateVersion();
  const v3: StoryboardVersion = asDraft({ ...PARCEL_V1, id: 'v3' });

  it('gives the storyboard or the update that is shown', () => {
    expect(keptStoryboard([PARCEL_V1, v2, v3], 'v1')).toBe(PARCEL_V1);
    expect(keptStoryboard([PARCEL_V1, v2, v3], 'v2')).toBe(v2);
  });

  it('gives the newest storyboard or update for an animated draft', () => {
    expect(keptStoryboard([PARCEL_V1, v2, v3], 'v3')).toBe(v2);
    expect(keptStoryboard([PARCEL_V1, v3], 'v3')).toBe(PARCEL_V1);
  });

  it('gives the newest one for an unknown id and for none', () => {
    expect(keptStoryboard([PARCEL_V1, v2], 'v9')).toBe(v2);
    expect(keptStoryboard([PARCEL_V1, v2], null)).toBe(v2);
  });

  it('gives null without a storyboard', () => {
    expect(keptStoryboard([v3], 'v3')).toBeNull();
    expect(keptStoryboard([], null)).toBeNull();
  });
});

describe('createSceneRows', () => {
  const NONE = { notes: [], approvals: [] };
  const now = (scenes: readonly StoryboardScene[], format: StoryFormat = DEFAULT_STORY_FORMAT) => ({ scenes, format });
  const STORED = [
    { sceneId: WAREHOUSE.id, title: 'In the warehouse', shows: '', first: 1, last: 2, answerSceneId: 'warehouse' },
    { sceneId: ROAD.id, title: 'On the road', shows: '', first: 3, last: 4, answerSceneId: 'delivery' },
  ];
  const boardOf = (over: Partial<StoryboardVersion> = {}): LoadedBoard => ({ version: { ...PARCEL_V1, ...over }, kind: 'storyboard', project, answer: PARCEL_ANSWER, sheet: SHEET, view: VIEW });
  /** A version with its scenes stored, and one from before versions stored them. */
  const NEW = boardOf({ scenes: STORED });
  const OLD = boardOf();
  const rowsOf = (scenes: readonly StoryboardScene[], base: SceneBase) => createSceneRows(now(scenes), base, NONE).rows;
  const made = (scenes: readonly StoryboardScene[], base: SceneBase) => rowsOf(scenes, base).map((row) => row.made?.title ?? null);

  it.each([['stored', NEW], ['old', OLD]])('numbers the scenes and gives each its first line and its scene in the storyboard (%s)', (_, board) => {
    const { rows, removed } = createSceneRows(now(PARCEL_SCENES), board, NONE);
    expect(rows.map(({ sceneId, number, title, first, status }) => ({ sceneId, number, title, first, state: status?.state }))).toEqual([
      { sceneId: WAREHOUSE.id, number: 1, title: 'In the warehouse', first: PARCEL_SEGMENTS[0], state: 'needs-review' },
      { sceneId: ROAD.id, number: 2, title: 'On the road', first: PARCEL_SEGMENTS[2], state: 'needs-review' },
    ]);
    expect(rows.map((row) => row.made)).toEqual(VIEW.scenes);
    expect(removed).toBe(0);
  });

  it.each([['stored', NEW], ['old', OLD]])('finds the scene by its id in the answer, in another order and with a new scene between (%s)', (_, board) => {
    expect(made([ROAD, NEW_SCENE, WAREHOUSE], board)).toEqual(['On the road', null, 'In the warehouse']);
    expect(rowsOf([ROAD, NEW_SCENE, WAREHOUSE], board)[1]?.status?.state).toBe('no-key-frames');
  });

  it('keeps the key frames of a scene with other words and another title, as changed', () => {
    const [row] = rowsOf([{ ...WAREHOUSE, title: 'Other', speech: 'Other words.' }, ROAD], NEW);
    expect([row?.made?.title, row?.status?.state]).toEqual(['In the warehouse', 'script-changed']);
  });

  it('ticks scenes with another layout or shape at first, and no others', () => {
    const ticked = (scenes: StoryboardScene[], format?: StoryFormat) => createSceneRows(now(scenes, format), NEW, NONE).rows.map(isTickedAtFirst);
    expect(ticked(PARCEL_SCENES)).toEqual([false, false]);
    expect(ticked([WAREHOUSE, { ...ROAD, staging: { kind: 'speaker' } }])).toEqual([false, true]);
    expect(ticked(PARCEL_SCENES, { shape: '9:16', staging: { kind: 'content' } })).toEqual([true, true]);
  });

  it('counts the scenes of the storyboard that the script no longer has', () => {
    expect(createSceneRows(now([ROAD]), NEW, NONE).removed).toBe(1);
    expect(createSceneRows(now([NEW_SCENE]), OLD, NONE).removed).toBe(2);
  });

  it('reads the approvals and notes of the version', () => {
    const { rows } = createSceneRows(now(PARCEL_SCENES), NEW, { notes: PARCEL_NOTES, approvals: PARCEL_APPROVALS });
    expect(rows.map(({ status }) => [status?.state, status?.notes])).toEqual([
      ['approved', 0],
      ['needs-review', 1],
    ]);
  });

  it('has no key frames without a storyboard, also for a blank title and no words', () => {
    const { rows, removed } = createSceneRows(now([WAREHOUSE, { id: 'scene-x', title: ' ', shows: '', speech: ' \n' }]), 'none', NONE);
    expect(rows.map(({ title, first, made: one, status }) => [title, first, one, status?.state])).toEqual([
      ['In the warehouse', PARCEL_SEGMENTS[0], null, 'no-key-frames'],
      ['Scene 2', '', null, 'no-words'],
    ]);
    expect(removed).toBe(0);
  });

  it('has no words in a scene of titles and descriptions only, and passes them over for the first line', () => {
    const rows = rowsOf([{ ...WAREHOUSE, speech: '# Risks\n> Two boxes' }, { ...ROAD, speech: '> A van\n\n It travels.\nFast.' }], 'none');
    expect(rows.map(({ first, status }) => [first, status?.state])).toEqual([['', 'no-words'], ['It travels.', 'no-key-frames']]);
    expect(rows.map(canTick)).toEqual([false, true]);
  });

  it('knows no state while the storyboard is unknown, and for one that does not say which scenes it has', () => {
    const silent = boardOf({ input: { ...PARCEL_V1.input, script: { segments: PARCEL_SEGMENTS.slice(1) } } });
    for (const base of ['unknown', silent] as const) {
      const { rows, removed } = createSceneRows(now(PARCEL_SCENES), base, NONE);
      expect(rows.map(({ number, made: one, status }) => [number, one, status])).toEqual([
        [1, null, null],
        [2, null, null],
      ]);
      expect(removed).toBe(0);
    }
  });

  it('never changes its inputs', () => {
    const scenes = structuredClone(PARCEL_SCENES);
    const board = structuredClone(NEW);
    createSceneRows(now(scenes), board, NONE);
    expect(scenes).toEqual(PARCEL_SCENES);
    expect(board).toEqual(NEW);
  });
});
