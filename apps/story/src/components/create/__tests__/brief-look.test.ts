import { describe, expect, it } from 'vitest';
import { DEFAULT_STORYBOARD_SETTINGS, newStoryboard, type StoryboardSettings } from '@/lib/storyboard-doc';
import { dropQuestion, isDefaultLook, withDefaultLook } from '../brief-look';

const settings = (over: Partial<StoryboardSettings> = {}): StoryboardSettings => ({ ...DEFAULT_STORYBOARD_SETTINGS, ...over });
const OWN_STYLE = { presetId: 'business', text: 'Mine' } as const;
const OWN_PACE = { presetId: 'by-content', text: 'Slow' } as const;

describe('the default look', () => {
  it('is the look of a new storyboard', () => {
    expect(isDefaultLook(newStoryboard('q3-review-1a2b3c', 'Q3', new Date('2026-12-01T10:00:00.000Z')).settings)).toBe(true);
  });

  it.each<[string, Partial<StoryboardSettings>]>([
    ['style', { style: { presetId: 'editorial' } }],
    ['pace', { pace: { presetId: 'calm' } }],
    ['theme', { themeId: 'daylight' }],
    ['the colours of the model', { themeId: 'model' }],
    ['font', { font: 'lora' }],
    ['own style text', { style: OWN_STYLE }],
    ['own pace text', { pace: OWN_PACE }],
  ])('is left by another %s', (_name, over) => {
    expect(isDefaultLook(settings(over))).toBe(false);
    expect(isDefaultLook(withDefaultLook(settings(over)))).toBe(true);
  });

  it('does not depend on the format, and keeps it', () => {
    const format = { shape: '9:16', staging: { kind: 'stacked', speaker: 'top' } } as const;
    expect(isDefaultLook(settings({ format }))).toBe(true);
    expect(withDefaultLook(settings({ format, font: 'lora' }))).toEqual(settings({ format }));
  });

  it('does not depend on goal and model, and keeps them', () => {
    const goal = { audience: 'Board', takeaway: '', purpose: '' };
    const model = { provider: 'openai', model: 'gpt-x' };
    expect(isDefaultLook(settings({ goal, model }))).toBe(true);
    const changed = settings({ goal, model, style: OWN_STYLE, pace: OWN_PACE, themeId: 'ocean', font: 'lora' });
    const before = structuredClone(changed);
    expect(withDefaultLook(changed)).toEqual({ ...DEFAULT_STORYBOARD_SETTINGS, goal, model });
    expect(changed).toEqual(before);
  });
});

describe('dropQuestion', () => {
  it('names the own instructions that would go; none: no question', () => {
    expect(dropQuestion(settings({ font: 'lora' }))).toBeNull();
    expect(dropQuestion(settings({ style: OWN_STYLE }))).toBe('Your own style instructions will be dropped. Go back to the default look?');
    expect(dropQuestion(settings({ pace: OWN_PACE }))).toBe('Your own pace instructions will be dropped. Go back to the default look?');
    expect(dropQuestion(settings({ style: OWN_STYLE, pace: OWN_PACE }))).toBe('Your own style and pace instructions will be dropped. Go back to the default look?');
  });
});
