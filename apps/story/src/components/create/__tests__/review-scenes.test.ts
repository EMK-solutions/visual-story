import type { Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_STORY_FORMAT, type StoryFormat } from '@/lib/story-format';
import type { StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import type { LoadedBoard } from '../loaded-board';
import { reviewScenes, type BandEntry } from '../review-scenes';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import { HALL_SCENE, PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_SCENES, PARCEL_SEGMENTS, PARCEL_V1 } from './parcel-versions';

const project = PARCEL_PROJECT as Project;
const sheet = sheetOfVersion(project, PARCEL_ANSWER);
const boardOf = (over: Partial<StoryboardVersion> = {}): LoadedBoard => ({ version: { ...PARCEL_V1, ...over }, kind: 'storyboard', project, answer: PARCEL_ANSWER, sheet, view: storyboardView(project, sheet) });
const BOARD = boardOf();
const [WAREHOUSE, ROAD] = PARCEL_SCENES as [StoryboardScene, StoryboardScene];
const sceneOf = (n: number, over: Partial<StoryboardScene> = {}): StoryboardScene => ({ id: `scene-new${n}`, title: `New ${n}`, shows: '', speech: `Words of ${n}.\nAnd more.`, ...over });

const now = (scenes: StoryboardScene[], format: StoryFormat = DEFAULT_STORY_FORMAT) => ({ scenes, format });
const shortOf = (entry: BandEntry): string => (entry.kind === 'place' ? `+ ${entry.place.title}` : `${entry.scene.title}${entry.mark === null ? '' : ` (${entry.mark})`}`);
const entriesOf = (scenes: StoryboardScene[] | null, board = BOARD) => reviewScenes(scenes === null ? null : now(scenes), board).entries.map(shortOf);
const W = 'In the warehouse';
const R = 'On the road';

describe('reviewScenes', () => {
  it('has the scenes of the version alone when the script fits, each with its scene in the script', () => {
    const { entries, toCreate } = reviewScenes(now(PARCEL_SCENES), BOARD);
    expect(entries).toEqual(BOARD.view.scenes.map((scene, index) => ({ kind: 'scene', scene, mark: null, scriptSceneId: PARCEL_SCENES[index]?.id })));
    expect(toCreate).toEqual([]);
  });

  it.each<[string, StoryboardScene[], string[]]>([
    ['first', [sceneOf(1), WAREHOUSE, ROAD], ['+ New 1', W, R]],
    ['in the middle', [WAREHOUSE, HALL_SCENE, ROAD], [W, '+ At the sorting hall', R]],
    ['last', [WAREHOUSE, ROAD, sceneOf(1)], [W, R, '+ New 1']],
    ['two in a row', [WAREHOUSE, sceneOf(1), sceneOf(2), ROAD], [W, '+ New 1', '+ New 2', R]],
    ['two in a row, first', [sceneOf(1), sceneOf(2), WAREHOUSE, ROAD], ['+ New 1', '+ New 2', W, R]],
  ])('has a place %s', (_, scenes, expected) => {
    expect(entriesOf(scenes)).toEqual(expected);
  });

  it('leaves a scene that moved in the script where it plays; a place goes with the scene before it', () => {
    expect(entriesOf([ROAD, WAREHOUSE])).toEqual([W, R]);
    expect(entriesOf([ROAD, sceneOf(1), WAREHOUSE])).toEqual([W, R, '+ New 1']);
  });

  it('marks a scene that is no longer in the script', () => {
    const { entries, toCreate } = reviewScenes(now([ROAD]), BOARD);
    expect(entries.map(shortOf)).toEqual([`${W} (removed)`, R]);
    expect(entries[0]).toMatchObject({ scriptSceneId: null });
    expect(toCreate).toEqual([]);
  });

  it('marks changed words and a changed description, not a new title alone', () => {
    const changedWords = { ...WAREHOUSE, speech: `${WAREHOUSE.speech}\nMore.` };
    expect(entriesOf([changedWords, { ...ROAD, title: 'By van' }], boardOf({ scenes: storedScenes() }))).toEqual([`${W} (script-changed)`, R]);
    expect(entriesOf([{ ...WAREHOUSE, shows: 'A hall at dawn.' }, ROAD], boardOf({ scenes: storedScenes() }))).toEqual([`${W} (script-changed)`, R]);
  });

  it('has a place for a scene without words and title, which is not to be created', () => {
    const { entries, toCreate } = reviewScenes(now([WAREHOUSE, ROAD, { id: 'scene-empty', title: ' ', shows: '', speech: '\n' }]), BOARD);
    expect(entries.at(-1)).toEqual({ kind: 'place', place: { sceneId: 'scene-empty', title: 'Untitled scene', first: '' } });
    expect(toCreate).toEqual([]);
  });

  it('has no words in a scene of titles and descriptions only', () => {
    const { entries, toCreate } = reviewScenes(now([WAREHOUSE, ROAD, sceneOf(1, { speech: '# Risks\n> Two boxes' })]), BOARD);
    expect(entries.at(-1)).toMatchObject({ kind: 'place', place: { first: '' } });
    expect(toCreate).toEqual([]);
  });

  it('lists the new and the changed scenes in the order of the script', () => {
    const scenes = [sceneOf(1), { ...ROAD, speech: 'Other words.' }, sceneOf(2), WAREHOUSE];
    expect(reviewScenes(now(scenes), boardOf({ scenes: storedScenes() })).toCreate).toEqual(['scene-new1', ROAD.id, 'scene-new2']);
  });

  it('marks a scene with another layout and lists it; other words come first', () => {
    const board = boardOf({ scenes: storedScenes() });
    const own = reviewScenes(now([WAREHOUSE, { ...ROAD, staging: { kind: 'beside', side: 'left' } }]), board);
    expect(own.entries.map(shortOf)).toEqual([W, `${R} (layout-changed)`]);
    expect(own.toCreate).toEqual([ROAD.id]);
    const both = reviewScenes(now([WAREHOUSE, { ...ROAD, speech: 'Other words.', staging: { kind: 'beside', side: 'left' } }]), board);
    expect(both.entries.map(shortOf)).toEqual([W, `${R} (script-changed)`]);
  });

  it('lists every scene for another shape and marks none for it, whatever else changed; a scene that is gone keeps its mark', () => {
    const board = boardOf({ scenes: storedScenes() });
    const TALL: StoryFormat = { shape: '9:16', staging: { kind: 'content' } };
    const all = reviewScenes(now([WAREHOUSE, { ...ROAD, speech: 'Other words.' }], TALL), board);
    expect(all.entries.map(shortOf)).toEqual([W, R]);
    expect(all.toCreate).toEqual([WAREHOUSE.id, ROAD.id]);
    expect(reviewScenes(now([ROAD], TALL), board).entries.map(shortOf)).toEqual([`${W} (removed)`, R]);
  });

  it('has the version alone without a script, and when the version does not say its scenes', () => {
    expect(reviewScenes(null, BOARD)).toMatchObject({ toCreate: [], entries: [{ mark: null, scriptSceneId: null }, { mark: null, scriptSceneId: null }] });
    const silent = boardOf({ input: { ...PARCEL_V1.input, script: { segments: PARCEL_SEGMENTS.slice(1) } } });
    expect(reviewScenes(now([sceneOf(1)]), silent)).toEqual(reviewScenes(null, silent));
  });
});

function storedScenes(): NonNullable<StoryboardVersion['scenes']> {
  return [
    { sceneId: WAREHOUSE.id, title: W, shows: '', first: 1, last: 2, answerSceneId: 'warehouse' },
    { sceneId: ROAD.id, title: R, shows: '', first: 3, last: 4, answerSceneId: 'delivery' },
  ];
}
