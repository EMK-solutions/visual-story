import { describe, expect, it } from 'vitest';
import { COLOUR_TONES, THEME_PRESET_IDS, THEME_PRESETS } from '@visual-flow/story-core';
import { coloursText, stageText, TONE_MEANINGS } from '../guide-theme';

describe('stageText', () => {
  it('is today\'s sentence without a theme', () => {
    const text = stageText();
    expect(text).toContain('The stage is dark navy');
    expect(text).toContain('`accent` violet');
  });

  it.each(THEME_PRESET_IDS)('names the title, stage, colours and meanings of %s', (id) => {
    const preset = THEME_PRESETS[id];
    const text = stageText(id);
    expect(text).toContain(preset.title);
    expect(text).toContain(preset.stageWords);
    for (const tone of COLOUR_TONES) {
      expect(text).toContain(preset.colourWords[tone]);
      expect(text).toContain(TONE_MEANINGS[tone]);
    }
  });

  it('says a light stage for the light themes and a dark one for the rest', () => {
    for (const id of ['daylight', 'sunset'] as const) {
      expect(stageText(id)).toContain('a light stage');
      expect(stageText(id)).not.toContain('drawn light');
    }
    expect(stageText('midnight')).toContain('dark navy');
    expect(stageText('midnight')).toContain('`accent` amber');
    expect(stageText('slate')).toContain('drawn light');
  });
});

describe('coloursText', () => {
  it('trims the part and adds the theme bullet only with a theme', () => {
    expect(coloursText(' x ')).toBe('x');
    const text = coloursText('x', 'ocean');
    expect(text).toContain("Don't write a `palette`");
    expect(text).toContain('Ocean');
    expect(text).toContain('tone:primary');
  });

  it('names the light, dark and stage colours of a drawing, for every theme, and not for no theme', () => {
    for (const id of THEME_PRESET_IDS) {
      for (const text of [stageText(id), coloursText('x', id)]) for (const tone of ['tone:light', 'tone:dark', 'tone:stage']) expect(text).toContain(tone);
    }
    expect(stageText()).not.toContain('tone:light');
  });
});
