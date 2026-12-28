import { describe, expect, it } from 'vitest';
import { EMPTY_GOAL, goalLines, PACE_PRESETS, STYLE_IDS, STYLE_PRESETS } from '../guide-presets';

describe('the preset catalogue', () => {
  it('lists the styles in order, with the same ids as STYLE_IDS', () => {
    expect(STYLE_PRESETS.map((preset) => preset.id)).toEqual(['business', 'explainer', 'editorial', 'data-story', 'freestyle']);
    expect(new Set(STYLE_PRESETS.map((preset) => preset.id))).toEqual(new Set(STYLE_IDS));
    expect(STYLE_PRESETS.map((preset) => preset.title)).toEqual(['Business presentation', 'Explainer', 'Editorial', 'Data story', 'Freestyle']);
  });

  it('lists the paces calm, balanced, lively', () => {
    expect(PACE_PRESETS.map((preset) => preset.id)).toEqual(['calm', 'by-content', 'lively']);
    expect(PACE_PRESETS.find((preset) => preset.id === 'by-content')?.title).toBe('Balanced');
  });

  it('describes each preset in one or two short sentences', () => {
    for (const preset of [...STYLE_PRESETS, ...PACE_PRESETS]) {
      expect(preset.description).not.toMatch(/\n/);
      expect(preset.description.length).toBeGreaterThan(0);
      expect(preset.description.length).toBeLessThanOrEqual(160);
    }
  });
});

describe('goalLines', () => {
  it('is empty for no goal and for blank fields', () => {
    expect(goalLines(undefined)).toEqual([]);
    expect(goalLines(EMPTY_GOAL)).toEqual([]);
    expect(goalLines({ audience: '  ', takeaway: '', purpose: ' ' })).toEqual([]);
  });

  it('gives the fields that are given, trimmed, in order', () => {
    expect(goalLines({ audience: ' Board ', takeaway: '', purpose: 'A decision' })).toEqual(['Audience: Board', 'What it is for: A decision']);
    expect(goalLines({ audience: 'A', takeaway: 'B', purpose: 'C' })).toEqual(['Audience: A', 'The one takeaway: B', 'What it is for: C']);
  });
});
