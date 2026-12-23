// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { DEMO_FRAME, THEME_PRESET_IDS, VERTICAL_FRAME, contrastRatio, withThemePreset, type Project, type ViewBox } from '@visual-flow/story-core';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { SpeakerPlaceholder, slotRadius } from '../SpeakerPlaceholder';
import { stagedStory } from './staged-stories';

const CORNER: ViewBox = { x: 48, y: 494, width: 538, height: 538 };

afterEach(cleanup);

function draw(project: Project, slot = CORNER, opacity = 1): HTMLElement {
  render(createElement(SpeakerPlaceholder, { speaker: { slot, opacity, keepClear: [] }, project }));
  return screen.getByRole('img', { name: 'Speaker' });
}

const svgOf = (speaker: HTMLElement): SVGSVGElement => speaker.querySelector('svg') ?? expect.fail('no drawing');

/** A colour of the page (`rgb(…)`) as hex. */
const hexOf = (color: string): string => `#${(color.match(/\d+/g) ?? []).map((channel) => Number(channel).toString(16).padStart(2, '0')).join('')}`;

describe('the placeholder of the speaker', () => {
  it('fills its slot, as opaque as the speaker is, and says who it is without words', () => {
    const speaker = draw(stagedStory([{}]), CORNER, 0.4);
    expect(speaker.style).toMatchObject({ left: '48px', top: '494px', width: '538px', height: '538px', opacity: '0.4', overflow: 'hidden' });
    expect(speaker.textContent).toBe('');
  });

  it.each([
    ['16:9', DEMO_FRAME, '0 0 1920 1080'],
    ['9:16', VERTICAL_FRAME, '0 0 1080 1920'],
  ])('is cropped like footage of the output, never stretched: %s', (_name, frame, viewBox) => {
    const drawing = svgOf(draw(stagedStory([{}], frame)));
    expect(drawing.getAttribute('viewBox')).toBe(viewBox);
    expect(drawing.getAttribute('preserveAspectRatio')).toBe('xMidYMid slice');
  });

  it.each(THEME_PRESET_IDS)('is seen on the stage of %s', (id) => {
    const speaker = draw(withThemePreset(stagedStory([{}]), id));
    expect(contrastRatio(svgOf(speaker).getAttribute('fill') ?? '', hexOf(speaker.style.background))).toBeGreaterThanOrEqual(3);
  });
});

describe('the corners of a slot', () => {
  it.each<[string, ViewBox, typeof DEMO_FRAME, number]>([
    ['beside', { x: 0, y: 0, width: 768, height: 1080 }, DEMO_FRAME, 0],
    ['stacked', { x: 0, y: 960, width: 1080, height: 960 }, VERTICAL_FRAME, 0],
    ['the whole output', { x: 0, y: 0, width: 1920, height: 1080 }, DEMO_FRAME, 0],
    ['past the edge', { x: -400, y: 0, width: 768, height: 1080 }, DEMO_FRAME, 0],
    ['in a corner', CORNER, DEMO_FRAME, 28],
    ['in a corner of 9:16', { x: 546, y: 1224, width: 486, height: 648 }, VERTICAL_FRAME, 28],
    ['half the way to a corner', { x: 24, y: 247, width: 653, height: 809 }, DEMO_FRAME, 14],
  ])('%s', (_name, slot, frame, radius) => {
    expect(slotRadius(slot, frame)).toBe(radius);
  });
});
