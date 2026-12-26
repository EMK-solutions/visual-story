import { THEME_PRESET_IDS } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { SAMPLE_GROUPS } from '@/lib/style-samples';
import { parseSheetParams } from '../sheet-params';

const DEFAULTS = { groups: SAMPLE_GROUPS, themes: THEME_PRESET_IDS, font: 'inter', size: 420 };

describe('parseSheetParams', () => {
  it('shows everything at 420 in Inter when nothing is given', () => {
    expect(parseSheetParams({})).toEqual(DEFAULTS);
  });

  it('takes each value', () => {
    expect(SAMPLE_GROUPS.map(({ id }) => id)).toEqual(['colours', 'styles', 'spares']);
    for (const group of SAMPLE_GROUPS) expect(parseSheetParams({ group: group.id }).groups).toEqual([group]);
    expect(parseSheetParams({ theme: 'daylight' }).themes).toEqual(['daylight']);
    expect(parseSheetParams({ font: 'jetbrains-mono' }).font).toBe('jetbrains-mono');
    expect([640, 420, 180].map((size) => parseSheetParams({ size: String(size) }).size)).toEqual([640, 420, 180]);
  });

  it('counts an unknown value or a list as not given', () => {
    expect(parseSheetParams({ group: 'none', theme: 'model', font: 'comic', size: '500' })).toEqual(DEFAULTS);
    expect(parseSheetParams({ group: ['colours'], theme: ['daylight'], font: ['lora'], size: ['640'] })).toEqual(DEFAULTS);
  });
});
