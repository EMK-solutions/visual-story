import { describe, expect, it } from 'vitest';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import {
  deleteRecordingWords,
  isUnsavedTake,
  itemWords,
  notHeardWords,
  originalWords,
  ownRecordings,
  partWords,
  proposalButtonWords,
  proposalStateWords,
  recordingUse,
  recordingUseWords,
  replacesWords,
  scenesWords,
  unusedWords,
} from '../recording-words';
import { generatedOf, itemOf, ownViewOf, recordingOf, wholes } from './recordings-state';

const SCENES = [1, 2, 3, 4].map((n): StoryboardScene => ({ id: `scene-${n}`, title: '', shows: '', speech: 'Words.' }));

describe('a sound on its way', () => {
  it.each([
    [{ stage: 'waiting' }, 'Waiting'],
    [{ stage: 'reading', progress: 0.4 }, 'Reading the sound · 40%'],
    [{ stage: 'saving' }, 'Saving'],
    [{ stage: 'finding-words' }, 'Finding the words'],
    [{ stage: 'done' }, 'Ready'],
    [{ stage: 'failed', message: 'Why.' }, 'Why.'],
  ] as const)('%o: %s', (over, words) => {
    expect(itemWords(itemOf(over))).toBe(words);
  });

  it('is a take that would be lost only from the microphone and before it is saved', () => {
    const failed = { stage: 'failed', canRetry: true, sceneIds: ['scene-1'] } as const;
    expect([failed, { ...failed, sceneIds: null }, { ...failed, recordingId: 'r1' }].map((over) => isUnsavedTake(itemOf(over)))).toEqual([true, false, false]);
    // Spoken freely, for no scene.
    expect(isUnsavedTake(itemOf({ stage: 'failed', canRetry: true, isTake: true }))).toBe(true);
  });
});

describe('the scenes of a recording', () => {
  it('names one, two and three', () => {
    expect([[1], [0, 1], [0, 1, 3]].map(scenesWords)).toEqual(['Scene 2', 'Scenes 1 and 2', 'Scenes 1, 2 and 4']);
  });

  const view = ownViewOf([recordingOf('r1'), recordingOf('r2'), recordingOf('r3'), generatedOf('r4')], {
    'scene-1': { own: wholes('r1'), use: 'own' },
    'scene-2': { own: wholes('r2', 'r1'), use: 'own' },
    'scene-3': { own: wholes('r1'), generated: wholes('r4'), use: 'generated' },
    'scene-gone': { own: wholes('r1'), use: 'own' },
  }, ['r1', 'r2']);

  it('are those of the script that play it, and those that only keep it', () => {
    expect(recordingUse(view.voice, SCENES, 'r1')).toEqual({ plays: [0, 1], keeps: [2] });
    expect(['r1', 'r2', 'r3'].map((id) => recordingUseWords(view, SCENES, id))).toEqual(['Scenes 1 and 2', 'Scene 2', 'Words not known yet']);
    expect(recordingUseWords(ownViewOf([recordingOf('r1')]), SCENES, 'r1')).toBe('Not used');
    expect(ownRecordings(view.voice).map(({ id }) => id)).toEqual(['r1', 'r2', 'r3']);
  });
});

describe('the original file', () => {
  it.each([
    ['is sent', recordingOf('r1'), { status: 'sending' }, false, 'Keeping the original file…'],
    ['failed', recordingOf('r1'), { status: 'failed', message: 'Disk full.' }, false, 'Only the sound is kept. Disk full.'],
    ['of a file is not there', recordingOf('r1'), undefined, false, 'Only the sound is kept.'],
    ['comes after the words', recordingOf('r1'), undefined, true, null],
    ['is there', recordingOf('r1', { originalFile: 'r1.original.mp4' }), undefined, false, null],
    ['of the microphone is not there', recordingOf('r1', { source: 'microphone' }), undefined, false, null],
  ] as const)('%s', (_what, recording, state, isAdding, words) => {
    expect(originalWords(recording, state, isAdding)).toBe(words);
  });
});

describe('the question before deleting', () => {
  const intro = recordingOf('r1', { name: 'intro.mp4' });
  const ask = (scenes: Parameters<typeof ownViewOf>[1], recording = intro) => deleteRecordingWords(ownViewOf([recording, recordingOf('r2'), generatedOf('r4')], scenes).voice, SCENES, recording);
  const own = { own: wholes('r1'), use: 'own' } as const;
  const both = { own: wholes('r1'), generated: wholes('r4') };

  it('names each kind of scene apart', () => {
    expect(ask({ 'scene-1': own, 'scene-2': own, 'scene-3': { ...both, use: 'own' }, 'scene-4': { ...both, use: 'generated' } })).toBe(
      'Delete the recording "intro.mp4"? Scenes 1 and 2 lose this voice. Scene 3 goes back to its generated voice. Scene 4 can no longer switch to it. The file on your computer stays.',
    );
  });

  it('fits one and several scenes', () => {
    expect(ask({ 'scene-2': own, 'scene-3': { ...both, use: 'own' }, 'scene-4': { ...both, use: 'own' } })).toContain('Scene 2 loses this voice. Scenes 3 and 4 go back to their generated voice.');
  });

  it('says nothing of scenes that do not have it, nor of a file for the microphone', () => {
    expect(ask({ 'scene-1': { own: wholes('r2'), use: 'own' } }, recordingOf('r1', { source: 'microphone', name: 'Microphone' }))).toBe('Delete the recording "Microphone"?');
  });

  it('counts a scene that keeps another own part among those that lose it', () => {
    expect(ask({ 'scene-1': { own: wholes('r1', 'r2'), generated: wholes('r4'), use: 'own' } })).toContain('Scene 1 loses this voice.');
  });
});

describe('the question which scenes a recording voices', () => {
  const part = { recordingId: 'r1', fromSeconds: 21.4, toSeconds: 75 };

  it('says what a scene gets, how it fits and what it replaces', () => {
    expect(partWords([recordingOf('r1', { name: 'intro.mp4' })], part)).toBe('intro.mp4, 0:21 to 1:15');
    expect([proposalStateWords({ kind: 'fits' }), proposalStateWords({ kind: 'differs', words: 1 }), proposalStateWords({ kind: 'differs', words: 4 })]).toEqual([
      { text: 'Fits', isToDo: false },
      { text: '1 word differs', isToDo: true },
      { text: '4 words differ', isToDo: true },
    ]);
    expect(([null, 'own', 'generated'] as const).map(replacesWords)).toEqual([null, 'Replaces my voice', 'The generated voice is kept']);
  });

  it('counts the scenes that were not heard, the words that are left and the ticks', () => {
    expect([[2], [2, 3]].map(notHeardWords)).toEqual(['Scene 3 was not heard.', 'Scenes 3 and 4 were not heard.']);
    expect([['Um'], ['Hello there', 'all of you']].map((texts) => unusedWords(texts.map((text) => ({ ...part, text }))))).toEqual(['1 word fits no scene', '5 words fit no scene']);
    expect([1, 2].map(proposalButtonWords)).toEqual(['Use for 1 scene', 'Use for 2 scenes']);
  });
});
