import { gatherStory } from '@visual-flow/story-core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { keepsItsShape, Stage } from '../Stage';

/** The style of one element as drawn. */
const styleOf = (html: string, id: string): string => html.split('<article ').find((part) => part.includes(`data-element-id="${id}"`))?.split('>')[0] ?? '';

describe('Stage, a card whose box changes shape', () => {
  it('scales an icon card evenly when it grows from tall to square, so its icon stays round', () => {
    const html = renderToStaticMarkup(createElement(Stage, { project: gatherStory(), timeSeconds: 60 }));
    const north = styleOf(html, 'north');
    const scale = /scale\(([\d.]+), ([\d.]+)\)/.exec(north);
    expect(scale).not.toBeNull();
    expect(Number(scale?.[1])).toBeCloseTo(Number(scale?.[2]), 5);
  });

  it('keeps the shape of cards and icons, not of plates, shapes or maps', () => {
    for (const kind of ['icon', 'icon-label', 'card', 'stat', 'chip']) expect(keepsItsShape(kind)).toBe(true);
    for (const kind of ['plate', 'shape', 'lane', 'map', 'map-region', 'drawing']) expect(keepsItsShape(kind)).toBe(false);
  });
});
