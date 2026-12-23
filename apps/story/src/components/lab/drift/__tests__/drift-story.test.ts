// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DriftStory } from '../DriftStory';
import type { DriftStoryId } from '../long-texts';

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  // The answer never comes: only the stored stills are drawn.
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it.each<[DriftStoryId, string, string]>([
  ['fa-agenda', '640px', '16 / 9'],
  ['speaker-split-corner', '640px', '16 / 9'],
  ['speaker-vertical', '360px', '9 / 16'],
])('draws the stills of %s a third of its design width', (id, width, ratio) => {
  const { container } = render(createElement(DriftStory, { id, font: 'inter', onDone: () => undefined, onError: () => undefined }));
  const stills = [...container.querySelectorAll<HTMLElement>('[data-still][data-layout="stored"]')];
  expect(stills.length).toBeGreaterThan(0);
  for (const still of stills) {
    expect(still.style.width).toBe(width);
    expect(still.querySelector<HTMLElement>('.stage-frame')?.style.getPropertyValue('--stage-ratio')).toBe(ratio);
  }
});
