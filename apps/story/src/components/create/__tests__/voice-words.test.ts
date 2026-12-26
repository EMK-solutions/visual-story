import { describe, expect, it } from 'vitest';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import { failedSceneWords, generateWords, makeAllAgainWords, runEndWords, runWords, voiceEstimateWords, voiceLinkWords, voiceStateWords } from '../voice-words';
import { runOf } from './voice-state';

const row = (over: Partial<SceneVoiceRow> = {}): SceneVoiceRow => ({ sceneId: 'scene-a', hasWords: true, isOwn: false, kept: null, state: { kind: 'none' }, voiceSeconds: null, estimateSeconds: 10, voiceName: null, ...over });
const voiced = row({ state: { kind: 'fits' }, voiceSeconds: 9, voiceName: 'Sulafat' });
const why = (sceneId: string) => ({ sceneId, message: 'Why.' });

describe('the state of a scene', () => {
  it.each([
    [voiced, 'Generated voice', false],
    [row({ isOwn: true, state: { kind: 'fits' }, voiceSeconds: 9 }), 'My voice', false],
    [row(), 'No voice yet', false],
    [row({ state: { kind: 'out-of-date' }, voiceSeconds: 9 }), 'Voice out of date', true],
    [row({ isOwn: true, state: { kind: 'differs', words: 1 }, voiceSeconds: 9 }), '1 word differs', true],
    [row({ isOwn: true, state: { kind: 'differs', words: 4 }, voiceSeconds: 9 }), '4 words differ', true],
    [row({ isOwn: true, state: { kind: 'not-transcribed' }, voiceSeconds: 9 }), 'My voice, words not known yet', false],
    [row({ hasWords: false }), 'No words yet', false],
  ])('%#: %o', (one, text, isToDo) => {
    expect(voiceStateWords(one)).toEqual({ text, isToDo });
  });
});

describe('the words of the Voice panel', () => {
  it('counts the scenes with a voice in the link', () => {
    expect(voiceLinkWords([])).toBe('Voice');
    expect(voiceLinkWords([row(), row()])).toBe('Voice');
    expect(voiceLinkWords([voiced, voiced, voiced, row(), row({ hasWords: false })])).toBe('Voice · 3 of 4 scenes');
    expect(voiceLinkWords([voiced])).toBe('Voice · 1 of 1 scene');
    expect(voiceLinkWords([voiced], true)).toBe('Voice · recording not saved');
  });

  it('names the scenes to make only when some are left out', () => {
    expect(generateWords(4, 4)).toBe('Generate voice');
    expect(generateWords(1, 4)).toBe('Generate voice for 1 scene');
    expect(generateWords(2, 4)).toBe('Generate voice for 2 scenes');
  });

  it('says how much speech it is and what it costs at most', () => {
    expect(voiceEstimateWords(2, { seconds: 38, costUsd: 0.03 })).toBe('2 scenes · about 38 s of speech · at most $0.03');
    expect(voiceEstimateWords(1, { seconds: 80, costUsd: 0.05 })).toBe('1 scene · about 1:20 of speech · at most $0.05');
  });

  it('asks before all are made again', () => {
    expect(makeAllAgainWords(4, { seconds: 80, costUsd: 0.05 })).toBe('Make the voice of all 4 scenes again? It replaces the voice they have. About 1:20 of speech, at most $0.05.');
    expect(makeAllAgainWords(1, { seconds: 8, costUsd: 0.01 })).toBe('Make the voice of the scene again? It replaces the voice it has. About 8 s of speech, at most $0.01.');
  });

  it('says how far a run is', () => {
    expect(runWords(runOf())).toBe('Making the voice: 0 of 2 scenes');
    expect(runWords(runOf({ total: 3, done: ['a'], failed: [why('b')] }))).toBe('Making the voice: 2 of 3 scenes');
    expect(runWords(runOf({ isWaiting: true }))).toBe("Google's limit is reached. It goes on by itself in about a minute.");
    expect(runWords(runOf({ isWaiting: true, status: 'stopping' }))).toBe('Stopping. The scenes under way are finished.');
  });

  it('says what a run made', () => {
    const ended = { status: 'done' as const };
    expect(runEndWords(runOf({ ...ended, done: ['a', 'b'] }))).toBe('The voice of 2 scenes is ready.');
    expect(runEndWords(runOf({ ...ended, done: ['a'], failed: [why('b')] }))).toBe('The voice of 1 scene is ready.');
    expect(runEndWords(runOf({ ...ended, done: ['a'] }))).toBe('Stopped. The voice of 1 scene is ready.');
    expect(runEndWords(runOf(ended))).toBe('Stopped. No voice was made.');
    expect(runEndWords(runOf({ ...ended, message: 'No key.' }))).toBe('No voice was made.');
  });

  it('names a scene that failed by number and title', () => {
    const scenes: StoryboardScene[] = [{ id: 'scene-a', title: ' ', shows: '', speech: '' }, { id: 'scene-b', title: 'The\nplan', shows: '', speech: '' }];
    expect(failedSceneWords(scenes, why('scene-a'))).toBe('Scene 1: Why.');
    expect(failedSceneWords(scenes, why('scene-b'))).toBe('Scene 2 "The plan": Why.');
    expect(failedSceneWords(scenes, why('scene-x'))).toBe('A deleted scene: Why.');
  });
});
