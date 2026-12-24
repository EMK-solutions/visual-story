import { describe, expect, it } from 'vitest';
import { DEFAULT_SPEECH_VOICE } from '../narration';
import type { Recording, SceneVoice, StoryVoice, VoiceView } from '../story-voice';
import type { StoryboardScene } from '../storyboard-doc';
import { sceneStats } from '../storyboard-scenes';
import { lastSpeechVoice, scenesToMake, sceneVoiceRows, voiceEstimate, type SceneVoiceRow } from '../voice-needs';

const SPEECH = 'Red apples grow here.';
const scene = (id: string, speech = SPEECH): StoryboardScene => ({ id, title: id, shows: '', speech });
const generated = (id: string, voiceName = 'Sulafat', spokenText = SPEECH): Recording => ({ id, source: 'generated', name: 'Scene', durationSeconds: 5, spokenText, voiceName });
const own = (id: string): Recording => ({ id, source: 'microphone', name: 'Take', durationSeconds: 5 });
const voiceOf = (recordings: Recording[], scenes: Record<string, SceneVoice> = {}): StoryVoice => ({ schema: 1, recordings, recordingsMade: 99, scenes });
const made = (...ids: string[]): SceneVoice => ({ generated: ids.map((recordingId) => ({ recordingId, fromSeconds: 0, toSeconds: 4 })), use: 'generated' });
const mine = (id: string): SceneVoice => ({ own: [{ recordingId: id, fromSeconds: 1, toSeconds: 4 }], use: 'own' });
const rowOf = (one: StoryboardScene, voice: StoryVoice, transcripts: VoiceView['transcripts'] = {}): SceneVoiceRow => sceneVoiceRows([one], { voice, transcripts })[0];

describe('sceneVoiceRows', () => {
  it('tells a scene without words and one without a voice', () => {
    const rows = sceneVoiceRows([scene('scene-a', ' - '), scene('scene-b')], { voice: voiceOf([]), transcripts: {} });
    expect(rows).toEqual([
      expect.objectContaining({ sceneId: 'scene-a', hasWords: false, state: { kind: 'none' }, voiceSeconds: null }),
      { sceneId: 'scene-b', hasWords: true, isOwn: false, kept: null, state: { kind: 'none' }, voiceSeconds: null, estimateSeconds: sceneStats(scene('scene-b')).seconds, voiceName: null },
    ]);
  });

  const voice = voiceOf([generated('r1')], { 'scene-a': made('r1') });
  it.each([
    [SPEECH, 'fits'],
    ['red apples, grow Here', 'fits'],
    ['Green apples grow here.', 'out-of-date'],
  ])('compares the words only: %s', (speech, kind) => {
    expect(rowOf(scene('scene-a', speech), voice)).toMatchObject({ isOwn: false, state: { kind }, voiceSeconds: 4, voiceName: 'Sulafat' });
  });

  it('tells an own voice, which has no reader', () => {
    const recorded = voiceOf([own('r1')], { 'scene-a': mine('r1') });
    expect(rowOf(scene('scene-a'), recorded)).toMatchObject({ isOwn: true, state: { kind: 'not-transcribed' }, voiceSeconds: 3, voiceName: null });
  });

  it('tells the kind that a scene has and does not use', () => {
    const both = { ...made('r1'), own: mine('r2').own };
    const voice = voiceOf([generated('r1'), own('r2')], { 'scene-a': both, 'scene-b': { ...both, use: 'own' }, 'scene-c': made('r1') });
    const rows = sceneVoiceRows(['scene-a', 'scene-b', 'scene-c', 'scene-d'].map((id) => scene(id)), { voice, transcripts: {} });
    expect(rows.map(({ isOwn, kept }) => [isOwn, kept])).toEqual([[false, 'own'], [true, 'generated'], [false, null], [false, null]]);
  });

  it('takes two pieces of one scene together', () => {
    const pieces = voiceOf([generated('r1', 'Charon', 'Red apples'), generated('r2', 'Charon', 'grow here.')], { 'scene-a': made('r1', 'r2') });
    expect(rowOf(scene('scene-a'), pieces)).toMatchObject({ state: { kind: 'fits' }, voiceSeconds: 8, voiceName: 'Charon' });
  });
});

describe('scenesToMake', () => {
  it('never makes a scene with an own voice, also when its words differ, nor one without words', () => {
    const voice = voiceOf([own('r1')], { 'scene-a': mine('r1') });
    const transcripts = { r1: { words: [{ text: 'Pears', startSeconds: 1, endSeconds: 2 }], durationSeconds: 5 } };
    const rows = sceneVoiceRows([scene('scene-a'), scene('scene-b', ''), scene('scene-c')], { voice, transcripts });
    expect(rows[0].state.kind).toBe('differs');
    expect(scenesToMake(rows, 'Sulafat')).toEqual({ needed: ['scene-c'], all: ['scene-c'] });
  });

  it('needs scenes with other words, and those that another or a second reader reads', () => {
    const voice = voiceOf([generated('r1'), generated('r2', 'Charon', 'Red apples'), generated('r3', 'Sulafat', 'grow here.')], {
      'scene-a': made('r1'),
      'scene-b': made('r1'),
      'scene-c': made('r2', 'r3'),
    });
    const rows = sceneVoiceRows([scene('scene-a'), scene('scene-b', 'Other words.'), scene('scene-c')], { voice, transcripts: {} });
    expect(rows[2]).toMatchObject({ state: { kind: 'fits' }, voiceName: null });
    const all = ['scene-a', 'scene-b', 'scene-c'];
    expect(scenesToMake(rows, 'Sulafat')).toEqual({ needed: ['scene-b', 'scene-c'], all });
    expect(scenesToMake(rows, 'Charon')).toEqual({ needed: all, all });
  });
});

describe('lastSpeechVoice', () => {
  it('is the reader of the generated recording with the highest id', () => {
    expect(lastSpeechVoice(voiceOf([generated('r10', 'Achird'), generated('r9', 'Charon'), own('r11')]))).toBe('Achird');
  });

  it('is the default without a generated recording, or with a name that is no longer offered', () => {
    expect(lastSpeechVoice(voiceOf([]))).toBe(DEFAULT_SPEECH_VOICE);
    expect(lastSpeechVoice(voiceOf([own('r1')]))).toBe(DEFAULT_SPEECH_VOICE);
    expect(lastSpeechVoice(voiceOf([generated('r1', 'Charon'), generated('r2', 'Kore')]))).toBe(DEFAULT_SPEECH_VOICE);
  });
});

describe('voiceEstimate', () => {
  const row = (sceneId: string, estimateSeconds: number): SceneVoiceRow => ({ sceneId, hasWords: true, isOwn: false, kept: null, state: { kind: 'none' }, voiceSeconds: null, estimateSeconds, voiceName: null });
  const rows = [row('scene-a', 20), row('scene-b', 18), row('scene-c', 1_200)];

  it('counts only the scenes asked for, and rounds up to a cent', () => {
    expect(voiceEstimate(rows, ['scene-a', 'scene-b'])).toEqual({ seconds: 38, costUsd: 0.03 });
    expect(voiceEstimate(rows, ['scene-c'])).toEqual({ seconds: 1_200, costUsd: 0.7 });
  });

  it('is nothing for no scenes', () => {
    const none = voiceEstimate(rows, []);
    expect(none.seconds).toBe(0);
    expect(none.costUsd).toBe(0);
  });
});
