import { withFont, withThemePreset, type Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_STORYBOARD_SETTINGS, type StoryboardSettings, type StoryboardVersion } from '@/lib/storyboard-doc';
import type { LoadedBoard } from '../loaded-board';
import { versionKind } from '@/lib/version-kind';
import { keptLookChange, newLookOffer } from '../new-look';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_V1 } from './parcel-versions';

const OWN = JSON.stringify({ ...(JSON.parse(PARCEL_ANSWER) as object), palette: { primary: '#112233' } });
const settings = (themeId: StoryboardSettings['themeId'], font: StoryboardSettings['font'] = 'inter'): StoryboardSettings => ({ ...DEFAULT_STORYBOARD_SETTINGS, themeId, font });

/** `theme`: the preset the version was drawn in, null for the model's colours, 'no guide' for a version without that record. */
function boardOf(theme: 'midnight' | null | 'no guide', answer = PARCEL_ANSWER, format = PARCEL_V1.input.format): LoadedBoard {
  const plain = withFont(PARCEL_PROJECT as Project, 'inter');
  const project = theme === 'midnight' ? withThemePreset(plain, theme) : plain;
  const params = theme === 'midnight' ? [{ name: 'theme', preset: theme }] : [];
  const input = theme === 'no guide' ? PARCEL_V1.input : { ...PARCEL_V1.input, guide: { core: 'c', version: 'g', params, notes: [] } };
  const sheet = sheetOfVersion(project, answer);
  const version: StoryboardVersion = { ...PARCEL_V1, input: { ...input, format } };
  return { version, kind: versionKind(version), project, answer, sheet, view: storyboardView(project, sheet) };
}

describe('newLookOffer', () => {
  it('is null for the look the version has', () => {
    expect(newLookOffer(settings('midnight'), boardOf('midnight'))).toBeNull();
  });

  it('names both looks, for other colours and for another font', () => {
    expect(newLookOffer(settings('daylight'), boardOf('midnight'))).toEqual({ versionId: 'v1', from: 'Midnight, Inter', to: 'Daylight, Inter' });
    expect(newLookOffer(settings('midnight', 'lora'), boardOf('midnight'))).toEqual({ versionId: 'v1', from: 'Midnight, Inter', to: 'Midnight, Lora' });
  });

  it("has nothing to offer for the model's choice on the model's own palette", () => {
    expect(newLookOffer(settings('model'), boardOf(null, OWN))).toBeNull();
  });

  it("goes back to the model's palette from a preset, where the answer has one", () => {
    expect(newLookOffer(settings('model'), boardOf('midnight', OWN))).toEqual({ versionId: 'v1', from: 'Midnight, Inter', to: "Model's colours, Inter" });
    expect(newLookOffer(settings('model'), boardOf('midnight'))).toBeNull();
  });

  it('offers no other colours for a version without a guide record, as the server refuses them, but another font', () => {
    expect(newLookOffer(settings('daylight'), boardOf('no guide'))).toBeNull();
    expect(newLookOffer(settings('daylight', 'lora'), boardOf('no guide'))).toBeNull();
    expect(newLookOffer(settings('model', 'lora'), boardOf('no guide'))).toEqual({ versionId: 'v1', from: "Model's colours, Inter", to: "Model's colours, Lora" });
  });

  it('is null when the answer file is gone, which the server cannot redraw', () => {
    expect(newLookOffer(settings('daylight', 'lora'), { ...boardOf('midnight'), answer: null })).toBeNull();
  });

  it('is the same for an animated draft', () => {
    expect(newLookOffer(settings('daylight'), boardOf('midnight', PARCEL_ANSWER, 'v3'))).toEqual({ versionId: 'v1', from: 'Midnight, Inter', to: 'Daylight, Inter' });
    expect(newLookOffer(settings('midnight'), boardOf('midnight', PARCEL_ANSWER, 'v3'))).toBeNull();
  });
});

describe('keptLookChange', () => {
  it('has the colours and the font of the Brief that the storyboard does not have', () => {
    expect(keptLookChange(settings('midnight'), boardOf('midnight'))).toEqual({ colours: false, font: false });
    expect(keptLookChange(settings('daylight'), boardOf('midnight'))).toEqual({ colours: true, font: false });
    expect(keptLookChange(settings('midnight', 'lora'), boardOf('midnight'))).toEqual({ colours: false, font: true });
  });

  it("leaves the colours for the model's choice, also where the answer has a palette", () => {
    expect(keptLookChange(settings('model'), boardOf('midnight', OWN)).colours).toBe(false);
    expect(keptLookChange(settings('model'), boardOf(null)).colours).toBe(false);
  });

  it("goes by the colours seen: those without a palette are Midnight's", () => {
    expect(keptLookChange(settings('midnight'), boardOf(null)).colours).toBe(false);
    expect(keptLookChange(settings('daylight'), boardOf(null)).colours).toBe(true);
    const own = { ...boardOf(null), project: { ...boardOf(null).project, theme: { palette: { primary: '#112233' } } } };
    expect(keptLookChange(settings('midnight'), own).colours).toBe(true);
  });
});
