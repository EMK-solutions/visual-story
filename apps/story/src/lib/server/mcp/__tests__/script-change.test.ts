import { describe, expect, it } from 'vitest';
import { SCENE_LIMITS, type StoryboardScene } from '@/lib/storyboard-doc';
import { changeScene, insertScenes, removeScenes, sceneLayoutSchema, scenesOf } from '../script-change';

const scene = (number: number, over: Partial<StoryboardScene> = {}): StoryboardScene => ({ id: `scene-${number}`, title: `Scene ${number}`, shows: 'A chart', speech: 'Sales went up.', ...over });
const many = (count: number, from = 1): StoryboardScene[] => Array.from({ length: count }, (_, index) => scene(from + index));
const ids = (scenes: readonly StoryboardScene[]): string[] => scenes.map(({ id }) => id);

describe('sceneLayoutSchema', () => {
  it('takes every kind and no share', () => {
    expect(sceneLayoutSchema.safeParse({ kind: 'speaker' }).success).toBe(true);
    expect(sceneLayoutSchema.safeParse({ kind: 'beside', side: 'left', share: 60 }).success).toBe(false);
  });
});

describe('scenesOf', () => {
  it('fills missing texts, makes a title one line and gives new ids', () => {
    const [first, second] = scenesOf([{ title: ' The\nplan ' }, { speech: 'Go.', layout: { kind: 'speaker' } }], new Set(['scene-1']));
    expect(first).toEqual({ id: expect.stringMatching(/^scene-/), title: 'The plan', shows: '', speech: '' });
    expect(second).toMatchObject({ title: '', speech: 'Go.', staging: { kind: 'speaker' } });
    expect(new Set([first?.id, second?.id, 'scene-1']).size).toBe(3);
  });
});

describe('insertScenes', () => {
  const added = [scene(9)];

  it.each([
    [1, ['scene-9', 'scene-1', 'scene-2']],
    [2, ['scene-1', 'scene-9', 'scene-2']],
    [3, ['scene-1', 'scene-2', 'scene-9']],
    [undefined, ['scene-1', 'scene-2', 'scene-9']],
  ])('inserts at position %s', (position, expected) => {
    const scenes = many(2);
    expect(ids(insertScenes(scenes, added, position))).toEqual(expected);
    expect(ids(scenes)).toEqual(['scene-1', 'scene-2']);
  });

  it('inserts into an empty script', () => {
    expect(ids(insertScenes([], added, 1))).toEqual(['scene-9']);
  });

  it('refuses a position past the end', () => {
    expect(() => insertScenes(many(3), added, 5)).toThrow('The script has 3 scenes: position can be 1 to 4.');
  });

  it('holds the limit of scenes and not one more', () => {
    expect(insertScenes(many(38), many(2, 100))).toHaveLength(SCENE_LIMITS.scenes);
    expect(() => insertScenes(many(38), many(3, 100))).toThrow('The script has 38 scenes and holds at most 40: 2 more fit, 3 were given.');
  });
});

describe('changeScene', () => {
  it.each([
    ['up', 'scene-3', 1, ['scene-3', 'scene-1', 'scene-2']],
    ['down', 'scene-1', 2, ['scene-2', 'scene-1', 'scene-3']],
    ['to its own place', 'scene-2', 2, ['scene-1', 'scene-2', 'scene-3']],
    ['to the end', 'scene-1', 3, ['scene-2', 'scene-3', 'scene-1']],
  ])('moves a scene %s', (_, id, position, expected) => {
    const scenes = many(3);
    expect(ids(changeScene(scenes, id, { position }))).toEqual(expected);
    expect(ids(scenes)).toEqual(['scene-1', 'scene-2', 'scene-3']);
  });

  it('changes only what is given', () => {
    const scenes = [scene(1, { staging: { kind: 'speaker' } })];
    expect(changeScene(scenes, 'scene-1', { title: 'A\nnew title' })).toEqual([{ ...scenes[0], title: 'A new title' }]);
    expect(changeScene(scenes, 'scene-1', { layout: { kind: 'over', corner: 'bottom-left' } })[0]?.staging).toEqual({ kind: 'over', corner: 'bottom-left' });
    expect(changeScene(scenes, 'scene-1', { layout: null })[0]).not.toHaveProperty('staging');
    expect(scenes[0]).toEqual(scene(1, { staging: { kind: 'speaker' } }));
  });

  it('refuses an unknown scene and a position past the end', () => {
    expect(() => changeScene(many(3), 'scene-x', { title: 'T' })).toThrow('No scene "scene-x" in the script. Call get_storyboard for the ids.');
    expect(() => changeScene(many(3), 'scene-1', { position: 4 })).toThrow('The script has 3 scenes: position can be 1 to 3.');
  });
});

describe('removeScenes', () => {
  it('removes the scenes that are named', () => {
    const scenes = many(3);
    expect(ids(removeScenes(scenes, ['scene-1', 'scene-3']))).toEqual(['scene-2']);
    expect(scenes).toHaveLength(3);
  });

  it('removes nothing when one id is not there', () => {
    expect(() => removeScenes(many(2), ['scene-1', 'scene-x', 'scene-y'])).toThrow('Not in the script: scene-x, scene-y. Nothing was deleted.');
  });
});
