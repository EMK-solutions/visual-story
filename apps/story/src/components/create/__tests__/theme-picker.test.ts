// @vitest-environment jsdom
import { THEME_PRESET_IDS } from '@visual-flow/story-core';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ThemeChoice } from '@/lib/storyboard-doc';
import type { StyleSampleProps } from '../StyleSample';
import { ThemePicker } from '../ThemePicker';

/** Its drawing is tested in `style-sample.test.ts`. */
vi.mock('../StyleSample', () => ({
  StyleSample: ({ sample, theme, font }: StyleSampleProps) => createElement('div', { 'data-testid': 'sample', 'data-sample': sample.id, 'data-theme': theme, 'data-font': font }),
}));

const show = (value: ThemeChoice = 'midnight', onChange: (value: ThemeChoice) => void = () => {}) => render(createElement(ThemePicker, { value, font: 'lora', onChange }));
const radios = () => screen.getAllByRole<HTMLInputElement>('radio');
const radio = (value: ThemeChoice) => radios().find((item) => item.value === value) as HTMLInputElement;
const samplesIn = (element: HTMLElement) => within(element).queryAllByTestId('sample').map(({ dataset }) => `${dataset.sample} ${dataset.theme} ${dataset.font}`);

afterEach(cleanup);

describe('the theme picker', () => {
  it('lists the six presets then the model choice, as one group', () => {
    show();
    expect(radios().map(({ value }) => value)).toEqual([...THEME_PRESET_IDS, 'model']);
    expect(new Set(radios().map(({ name }) => name)).size).toBe(1);
    expect(radio('model').closest('label')?.textContent).toBe('Let the model choose the colours');
  });

  it('shows each theme on its card, in the chosen font', () => {
    show('forest');
    for (const id of THEME_PRESET_IDS) expect(samplesIn(radio(id).closest('label') as HTMLElement)).toEqual([`colours-flow ${id} lora`]);
  });

  it('shows both pictures of the chosen theme large, and none for the choice of the model', () => {
    const { container, rerender } = show('forest');
    const large = () => samplesIn(container).filter((item) => !item.startsWith('colours-flow') || item.includes('forest'));
    expect(large()).toEqual(['colours-words forest lora', 'colours-flow forest lora', 'colours-flow forest lora']);
    rerender(createElement(ThemePicker, { value: 'model', font: 'lora', onChange: () => {} }));
    expect(samplesIn(container)).toEqual(THEME_PRESET_IDS.map((id) => `colours-flow ${id} lora`));
    expect(document.body.textContent).toContain('The model picks colours that suit the story.');
  });

  it('reports a choice and follows the value', () => {
    const onChange = vi.fn();
    show('forest', onChange);
    expect(radios().find(({ checked }) => checked)?.value).toBe('forest');
    fireEvent.click(radio('ocean'));
    expect(onChange).toHaveBeenLastCalledWith('ocean');
    fireEvent.click(radio('model'));
    expect(onChange).toHaveBeenLastCalledWith('model');
  });
});
