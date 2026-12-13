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

  it('refuse a data set that reads no demo story', () => {
    expect(() => voiceDemo('voice-unknown')).toThrow(/voice-unknown/);
    expect(() => voiceDemo('offices')).toThrow(/offices/);
  });
});
