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
    expect(container.querySelector('linearGradient')?.id).toBe('scene--sky');
    expect(container.querySelector('stop:last-child')?.getAttribute('stop-color')).toBe('#123456');
    expect(container.querySelector('rect')?.getAttribute('fill')).toBe('url(#scene--sky)');
    expect(container.querySelector('path')?.getAttribute('stroke')).toMatch(/^#/);
    expect(container.querySelector('text')?.textContent).toBe('Dock');
  });

  it('brings parts in one after another while it draws', () => {
    const { container } = render(createElement(DrawingFace, { elementId: 'scene', content, draw: 0.5 }));
    const parts = container.querySelectorAll('svg > g');
    expect(parts).toHaveLength(2);
    expect(container.querySelector('path')?.getAttribute('stroke-dashoffset')).toBe('0.5');
    expect(container.querySelector('text')).toBeNull();
  });
});
