// @vitest-environment jsdom
import { COLOUR_TONES, THEME_PRESETS, THEME_PRESET_IDS } from '@visual-flow/story-core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ThemeChoice } from '@/lib/storyboard-doc';
import { ThemePicker } from '../ThemePicker';

const show = (value: ThemeChoice = 'midnight', onChange: (value: ThemeChoice) => void = () => {}) => render(createElement(ThemePicker, { value, onChange }));
const radios = () => screen.getAllByRole<HTMLInputElement>('radio');
const rgb = (hex: string) => {
  const probe = document.createElement('span');
  probe.style.backgroundColor = hex;
  return probe.style.backgroundColor;
};

afterEach(cleanup);

describe('the theme picker', () => {
  it('lists the six presets then the model choice', () => {
    show();
    expect(radios().map((radio) => radio.value)).toEqual([...THEME_PRESET_IDS, 'model']);
    expect(document.body.textContent).toContain('Let the model choose');
    expect(document.body.textContent).toContain('The model picks the colours of each story.');
  });

  it('draws each swatch from its preset: stage, six tone dots, paper and ink', () => {
    show();
    const stages = screen.getAllByTestId('swatch-stage');
    expect(stages).toHaveLength(6);
    THEME_PRESET_IDS.forEach((id, index) => {
      const preset = THEME_PRESETS[id];
      const stage = stages[index] as HTMLElement;
      expect(stage.style.backgroundColor).toBe(rgb(preset.background));
      const dots = [...stage.querySelectorAll<HTMLElement>('[data-tone]')];
      expect(dots.map((dot) => dot.dataset.tone)).toEqual([...COLOUR_TONES]);
      expect(dots.map((dot) => dot.style.backgroundColor)).toEqual(COLOUR_TONES.map((tone) => rgb(preset.palette[tone])));
      const paper = stage.querySelector<HTMLElement>('[data-testid="swatch-paper"]');
      expect(paper?.style.backgroundColor).toBe(rgb(preset.palette.surface));
      expect(paper?.style.color).toBe(rgb(preset.palette.ink));
    });
  });

  it('says light or dark for each stage', () => {
    show();
    const labels = THEME_PRESET_IDS.map((id) => {
      const radio = radios().find((item) => item.value === id);
      return radio?.closest('label')?.textContent ?? '';
    });
    labels.forEach((text, index) => {
      const isLight = THEME_PRESET_IDS[index] === 'daylight' || THEME_PRESET_IDS[index] === 'sunset';
      expect(text).toContain(isLight ? 'Light stage' : 'Dark stage');
    });
  });

  it('reports a choice and follows the value', () => {
    const onChange = vi.fn();
    show('forest', onChange);
    expect(radios().find((radio) => radio.checked)?.value).toBe('forest');
    fireEvent.click(radios().find((radio) => radio.value === 'ocean') as HTMLElement);
    expect(onChange).toHaveBeenLastCalledWith('ocean');
    fireEvent.click(radios().find((radio) => radio.value === 'model') as HTMLElement);
    expect(onChange).toHaveBeenLastCalledWith('model');
  });
});
