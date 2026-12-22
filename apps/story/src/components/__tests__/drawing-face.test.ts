// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { DrawingContent } from '@visual-flow/story-core';
import { DrawingFace } from '../DrawingFace';

const content: DrawingContent = {
  kind: 'drawing',
  width: 200,
  height: 100,
  gradients: [{ id: 'sky', kind: 'linear', stops: [{ offset: 0, color: '#ffffff' }, { offset: 1, color: 'tone:primary' }] }],
  parts: [
    { tag: 'rect', attrs: { x: 0, y: 0, width: 200, height: 100, fill: 'url(#sky)' } },
    { tag: 'path', attrs: { d: 'M0 50 L200 50', fill: 'none', stroke: 'tone:accent', strokeWidth: 4 } },
    { tag: 'text', attrs: { x: 100, y: 90, fill: '#0f172a' }, text: 'Dock' },
  ],
};

afterEach(cleanup);

describe('DrawingFace', () => {
  it('draws the nodes with theme colours and gradient ids of its own', () => {
    const { container } = render(createElement(DrawingFace, { elementId: 'scene', content, palette: { primary: '#123456' } }));
    const gradientId = container.querySelector('linearGradient')?.id;
    expect(gradientId).toMatch(/^scene-.+--sky$/);
    expect(container.querySelector('stop:last-child')?.getAttribute('stop-color')).toBe('#123456');
    expect(container.querySelector('rect')?.getAttribute('fill')).toBe(`url(#${gradientId})`);
    expect(container.querySelector('path')?.getAttribute('stroke')).toMatch(/^#/);
    expect(container.querySelector('text')?.textContent).toBe('Dock');
  });

  it('gives the same drawing shown twice gradients of its own, each in its palette', () => {
    const face = (primary: string) => createElement(DrawingFace, { key: primary, elementId: 'scene', content, palette: { primary } });
    const { container } = render(createElement('div', null, face('#123456'), face('#654321')));
    const pictures = [...container.querySelectorAll('svg')].map((svg) => ({
      id: svg.querySelector('linearGradient')?.id,
      colour: svg.querySelector('stop:last-child')?.getAttribute('stop-color'),
      fill: svg.querySelector('rect')?.getAttribute('fill'),
    }));
    expect(pictures.map(({ colour }) => colour)).toEqual(['#123456', '#654321']);
    expect(new Set(pictures.map(({ id }) => id)).size).toBe(2);
    for (const { id, fill } of pictures) expect(fill).toBe(`url(#${id})`);
  });

  it('brings parts in one after another while it draws', () => {
    const { container } = render(createElement(DrawingFace, { elementId: 'scene', content, draw: 0.5 }));
    const parts = container.querySelectorAll('svg > g');
    expect(parts).toHaveLength(2);
    expect(container.querySelector('path')?.getAttribute('stroke-dashoffset')).toBe('0.5');
    expect(container.querySelector('text')).toBeNull();
  });
});

describe('DrawingFace theme colours', () => {
  const words: DrawingContent = {
    kind: 'drawing',
    width: 100,
    height: 50,
    gradients: [{ id: 'g', kind: 'linear', stops: [{ offset: 0, color: 'tone:light' }, { offset: 1, color: 'tone:stage' }] }],
    parts: ['light', 'dark', 'stage', 'ink', 'warning'].map((tone, index) => ({ tag: 'text' as const, attrs: { x: 1, y: 9 * index, fill: `tone:${tone}` }, text: tone })),
  };
  const palette = { surface: '#fafafa', ink: '#101010', warning: '#d97706' };
  const fills = (container: HTMLElement) => [...container.querySelectorAll('text')].map((node) => node.getAttribute('fill'));

  it('draws light as the near-white, dark as the near-black and stage as the background of the theme; ink is unchanged', () => {
    const { container } = render(createElement(DrawingFace, { elementId: 'd', content: words, palette, stage: '#123456' }));
    expect(fills(container)).toEqual(['#fafafa', '#101010', '#123456', '#101010', '#d97706']);
    expect(container.querySelector('stop:first-child')?.getAttribute('stop-color')).toBe('#fafafa');
    expect(container.querySelector('stop:last-child')?.getAttribute('stop-color')).toBe('#123456');
  });

  it('falls back to the default theme without a palette or a stage', () => {
    const { container } = render(createElement(DrawingFace, { elementId: 'd', content: words }));
    expect(fills(container)).toEqual(['#f8fafc', '#0f172a', '#0b1220', '#0f172a', '#d97706']);
  });
});
