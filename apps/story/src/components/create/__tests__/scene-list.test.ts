import { describe, expect, it } from 'vitest';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { addScene, canAddScene, duplicateScene, formatDuration, moveScene, removeScene, updateScene } from '../scene-list';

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

  it('allows adding up to 40 scenes', () => {
    const many = Array.from({ length: 40 }, (_, index) => scene(`scene-${index}`));
    expect(canAddScene(many.slice(0, 39))).toBe(true);
    expect(canAddScene(many)).toBe(false);
  });

  it('formats durations', () => {
    expect(formatDuration(0)).toBe('~0 s');
    expect(formatDuration(37.6)).toBe('~38 s');
    expect(formatDuration(86)).toBe('~1:26');
    expect(formatDuration(600)).toBe('~10:00');
  });
});
