import { describe, expect, it } from 'vitest';
import { loadProject } from '../load';
import type { Project, ProjectVoice } from '../types';
import { validateProject } from '../validate';
import { withoutVoice } from '../voice/project-voice';
import { testStory, withVoice } from './voice-helpers';

const STORY = testStory([
  { id: 'b1', shot: 'a', text: 'One two three.' },
  { id: 'b2', shot: 'b', text: 'Four five.' },
  { id: 'join', shot: 'b', scene: 'next' },
  { id: 'b3', shot: 'c', scene: 'next' },
]);
const VOICE: ProjectVoice = {
  durationSeconds: 9,
  beats: [
    { beatId: 'b1', startSeconds: 0, words: [{ index: 0, startSeconds: 0.5, endSeconds: 1 }, { index: 2, startSeconds: 1, endSeconds: 1.5 }] },
    { beatId: 'b2', startSeconds: 3 },
    { beatId: 'b3', startSeconds: 6 },
  ],
};

function issuesOf(voice: unknown): string[] {
  const result = validateProject({ ...STORY, voice });
  return result.ok ? [] : result.issues;
}
const withWords = (words: unknown) => ({ ...VOICE, beats: [{ beatId: 'b1', startSeconds: 0, words }] });
const word = (index: number, startSeconds: number, endSeconds: number) => ({ index, startSeconds, endSeconds });

describe('a project with a voice', () => {
  it('keeps the voice when it is checked and loaded', () => {
    const project: Project = withVoice(STORY, VOICE);
    expect(validateProject(project)).toEqual({ ok: true, project });
    expect(loadProject(JSON.stringify(project)).voice).toEqual(VOICE);
    expect(validateProject(STORY)).toEqual({ ok: true, project: STORY });
  });

  it.each([
    ['a negative length', { ...VOICE, durationSeconds: -1 }],
    ['a length that is no number', { ...VOICE, durationSeconds: Number.NaN }],
    ['an endless start', { ...VOICE, beats: [{ beatId: 'b1', startSeconds: Infinity }] }],
    ['a negative start', { ...VOICE, beats: [{ beatId: 'b1', startSeconds: -0.1 }] }],
    ['starts that go down', { ...VOICE, beats: [{ beatId: 'b1', startSeconds: 2 }, { beatId: 'b2', startSeconds: 1 }] }],
    ['a start after the end', { ...VOICE, beats: [{ beatId: 'b1', startSeconds: 9.1 }] }],
    ['a word that ends before it starts', withWords([word(0, 1, 0.5)])],
    ['indexes that do not rise', withWords([word(1, 0, 0.5), word(1, 0.5, 1)])],
    ['words that overlap', withWords([word(0, 0, 0.5), word(1, 0.4, 1)])],
    ['an index that is no whole number', withWords([word(0.5, 0, 0.5)])],
  ])('refuses %s', (_, voice) => {
    expect(issuesOf(voice).some((issue) => issue.startsWith('voice.'))).toBe(true);
  });

  it('accepts equal starts and a start at the very end', () => {
    expect(issuesOf({ durationSeconds: 3, beats: [{ beatId: 'b1', startSeconds: 0 }, { beatId: 'b2', startSeconds: 3 }, { beatId: 'b3', startSeconds: 3 }] })).toEqual([]);
  });

  it.each([
    ['an unknown beat', [{ beatId: 'nope', startSeconds: 0 }], 'unknown beat "nope"'],
    ['a repeated beat', [{ beatId: 'b1', startSeconds: 0 }, { beatId: 'b1', startSeconds: 1 }], '"b1" is listed twice'],
    ['a wrong order', [{ beatId: 'b2', startSeconds: 0 }, { beatId: 'b1', startSeconds: 1 }], '"b1" is out of playing order'],
    ['a scene join', [{ beatId: 'join', startSeconds: 0 }], '"join" joins two scenes'],
    ['a word past the line', [{ beatId: 'b2', startSeconds: 0, words: [word(2, 0, 1)] }], '"b2" has no word 2, its line has 2'],
  ])('reports %s', (_, beats, message) => {
    const issues = issuesOf({ durationSeconds: 9, beats });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain(message);
  });
});

describe('withoutVoice', () => {
  it('takes the voice off and leaves the rest, without changing the project', () => {
    const project = withVoice(STORY, VOICE);
    expect(withoutVoice(project)).toEqual(STORY);
    expect('voice' in withoutVoice(project)).toBe(false);
    expect(project.voice).toBe(VOICE);
  });

  it('gives the same object when there is no voice', () => {
    expect(withoutVoice(STORY)).toBe(STORY);
  });
});
