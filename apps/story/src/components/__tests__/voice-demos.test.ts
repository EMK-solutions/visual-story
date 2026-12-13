import { projectDuration, validateProject } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { voiceDemo } from '../voice-demos';

describe('the voice demos', () => {
  it.each([
    ['voice-clean-read', 47.49],
    ['voice-pauses', 66.16],
  ])('%s is a valid story of %f seconds', (setId, seconds) => {
    const project = voiceDemo(setId);
    expect(validateProject(project)).toMatchObject({ ok: true });
    expect(projectDuration(project)).toBeCloseTo(seconds, 6);
  });

  it('show the same pictures', () => {
    expect(voiceDemo('voice-pauses').story).toEqual(voiceDemo('voice-clean-read').story);
  });

  it('refuse a transcript of another story', () => {
    expect(() => voiceDemo('voice-quick-list')).toThrow(/No line .*voice-quick-list/);
  });
});
