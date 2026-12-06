import { describe, expect, it } from 'vitest';
import { chaptersStory, chapterPieceId } from '../fixtures/chapters';
import { shrinkRailNextStory } from '../fixtures/travel';
import { blendedMenuOpacity, menuForSnapshot, menuSwapMotion, sceneMenu } from '../menu';
import type { Scene, StoryMenu } from '../types';

describe('scene menu', () => {
  it('uses the story menu when the scene does not set one', () => {
    const project = shrinkRailNextStory();
    const scene = project.story.scenes[project.story.sceneIds[0] ?? ''];
    if (!scene || !project.story.menu) throw new Error('Missing scene');
    expect(sceneMenu(project.story, scene)).toEqual(project.story.menu);
    expect(menuForSnapshot(project.story, project.story.menu.snapshotId)?.defaultChoiceId).toBe('topic-3');
  });

  it('prefers a menu owned by the scene', () => {
    const project = chaptersStory();
    const sceneId = project.story.sceneIds[0] ?? '';
    const scene = project.story.scenes[sceneId];
    const storyMenu = project.story.menu;
    if (!scene || !storyMenu) throw new Error('Missing chapters menu');
    const owned: StoryMenu = {
      ...storyMenu,
      defaultChoiceId: 'chapter-1',
    };
    const withOwned: Scene = { ...scene, menu: owned };
    const story = {
      ...project.story,
      scenes: { ...project.story.scenes, [sceneId]: withOwned },
    };
    expect(sceneMenu(story, withOwned)?.defaultChoiceId).toBe('chapter-1');
    expect(menuForSnapshot(story, storyMenu.snapshotId)?.defaultChoiceId).toBe('chapter-1');
  });

  it('does not lend the story menu to a scene that never holds that still', () => {
    const project = chaptersStory();
    const scene = project.story.scenes[project.story.sceneIds[0] ?? ''];
    if (!scene) throw new Error('Missing scene');
    const other: Scene = { ...scene, id: 'scene-other', beats: scene.beats.slice(0, 1) };
    expect(sceneMenu(project.story, other)).toBeUndefined();
  });

  it('swaps panels with the ease of the arrival onto the menu still', () => {
    const project = chaptersStory();
    const menu = project.story.menu;
    if (!menu) throw new Error('Missing menu');
    expect(menuSwapMotion(project.story, menu).ease).toBe('settle');
    const copy = chapterPieceId('chapter-1', 'copy');
    expect(blendedMenuOpacity(menu, 'chapter-3', 'chapter-1', copy, 0, 0, 'arrive')).toBe(0);
    expect(blendedMenuOpacity(menu, 'chapter-3', 'chapter-1', copy, 0, 1, 'arrive')).toBe(1);
    const mid = blendedMenuOpacity(menu, 'chapter-3', 'chapter-1', copy, 0, 0.5, 'linear');
    expect(mid).toBeCloseTo(0.5);
  });
});
