import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { scenesFromScript } from '@/lib/storyboard-scenes';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { addScene, canAddScene, duplicateScene, fitScenes, formatDuration, moveScene, openIndex, removeScene, sceneLabel, sceneMoveOf, updateScene, type PressedKey } from '../scene-list';

const scene = (id: string, title = '', speech = ''): StoryboardScene => ({ id, title, shows: '', speech });
const three = () => [scene('scene-a', 'One'), scene('scene-b', 'Two'), scene('scene-c', 'Three')];
const titles = (scenes: StoryboardScene[]) => scenes.map((item) => item.title);

describe('scene list changes', () => {
  it('adds an empty scene and leaves the input unchanged', () => {
    const input = three();
    const before = structuredClone(input);
    const next = addScene(input, 'scene-d');
    expect(next).toHaveLength(4);
    expect(next[3]).toEqual({ id: 'scene-d', title: '', shows: '', speech: '' });
    expect(input).toEqual(before);
  });

  it('copies the layout of a scene with it; a new scene has none', () => {
    const staged = { ...scene('scene-a', 'Plan'), staging: { kind: 'speaker' } as const };
    expect(duplicateScene([staged], 0, 'scene-x')[1]?.staging).toEqual({ kind: 'speaker' });
    expect('staging' in (addScene([staged], 'scene-d')[1] ?? {})).toBe(false);
  });

  it('duplicates after the scene with a copy title', () => {
    const next = duplicateScene([scene('scene-a', 'Plan'), scene('scene-b', '')], 0, 'scene-x');
    expect(titles(next)).toEqual(['Plan', 'Plan (copy)', '']);
    expect(next[1].id).toBe('scene-x');
    expect(duplicateScene([scene('scene-a', 'Plan'), scene('scene-b', '')], 1, 'scene-y')[2].title).toBe('Scene 2 (copy)');
    expect(duplicateScene([scene('scene-a', 'x'.repeat(200))], 0, 'scene-z')[1].title).toHaveLength(200);
  });

  it('removes the first, a middle and the last scene', () => {
    expect(titles(removeScene(three(), 0))).toEqual(['Two', 'Three']);
    expect(titles(removeScene(three(), 1))).toEqual(['One', 'Three']);
    expect(titles(removeScene(three(), 2))).toEqual(['One', 'Two']);
  });

  it('moves up and down, and at the ends keeps the order in a new array', () => {
    expect(titles(moveScene(three(), 1, -1))).toEqual(['Two', 'One', 'Three']);
    expect(titles(moveScene(three(), 1, 1))).toEqual(['One', 'Three', 'Two']);
    const input = three();
    const top = moveScene(input, 0, -1);
    expect(titles(top)).toEqual(['One', 'Two', 'Three']);
    expect(top).not.toBe(input);
    expect(titles(moveScene(input, 2, 1))).toEqual(['One', 'Two', 'Three']);
  });

  it('updates one field of one scene only', () => {
    const input = three();
    const next = updateScene(input, 'scene-b', { speech: 'Hello' });
    expect(next[1]).toEqual({ ...input[1], speech: 'Hello' });
    expect(next[0]).toBe(input[0]);
    expect(next[2]).toBe(input[2]);
  });

  it('takes the layout away for an undefined one, and keeps it with other changes', () => {
    const staged = { ...scene('scene-a', 'Plan'), staging: { kind: 'speaker' } as const };
    expect(updateScene([staged], 'scene-a', { title: 'New' })[0]).toEqual({ ...staged, title: 'New' });
    const [plain] = updateScene([staged], 'scene-a', { staging: undefined });
    expect(plain).toEqual(scene('scene-a', 'Plan'));
    expect('staging' in (plain ?? {})).toBe(false);
  });

  it('allows adding up to 40 scenes', () => {
    const many = Array.from({ length: 40 }, (_, index) => scene(`scene-${index}`));
    expect(canAddScene(many.slice(0, 39))).toBe(true);
    expect(canAddScene(many)).toBe(false);
  });

  it('formats durations', () => {
    expect(formatDuration(0)).toBe('0 s');
    expect(formatDuration(37.6)).toBe('38 s');
    expect(formatDuration(86)).toBe('1:26');
    expect(formatDuration(600)).toBe('10:00');
  });
});

describe('the open scene', () => {
  it('is the chosen one, else the first; -1 without scenes', () => {
    expect(openIndex(three(), 'scene-c')).toBe(2);
    expect(openIndex(three(), 'scene-gone')).toBe(0);
    expect(openIndex(three(), null)).toBe(0);
    expect(openIndex([], 'scene-a')).toBe(-1);
  });

  it('is called by its number while it has no title', () => {
    expect(sceneLabel(scene('scene-a', '  '), 2)).toBe('Scene 3');
    expect(sceneLabel(scene('scene-a', 'One'), 2)).toBe('One');
  });

  it('moves with Alt and an arrow only', () => {
    const press = (key: string, more: Partial<PressedKey> = {}) => sceneMoveOf({ key, altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, nativeEvent: { isComposing: false }, ...more });
    expect(press('ArrowUp')).toBe(-1);
    expect(press('ArrowDown')).toBe(1);
    expect(press('a')).toBeNull();
    for (const more of [{ altKey: false }, { shiftKey: true }, { ctrlKey: true }, { metaKey: true }, { nativeEvent: { isComposing: true } }]) expect(press('ArrowDown', more)).toBeNull();
  });
});

describe('fitScenes', () => {
  it('passes scenes within the limits unchanged', () => {
    const input = three();
    expect(fitScenes(input)).toEqual({ scenes: input, notices: [], problems: [] });
  });

  it('refuses 41 scenes', () => {
    const many = Array.from({ length: 41 }, (_, index) => scene(`scene-${index}`, 'S'));
    const { problems } = fitScenes(many);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('41');
  });

  it('refuses speech and what-it-shows over their limits, and keeps the words', () => {
    const long = [{ ...scene('scene-a', 'Plan'), speech: 'x'.repeat(20001), shows: 'y'.repeat(3001) }];
    const fitted = fitScenes(long);
    expect(fitted.problems).toHaveLength(2);
    expect(fitted.problems[0]).toContain('Scene 1');
    expect(fitted.problems[0]).toContain('20000');
    expect(fitted.problems[1]).toContain('3000');
    expect(fitted.scenes).toEqual(long);
  });

  it('cuts a 250-character title to 200 with an ellipsis and says so', () => {
    const fitted = fitScenes([scene('scene-a', 't'.repeat(250))]);
    expect(fitted.scenes[0].title).toHaveLength(200);
    expect(fitted.scenes[0].title.endsWith('…')).toBe(true);
    expect(fitted.notices).toEqual(['The title of scene 1 was shortened to 200 characters.']);
    expect(fitted.problems).toEqual([]);
  });

  it('accepts the business scenes file as it is', () => {
    const text = readFileSync(path.join(process.cwd(), 'gallery', 'business', 'monthly-planning-board', 'words.scenes.md'), 'utf8');
    const scenes = scenesFromScript(text);
    expect(fitScenes(scenes)).toEqual({ scenes, notices: [], problems: [] });
  });
});
