import { describe, expect, it } from 'vitest';
import { useCaseStory } from '@visual-flow/story-core';
import { voiceDemo, withDemoVoice } from '../voice-demos';

describe('withDemoVoice', () => {
  it('puts the recording of a voice demo on another story of the same words', () => {
    const v1 = voiceDemo('voice-quick-list');
    const { voice: _voice, ...withoutVoice } = v1;
    expect(withDemoVoice('uc-voice-003', withoutVoice).voice).toEqual(v1.voice);
  });

  it('leaves a story that is not a voice demo as it is', () => {
    const project = useCaseStory('c05-quarterly-kpis');
    expect(withDemoVoice('c05-quarterly-kpis', project)).toBe(project);
  });
});
