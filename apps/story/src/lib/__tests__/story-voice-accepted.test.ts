import { describe, expect, it } from 'vitest';
import { EMPTY_VOICE, generatedText, sceneVoiceState, storyVoiceSchema, withoutRecording, withSceneChanges, type StoryVoice } from '../story-voice';

const part = (recordingId: string) => ({ recordingId, fromSeconds: 0, toSeconds: 1 });
const recording = (id: string, spokenText: string) => ({ id, source: 'generated' as const, name: 'Intro', durationSeconds: 1, spokenText, voiceName: 'Charon' });
const VOICE: StoryVoice = {
  ...EMPTY_VOICE,
  recordings: [recording('r1', 'We open.'), recording('r2', 'Early.'), { id: 'r3', source: 'microphone', name: 'Take', durationSeconds: 1 }],
  recordingsMade: 3,
  scenes: { 'scene-a': { generated: [part('r1'), part('r2')], own: [part('r3')], use: 'generated' } },
};
const stateOf = (voice: StoryVoice, line: string) => sceneVoiceState({ voice, transcripts: {} }, 'scene-a', [line]).kind;
const accepted = withSceneChanges(VOICE, { 'scene-a': { acceptedText: 'We open early, every day.' } });

describe('a generated voice the author kept', () => {
  it('fits the words it was kept for, and the words it was made from', () => {
    expect(stateOf(VOICE, 'We open early every day.')).toBe('out-of-date');
    expect(stateOf(accepted, 'We open early every day.')).toBe('fits');
    expect(stateOf(accepted, 'We open early.')).toBe('fits');
    expect(stateOf(accepted, 'We open late.')).toBe('out-of-date');
    expect(storyVoiceSchema.parse(accepted)).toEqual(accepted);
  });

  it('stays when something else of the scene changes', () => {
    const changed = withoutRecording(withSceneChanges(accepted, { 'scene-a': { use: 'own' } }), 'r3');
    expect(changed.scenes['scene-a'].acceptedText).toBe('We open early, every day.');
  });

  it('is forgotten with other generated parts', () => {
    expect(withSceneChanges(accepted, { 'scene-a': { generated: [part('r2')] } }).scenes['scene-a'].acceptedText).toBeUndefined();
    expect(withoutRecording(accepted, 'r2').scenes['scene-a'].acceptedText).toBeUndefined();
  });

  it('gives the words of the voice back, its pieces as paragraphs', () => {
    expect(generatedText(accepted, 'scene-a')).toBe('We open.\n\nEarly.');
  });
});
