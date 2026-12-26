// @vitest-environment jsdom
import { FONT_CATALOGUE, THEME_PRESETS, type FontId, type ThemePresetId } from '@visual-flow/story-core';
import { cleanup, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAMPLE_GROUPS } from '@/lib/style-samples';
import { StyleSample } from '../StyleSample';

const [sample] = SAMPLE_GROUPS.flatMap(({ samples }) => samples);
if (!sample) throw new Error('There is no sample to draw.');

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** A colour as the DOM writes it. */
function cssColour(colour: string): string {
  const probe = document.createElement('div');
  probe.style.background = colour;
  return probe.style.background;
}

function expectDrawnIn(container: HTMLElement, theme: ThemePresetId, font: FontId): void {
  const styled = [...container.querySelectorAll<HTMLElement>('.stage-frame, .stage-frame *')];
  expect(styled.some(({ style }) => style.background === cssColour(THEME_PRESETS[theme].background))).toBe(true);
  expect(styled.some(({ style }) => style.fontFamily.includes(FONT_CATALOGUE[font].family))).toBe(true);
}

describe('StyleSample', () => {
  it('is drawn on the stage of the theme in the font, and follows both', () => {
    const { container, rerender } = render(createElement(StyleSample, { sample, theme: 'daylight', font: 'inter' }));
    expectDrawnIn(container, 'daylight', 'inter');
    rerender(createElement(StyleSample, { sample, theme: 'forest', font: 'lora' }));
    expectDrawnIn(container, 'forest', 'lora');
    expect(container.innerHTML).not.toContain(FONT_CATALOGUE.inter.family);
  });

  it('is an image with a name when it has a label', () => {
    render(createElement(StyleSample, { sample, theme: 'model', font: 'inter', label: 'Editorial: one large statement' }));
    expect(screen.getByRole('img', { name: 'Editorial: one large statement' })).toBeDefined();
  });

  it('is hidden from the accessibility tree without a label', () => {
    const { container } = render(createElement(StyleSample, { sample, theme: 'model', font: 'inter' }));
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.queryByRole('img')).toBeNull();
  });
});
