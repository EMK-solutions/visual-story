import { compileScript, type ToneRole } from '@visual-flow/story-core';
import { loadOutlines } from '@visual-flow/story-maps';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, expect, it } from 'vitest';
import script from '../../../scripts/uc-map-003.script.json';
import { Stage } from '../Stage';

/** The colours of the two numbers beside Switzerland, as drawn. */
function colorsOf(tone?: ToneRole, positive?: string): string[] {
  const elements = script.elements.map((element) => (element.id === 'margin' && tone ? { ...element, tone } : element));
  const project = compileScript({ ...script, elements, ...(positive ? { theme: { palette: { positive } } } : {}) });
  const markup = renderToStaticMarkup(createElement(Stage, { project, timeSeconds: 8 }));
  return [...markup.matchAll(/grid-area:1 \/ 1;color:(#[0-9a-f]{6})/g)].map(([, color]) => color!);
}

beforeAll(async () => {
  await loadOutlines('western-europe', 'fine');
});

it('numbers beside a country have the next colours of the player, or that of their `tone` in the theme', () => {
  const [revenue, margin] = colorsOf() as [string, string];
  expect(margin).not.toBe(revenue);
  expect(colorsOf('positive', '#be123c')).toEqual([revenue, '#be123c']);
});
