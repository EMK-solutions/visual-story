import { projectDuration, validateProject } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { voiceDemo } from '../voice-demos';

describe('the voice demos', () => {
  it.each([
    ['voice-clean-read', 47.49],
    ['voice-pauses', 66.16],
    ['voice-quick-list', 12.44],
  ])('%s is a valid story of %f seconds', (setId, seconds) => {
    const project = voiceDemo(setId);
    expect(validateProject(project)).toMatchObject({ ok: true });
    expect(projectDuration(project)).toBeCloseTo(seconds, 6);
  });

  it('show the same pictures', () => {
    expect(voiceDemo('voice-pauses').story).toEqual(voiceDemo('voice-clean-read').story);
  });

  it('show the four cards one by one only with the quick list', () => {
    const cuedItems = (setId: string) => voiceDemo(setId).voice?.beats.flatMap(({ cues = [] }) => cues.map(({ elementId }) => elementId));
    expect(cuedItems('voice-quick-list')).toEqual(['checkout', 'refunds', 'fraud', 'invoices']);
    expect(cuedItems('voice-clean-read')).toEqual([]);
  });

  it.each([
    ['voice-still-picture', 'uc-voice-005', 36.62],
    ['voice-still-picture', 'uc-voice-006', 36.62],
    ['voice-across-scenes', 'uc-voice-007', 24.04],
  ])('%s is a valid story for %s of %f seconds', (setId, scriptId, seconds) => {
    const project = voiceDemo(setId, scriptId);
    expect(validateProject(project)).toMatchObject({ ok: true });
    expect(project.story.id).toBe(`story-${scriptId}`);
    expect(projectDuration(project)).toBeCloseTo(seconds, 6);
  });

  it('are the first story of a data set when none is named', () => {
    expect(voiceDemo('voice-still-picture')).toEqual(voiceDemo('voice-still-picture', 'uc-voice-005'));
  });

  it('refuse a story that does not read the data set', () => {
    expect(() => voiceDemo('voice-quick-list', 'uc-voice-005')).toThrow('No demo story "uc-voice-005" for the data set "voice-quick-list"');
  });

  it('refuse a data set that reads no demo story', () => {
    expect(() => voiceDemo('voice-unknown')).toThrow(/voice-unknown/);
    expect(() => voiceDemo('offices')).toThrow(/offices/);
  });
});
