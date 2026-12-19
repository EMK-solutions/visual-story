// @vitest-environment jsdom
import { FONT_CATALOGUE } from '@visual-flow/story-core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FontPicker, type FontChoice } from '../FontPicker';

const choice = (over: Partial<FontChoice> = {}): FontChoice => ({ own: FONT_CATALOGUE.inter, issues: [], chosen: null, onChange: () => {}, ...over });
const show = (over: Partial<FontChoice> = {}) => render(createElement(FontPicker, choice(over)));
const select = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'Project font' });
const preview = () => screen.getByTestId('font-preview');

afterEach(cleanup);

describe('the font picker', () => {
  it('lists the project font first, then the twelve fonts in four groups', () => {
    show();
    expect(select().options).toHaveLength(13);
    expect(select().options[0]?.textContent).toBe('As in the project (Inter)');
    expect([...select().querySelectorAll('optgroup')].map((group) => group.label)).toEqual(['Sans', 'Display', 'Serif', 'Mono']);
  });

  it('previews the project font, or the chosen one', () => {
    show();
    expect(preview().style.fontFamily).toContain('Inter Variable');
    cleanup();
    show({ chosen: 'lora' });
    expect(preview().style.fontFamily).toContain('Lora Variable');
  });

  it('reports a choice, and the project font as null', () => {
    const onChange = vi.fn();
    show({ onChange, chosen: 'lora' });
    fireEvent.change(select(), { target: { value: 'montserrat' } });
    expect(onChange).toHaveBeenLastCalledWith('montserrat');
    fireEvent.change(select(), { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('shows the issues of the project as a note, and none without issues', () => {
    show({ issues: ['theme.font: unknown font "comic" and more'] });
    expect(screen.getByRole('note').textContent).toContain('unknown font "comic"');
    cleanup();
    show();
    expect(screen.queryByRole('note')).toBeNull();
  });
  it('can drop the own option, rename the label and drop the footnote', () => {
    show({ withOwnOption: false, label: 'Font', footnote: null });
    const box = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Font' });
    expect(box.options).toHaveLength(12);
    expect([...box.options].some((option) => option.textContent?.startsWith('As in the project'))).toBe(false);
    expect(document.body.textContent).not.toContain('For this session only');
  });

  it('keeps the defaults: label, 13 options and footnote', () => {
    show();
    expect(select().options).toHaveLength(13);
    expect(document.body.textContent).toContain('For this session only; not saved.');
  });
});
