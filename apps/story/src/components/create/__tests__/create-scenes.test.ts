import type { Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import type { StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import { createSceneRows, keptStoryboard } from '../create-scenes';
import { sheetOfVersion, storyboardView, type StoryboardView } from '../storyboard-view';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_SCENES, PARCEL_SEGMENTS, PARCEL_V1, updateVersion } from './parcel-versions';

const project = PARCEL_PROJECT as Project;
const VIEW = storyboardView(project, sheetOfVersion(project, PARCEL_ANSWER));
const [WAREHOUSE, ROAD] = PARCEL_SCENES as [StoryboardScene, StoryboardScene];
const NEW_SCENE: StoryboardScene = { id: 'scene-cccc3333', title: 'At the door', shows: '', speech: 'The customer opens the door.\nShe is happy.' };

const made = (scenes: readonly StoryboardScene[], view: StoryboardView | null = VIEW) => createSceneRows(scenes, view).map((row) => row.made?.title ?? null);

describe('keptStoryboard', () => {
  const v2 = updateVersion();
  const v3: StoryboardVersion = { ...PARCEL_V1, id: 'v3', mode: 'animated' };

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
  it('numbers the scenes and gives each its first line and its scene in the storyboard', () => {
    const rows = createSceneRows(PARCEL_SCENES, VIEW);
    expect(rows.map(({ sceneId, number, title, first }) => ({ sceneId, number, title, first }))).toEqual([
      { sceneId: WAREHOUSE.id, number: 1, title: 'In the warehouse', first: PARCEL_SEGMENTS[0] },
      { sceneId: ROAD.id, number: 2, title: 'On the road', first: PARCEL_SEGMENTS[2] },
    ]);
    expect(rows.map((row) => row.made)).toEqual(VIEW.scenes);
  });

  it('matches by words under other titles and in another order', () => {
    expect(made([{ ...ROAD, title: 'Second' }, { ...WAREHOUSE, title: 'First' }])).toEqual(['On the road', 'In the warehouse']);
  });

  it('prefers the words to the title', () => {
    expect(made([{ ...WAREHOUSE, title: ROAD.title }, { ...ROAD, title: WAREHOUSE.title }])).toEqual(['In the warehouse', 'On the road']);
  });

  it('gives a new scene between them none', () => {
    expect(made([WAREHOUSE, NEW_SCENE, ROAD])).toEqual(['In the warehouse', null, 'On the road']);
  });

  it('matches changed words by the title, and none when the title changed too', () => {
    expect(made([{ ...WAREHOUSE, speech: 'Other words.' }, ROAD])).toEqual(['In the warehouse', 'On the road']);
    expect(made([{ ...WAREHOUSE, title: 'Other', speech: 'Other words.' }, ROAD])).toEqual([null, 'On the road']);
  });

  it('matches the same words with other line breaks', () => {
    const speech = `${PARCEL_SEGMENTS[0]}\n\n  ${PARCEL_SEGMENTS[1]}\n`;
    expect(made([{ ...WAREHOUSE, title: 'Other', speech }])).toEqual(['In the warehouse']);
  });

  it('gives a copy above its original none: the original keeps its key frames', () => {
    const copy = { ...WAREHOUSE, id: 'scene-copy', title: 'In the warehouse (copy)' };
    expect(made([copy, WAREHOUSE, ROAD])).toEqual([null, 'In the warehouse', 'On the road']);
  });

  it('takes one scene each, in order, for two scenes with the same words and title', () => {
    const [first, second] = VIEW.scenes;
    if (!first || !second) throw new Error('The parcel storyboard has two scenes');
    const twice: StoryboardView = { ...VIEW, scenes: [first, { ...first, sceneId: 'again', number: 2 }] };
    const copies = [WAREHOUSE, { ...WAREHOUSE, id: 'scene-copy' }, { ...WAREHOUSE, id: 'scene-third' }];
    expect(createSceneRows(copies, twice).map((row) => row.made?.sceneId ?? null)).toEqual([first.sceneId, 'again', null]);
  });

  it('gives rows without a storyboard, also for a blank title and no words', () => {
    const rows = createSceneRows([WAREHOUSE, { id: 'scene-x', title: ' ', shows: '', speech: ' \n' }], null);
    expect(rows.map((row) => row.made)).toEqual([null, null]);
    expect(rows[1]).toEqual({ sceneId: 'scene-x', number: 2, title: 'Scene 2', first: '', made: null });
  });

  it('never matches a blank title or missing words', () => {
    const [first] = VIEW.scenes;
    if (!first) throw new Error('No scene');
    const blank: StoryboardView = { ...VIEW, scenes: [{ ...first, title: '', frames: [] }] };
    expect(made([{ id: 'scene-x', title: '', shows: '', speech: '' }], blank)).toEqual([null]);
  });

  it('never changes its inputs', () => {
    const scenes = structuredClone(PARCEL_SCENES);
    const view = structuredClone(VIEW);
    createSceneRows(scenes, view);
    expect(scenes).toEqual(PARCEL_SCENES);
    expect(view).toEqual(VIEW);
  });
});
