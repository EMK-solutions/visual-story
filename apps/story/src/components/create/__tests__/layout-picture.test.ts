// @vitest-environment jsdom
import { stagingBoxes, type Staging } from '@visual-flow/story-core';
import { cleanup, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, expect, it } from 'vitest';
import { frameOfShape, type StoryShape } from '@/lib/story-format';
import { LayoutPicture } from '../LayoutPicture';

afterEach(cleanup);

const boxOf = (part: Element | null) => {
  const rect = part?.querySelector('rect');
  return rect ? Object.fromEntries(['x', 'y', 'width', 'height'].map((name) => [name, Number(rect.getAttribute(name))])) : null;
};

it.each<[StoryShape, Staging]>([
  ['16:9', { kind: 'content' }],
  ['16:9', { kind: 'speaker' }],
  ['16:9', { kind: 'beside', side: 'left' }],
  ['16:9', { kind: 'beside', side: 'right', share: 70 }],
  ['16:9', { kind: 'over', corner: 'bottom-right' }],
  ['9:16', { kind: 'content' }],
  ['9:16', { kind: 'speaker' }],
  ['9:16', { kind: 'stacked', speaker: 'top' }],
  ['9:16', { kind: 'stacked', speaker: 'bottom', share: 60 }],
  ['9:16', { kind: 'over', corner: 'bottom-left' }],
])('draws %s %o with the boxes of the player, hidden from screen readers', (shape, staging) => {
  const { container } = render(createElement(LayoutPicture, { shape, staging }));
  const frame = frameOfShape(shape);
  const { viewport, slot } = stagingBoxes(staging, frame);
  const picture = container.querySelector('svg');
  expect(picture?.getAttribute('viewBox')).toBe(`0 0 ${frame.designWidth} ${frame.designHeight}`);
  expect(picture?.getAttribute('aria-hidden')).toBe('true');
  expect(boxOf(container.querySelector('[data-part="animation"]'))).toEqual(viewport);
  expect(boxOf(container.querySelector('[data-part="speaker"]'))).toEqual(slot);
});
