import { describe, expect, it } from 'vitest';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { conflictWords } from '../part-words';

const scenes: StoryboardScene[] = ['a', 'b', 'c'].map((id) => ({ id: `scene-${id}`, title: '', shows: '', speech: '' }));
const words = (...parts: string[]) => conflictWords(parts, scenes);

describe('conflictWords', () => {
  it.each([
    ['name', 'The name was'],
    ['settings.goal', 'The goal was'],
    ['settings.style', 'The style was'],
    ['settings.pace', 'The pace was'],
    ['settings.themeId', 'The colours were'],
    ['settings.font', 'The font was'],
    ['settings.model', 'The model was'],
    ['settings.format', 'The format was'],
    ['scenes', 'The list of scenes was'],
    ['scene:scene-b', 'Scene 2 was'],
    ['scene:scene-gone', 'A scene was'],
    ['note:n-1', 'A note was'],
    ['approval:v1/p1', 'An approval was'],
    ['texts:v1', 'The texts of v1 were'],
    ['constructor', 'The storyboard was'],
  ])('%s', (part, start) => {
    expect(words(part)).toBe(`${start} also changed outside this page.`);
  });

  it('names all of them, because Reload gives them all up', () => {
    expect(words('name', 'scene:scene-b')).toBe('The name and Scene 2 were also changed outside this page.');
    expect(words('name', 'scene:scene-b', 'scene:scene-c')).toBe('The name, Scene 2 and Scene 3 were also changed outside this page.');
    expect(words('name', 'scene:scene-a', 'scene:scene-b', 'scene:scene-c')).toBe('The name, Scene 1, Scene 2 and Scene 3 were also changed outside this page.');
  });

  it('counts what has no name of its own', () => {
    expect(words('note:n-1', 'note:n-2')).toBe('2 notes were also changed outside this page.');
    expect(words('scene:scene-x', 'scene:scene-y', 'approval:v1/p1')).toBe('2 scenes and an approval were also changed outside this page.');
  });
});
