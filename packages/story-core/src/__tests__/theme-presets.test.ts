import { describe, expect, it } from 'vitest';
import {
  COLOUR_TONES,
  DEFAULT_BACKGROUND,
  DEFAULT_PALETTE,
  DEFAULT_THEME_PRESET,
  THEME_PRESETS,
  THEME_PRESET_IDS,
  TONE_ROLES,
  contrastRatio,
  isThemePresetId,
  stageLook,
  themeOfPreset,
  themePresetOf,
  withThemePreset,
  type Project,
} from '../index';

const HEX = /^#[0-9a-f]{6}$/;
const LIGHT = ['daylight', 'sunset'];

const bare = (theme?: Project['theme']): Project => ({ schema: 1, id: 'p', title: 'p', theme, elements: [], snapshots: [], scenes: [], transitions: [] }) as unknown as Project;

describe('theme presets', () => {
  it('lists six ids in order, keyed with their own id', () => {
    expect([...THEME_PRESET_IDS]).toEqual(['midnight', 'daylight', 'slate', 'ocean', 'forest', 'sunset']);
    expect(Object.keys(THEME_PRESETS)).toEqual([...THEME_PRESET_IDS]);
    expect(DEFAULT_THEME_PRESET).toBe('midnight');
    for (const id of THEME_PRESET_IDS) expect(THEME_PRESETS[id].id).toBe(id);
  });

  it('midnight is today\'s default look', () => {
    expect(THEME_PRESETS.midnight.palette).toEqual(DEFAULT_PALETTE);
    expect(THEME_PRESETS.midnight.background).toBe(DEFAULT_BACKGROUND);
  });

  describe.each(THEME_PRESET_IDS)('%s', (id) => {
    const found = THEME_PRESETS[id];

    it('has well-formed colours for all eight roles', () => {
      expect(Object.keys(found.palette).sort()).toEqual([...TONE_ROLES].sort());
      for (const role of TONE_ROLES) expect(found.palette[role]).toMatch(HEX);
      expect(found.background).toMatch(HEX);
    });

    it('has the stage look it says', () => {
      expect(stageLook({ theme: themeOfPreset(id) })).toBe(LIGHT.includes(id) ? 'light' : 'dark');
    });

    it('holds the contrast rules', () => {
      expect(contrastRatio(found.palette.ink, found.palette.surface)).toBeGreaterThanOrEqual(7);
      for (const tone of COLOUR_TONES) expect(contrastRatio(found.palette[tone], found.background)).toBeGreaterThanOrEqual(2);
      expect(contrastRatio(found.palette.primary, '#ffffff')).toBeGreaterThanOrEqual(3);
      const five = [found.palette.primary, found.palette.accent, found.palette.positive, found.palette.warning, found.palette.negative];
      expect(new Set(five).size).toBe(5);
    });

    it('has its words', () => {
      expect(found.title.trim()).not.toBe('');
      expect(found.description.trim()).not.toBe('');
      expect(found.description).not.toContain('\n');
      expect(found.description.length).toBeLessThanOrEqual(100);
      expect(found.stageWords.trim()).not.toBe('');
      for (const tone of COLOUR_TONES) expect(found.colourWords[tone].trim()).not.toBe('');
    });
  });

  it('finds the preset a theme was set to, whatever its font', () => {
    for (const id of THEME_PRESET_IDS) {
      expect(themePresetOf(themeOfPreset(id))).toBe(id);
      expect(themePresetOf({ ...themeOfPreset(id), font: 'lora' })).toBe(id);
    }
  });

  it('finds none for a changed colour, another stage, a palette with gaps or no theme', () => {
    const ocean = themeOfPreset('ocean');
    expect(themePresetOf({ ...ocean, palette: { ...ocean.palette, accent: '#123456' } })).toBeNull();
    expect(themePresetOf({ ...ocean, background: '#000000' })).toBeNull();
    expect(themePresetOf({ palette: { primary: ocean.palette.primary }, background: ocean.background })).toBeNull();
    expect(themePresetOf(undefined)).toBeNull();
  });

  it('computes contrast ratios', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 2);
    expect(contrastRatio('#336699', '#336699')).toBe(1);
    expect(contrastRatio('#336699', '#ffffff')).toBeCloseTo(contrastRatio('#ffffff', '#336699'), 10);
  });

  it('withThemePreset replaces the palette, sets the background and keeps the font', () => {
    const input = bare({ palette: { primary: '#123456' }, font: 'lora' });
    const out = withThemePreset(input, 'ocean');
    expect(out.theme?.palette).toEqual(THEME_PRESETS.ocean.palette);
    expect(out.theme?.palette.primary).not.toBe('#123456');
    expect(out.theme?.background).toBe(THEME_PRESETS.ocean.background);
    expect(out.theme?.font).toBe('lora');
  });

  it('withThemePreset makes a theme for a project without one', () => {
    const out = withThemePreset(bare(), 'daylight');
    expect(out.theme).toEqual(themeOfPreset('daylight'));
  });

  it('withThemePreset(null) returns the same object and never mutates', () => {
    const input = bare({ palette: { primary: '#123456' }, font: 'lora' });
    const copy = JSON.parse(JSON.stringify(input)) as Project;
    expect(withThemePreset(input, null)).toBe(input);
    withThemePreset(input, 'forest');
    expect(input).toEqual(copy);
  });

  it('themeOfPreset returns a new object each call', () => {
    const theme = themeOfPreset('slate');
    theme.palette.primary = '#000000';
    theme.background = '#000000';
    expect(THEME_PRESETS.slate.palette.primary).not.toBe('#000000');
    expect(themeOfPreset('slate').background).toBe(THEME_PRESETS.slate.background);
  });

  it('isThemePresetId accepts only ids', () => {
    for (const id of THEME_PRESET_IDS) expect(isThemePresetId(id)).toBe(true);
    for (const value of ['model', 'Midnight', '', 1, undefined]) expect(isThemePresetId(value)).toBe(false);
  });
});
