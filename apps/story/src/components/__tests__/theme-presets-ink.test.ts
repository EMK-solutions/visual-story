import { THEME_PRESET_IDS, contrastRatio, stageBackground, withThemePreset, type Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { INK, stageInk } from '../theme';

const project = { schema: 1, id: 'p', title: 'p', elements: [], snapshots: [], scenes: [], transitions: [] } as unknown as Project;

describe('theme presets and the ink of the stage', () => {
  it.each(THEME_PRESET_IDS)('%s: words on the stage read well', (id) => {
    const themed = withThemePreset(project, id);
    expect(contrastRatio(stageInk(themed).strong, stageBackground(themed))).toBeGreaterThanOrEqual(7);
  });

  it.each(['daylight', 'sunset'] as const)('%s has the ink of a light stage', (id) => {
    expect(stageInk(withThemePreset(project, id))).toBe(INK.light);
  });
});
