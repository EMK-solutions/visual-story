import { describe, expect, it } from 'vitest';
import type { Project } from '@visual-flow/story-core';
import { paperLook } from '../paper-look';

const project = { theme: { palette: { positive: '#16a34a' } } } as unknown as Project;

describe('paperLook', () => {
  it('sets only what the look gives: corners, shadow, an edge in a tone, a fill at a strength', () => {
    expect(paperLook(project, undefined, '#2563eb')).toEqual({});
    expect(paperLook(project, { surface: 'flat' }, '#2563eb')).toEqual({});
    const style = paperLook(project, { corners: 0, shadow: 'none', border: { width: 6, tone: 'positive' }, fill: { strength: 0.25 } }, '#2563eb');
    expect(style).toMatchObject({ borderRadius: 0, boxShadow: 'none', border: '6px solid #16a34a', boxSizing: 'border-box', background: 'color-mix(in srgb, #2563eb 25%, transparent)' });
  });

  it('draws no edge for a width of 0', () => {
    expect(paperLook(project, { border: { width: 0 } }, '#2563eb').border).toBe('none');
  });
});
