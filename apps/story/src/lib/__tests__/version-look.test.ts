import { describe, expect, it } from 'vitest';
import { assembleKeyFrames, KEY_FRAMES_FIXTURES, withFont, type Project } from '@visual-flow/story-core';
import { DEFAULT_STORYBOARD_SETTINGS, type StoryboardSettings, type StoryboardVersion } from '@/lib/storyboard-doc';
import { hasOwnPalette, lookOfVersion, newLookOf, themeFor } from '@/lib/version-look';

const { parcel } = KEY_FRAMES_FIXTURES;
const PROJECT = assembleKeyFrames(parcel.answer, parcel.segments, 'parcel').project as Project;
const versionOf = (params: { name: string; preset: string }[] | null): StoryboardVersion => ({
  id: 'v1',
  createdAt: '2026-12-22T10:00:00.000Z',
  mode: 'storyboard',
  input: { schema: 1, made: 'model', format: 'key-frames', script: { segments: [] }, ...(params === null ? {} : { guide: { core: 'c', version: 'g', params, notes: [] } }) },
  answerFile: 'v1.answer.json',
  projectFile: null,
  promptFile: null,
  costUsd: null,
  seconds: 1,
});

describe('lookOfVersion', () => {
  it('reads the preset of the guide and the font of the project', () => {
    expect(lookOfVersion(versionOf([{ name: 'pace', preset: 'calm' }, { name: 'theme', preset: 'daylight' }]), withFont(PROJECT, 'lora'))).toEqual({ theme: 'daylight', font: 'lora' });
  });

  it('has no theme when the model chose, or for one that is not known', () => {
    for (const params of [null, [], [{ name: 'theme', preset: 'gone' }]]) expect(lookOfVersion(versionOf(params), PROJECT).theme).toBeNull();
  });

  it('is in Inter for a project without a font', () => {
    const { theme: _theme, ...old } = PROJECT;
    expect(lookOfVersion(versionOf(null), old as Project).font).toBe('inter');
  });
});

describe('hasOwnPalette', () => {
  it.each<[string, string | null, boolean]>([
    ['a palette', '{"palette":{"primary":"#112233"}}', true],
    ['an empty one', '{"palette":{}}', false],
    ['none', '{"elements":[]}', false],
    ['no JSON', 'Sorry.', false],
    ['no answer', null, false],
  ])('for %s', (_, answer, has) => {
    expect(hasOwnPalette(answer)).toBe(has);
  });
});

describe('newLookOf', () => {
  const settings = (themeId: StoryboardSettings['themeId'], font: StoryboardSettings['font'] = 'inter'): StoryboardSettings => ({ ...DEFAULT_STORYBOARD_SETTINGS, themeId, font });
  const OCEAN = { theme: 'ocean', font: 'inter' } as const;

  it('is null for the look it has', () => {
    expect(newLookOf(settings('ocean'), OCEAN, false)).toBeNull();
  });

  it('is new for another font only, and for other colours only', () => {
    expect(newLookOf(settings('ocean', 'lora'), OCEAN, false)).toEqual({ theme: 'ocean', font: 'lora' });
    expect(newLookOf(settings('daylight'), OCEAN, false)).toEqual({ theme: 'daylight', font: 'inter' });
  });

  it("goes back to the model's palette where there is one, and has nothing to go back to without", () => {
    expect(newLookOf(settings('model'), OCEAN, true)).toEqual({ theme: null, font: 'inter' });
    expect(newLookOf(settings('model'), OCEAN, false)).toBeNull();
  });
});

describe('themeFor', () => {
  const drawn = (theme: 'ocean' | null) => ({ theme, font: 'inter' as const });

  it('is the preset the author chose, whatever the storyboard has', () => {
    expect(themeFor({ themeId: 'forest' }, drawn('ocean'), true)).toBe('forest');
  });

  it("is for the model's choice the palette there is, else the theme it was drawn in, else none", () => {
    expect(themeFor({ themeId: 'model' }, drawn('ocean'), true)).toBeNull();
    expect(themeFor({ themeId: 'model' }, drawn('ocean'), false)).toBe('ocean');
    expect(themeFor({ themeId: 'model' }, drawn(null), false)).toBeNull();
  });
});
