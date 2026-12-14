import { describe, expect, it } from 'vitest';
import { loadProject } from '../load';
import type { Project, ProjectVoice, VoiceCue } from '../types';
import { validateProject } from '../validate';
import { heardWords, withoutVoice } from '../voice/project-voice';
import { PAYMENTS, headingStep, rowStep, scriptStory, testStory, withSegments, withVoice } from './voice-helpers';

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

describe('cues', () => {
  const story = scriptStory(PAYMENTS, [headingStep(), rowStep('Checkout and refunds.'), rowStep('Checkout again.')]);
  const [one, two, three] = story.story.sceneIds.flatMap((id) => story.story.scenes[id].beats.map((beat) => beat.id));
  const cue = (elementId: string, startSeconds = 3, endSeconds = 3.6): VoiceCue => ({ elementId, startSeconds, endSeconds });
  const voiceWith = (cues: VoiceCue[], of = two): ProjectVoice => ({
    durationSeconds: 9,
    beats: [one, two, three].map((beatId, index) => ({ beatId, startSeconds: index * 2, ...(beatId === of ? { cues } : {}) })),
  });
  const issues = (voice: ProjectVoice): string[] => {
    const result = validateProject({ ...story, voice });
    return result.ok ? [] : result.issues;
  };

  it('are kept when the project is checked and loaded', () => {
    const voice = voiceWith([cue('refunds', 2, 2), cue('checkout')]);
    expect(issues(voice)).toEqual([]);
    expect(loadProject(JSON.stringify(withVoice(story, voice))).voice).toEqual(voice);
  });

  it.each([
    ['an element with two cues', [cue('checkout'), cue('checkout', 4, 5)], 'two cues'],
    ['a cue that ends before it starts', [cue('checkout', 3, 2.9)], 'end before it starts'],
    ['a cue before the beat', [cue('checkout', 1.9)], 'before its beat'],
    ['a time that is no number', [cue('checkout', Number.NaN)], 'startSeconds'],
    ['no element', [cue('')], 'elementId'],
  ])('refuses %s', (_, cues, message) => {
    const found = issues(voiceWith(cues));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/^voice\.beats\.1\.cues\./);
    expect(found[0]).toContain(message);
  });

  it.each([
    ['an unknown element', two, 'nope', 'unknown element "nope"'],
    ['an element that was there before', two, 'heading', '"heading", which is not new'],
    ['a part of a new card', two, 'checkout-title', '"checkout-title", which is not new'],
    ['a beat without a move', three, 'checkout', '"checkout", which is not new'],
  ])('report %s', (_, beatId, elementId, message) => {
    expect(issues(voiceWith([cue(elementId, 5, 6)], beatId))).toEqual([`voice: beat "${beatId}" has a cue for ${message}${message.includes('new') ? ' in its picture' : ''}`]);
  });

  it('report every cue of the first beat', () => {
    expect(issues(voiceWith([cue('heading')], one))).toHaveLength(1);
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

describe('further speech segments', () => {
  const story = withSegments(STORY, 'b1', ['Six.', 'Seven eight nine ten.']);
  const part = (startSeconds: number, words?: unknown) => ({ startSeconds, ...(words ? { words } : {}) });
  const voiceWith = (more: unknown, nextStart = 5) => ({ durationSeconds: 9, beats: [{ beatId: 'b1', startSeconds: 1, ...(more ? { more } : {}) }, { beatId: 'b2', startSeconds: nextStart }, { beatId: 'b3', startSeconds: 9 }] });
  const issues = (voice: unknown, project = story): string[] => {
    const result = validateProject({ ...project, voice });
    return result.ok ? [] : result.issues;
  };

  it('are kept when the project is checked and loaded', () => {
    const voice = voiceWith([part(2, [word(0, 2, 2.5)]), part(5, [word(0, 5, 5.5), word(3, 5.5, 6)])]);
    expect(issues(voice)).toEqual([]);
    expect(loadProject(JSON.stringify({ ...story, voice })).voice).toEqual(voice);
  });

  it.each([
    ['an empty list', voiceWith([]), 'voice.beats.0.more'],
    ['a start that is no number', voiceWith([part(Number.NaN), part(3)]), 'voice.beats.0.more.0.startSeconds'],
    ['a start before the beat', voiceWith([part(0.5), part(3)]), 'before its beat'],
    ['starts that go down', voiceWith([part(3), part(2)]), 'must not go down'],
    ['a next beat that starts before the last segment', voiceWith([part(2), part(6)]), 'voice.beats.1.startSeconds'],
    ['a start after the end', { durationSeconds: 9, beats: [{ beatId: 'b1', startSeconds: 1, more: [part(2), part(9.1)] }] }, 'within the sound'],
    ['a word that ends before it starts', voiceWith([part(2), part(3, [word(0, 4, 3.5)])]), 'voice.beats.0.more.1.words.0'],
    ['indexes that do not rise', voiceWith([part(2), part(3, [word(1, 3, 3.5), word(1, 3.5, 4)])]), 'indexes must rise'],
    ['words that overlap', voiceWith([part(2), part(3, [word(0, 3, 3.5), word(1, 3.4, 4)])]), 'before the one before it ends'],
  ])('refuse %s', (_, voice, message) => {
    const found = issues(voice);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/^voice\./);
    expect(found[0]).toContain(message);
  });

  it.each([
    ['too few', story, [part(2)], '2 further segments and 1 time'],
    ['none', story, undefined, '2 further segments and 0 times'],
    ['some for a beat with one segment', STORY, [part(2), part(3)], '0 further segments and 2 times'],
  ])('report times that do not fit: %s', (_, project, more, message) => {
    expect(issues(voiceWith(more), project)).toEqual([`voice: beat "b1" has ${message} for them`]);
  });

  it('report a word number that only another segment has', () => {
    // The first segment has 3 words, the second 1 and the third 4.
    const third = word(3, 4, 4.5);
    expect(issues(voiceWith([part(2, [word(1, 2, 2.5)]), part(4, [third])]))).toEqual(['voice: beat "b1" has no word 1, its line has 1']);
    const { beats, durationSeconds } = voiceWith([part(5), part(5)]);
    expect(issues({ durationSeconds, beats: beats.map((beat, index) => (index === 0 ? { ...beat, words: [third] } : beat)) })).toEqual(['voice: beat "b1" has no word 3, its line has 3']);
  });

  it('heardWords gives the words of all segments in order', () => {
    const [first, second, third] = [word(0, 1, 1.5), word(0, 2, 2.5), word(1, 4, 4.5)];
    expect(heardWords({ beatId: 'b1', startSeconds: 1, words: [first], more: [{ startSeconds: 2, words: [second] }, { startSeconds: 3 }, { startSeconds: 4, words: [third] }] })).toEqual([first, second, third]);
    expect(heardWords({ beatId: 'b1', startSeconds: 1, more: [{ startSeconds: 2, words: [second] }] })).toEqual([second]);
    expect(heardWords({ beatId: 'b1', startSeconds: 1 })).toEqual([]);
    expect(heardWords(undefined)).toEqual([]);
  });
});
