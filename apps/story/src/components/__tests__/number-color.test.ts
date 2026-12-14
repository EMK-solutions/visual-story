import { compileScript, DEFAULT_PALETTE, relativeLuminance, type ToneRole } from '@visual-flow/story-core';
import { loadOutlines } from '@visual-flow/story-maps';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, expect, it } from 'vitest';
import corners from '../../../scripts/map-corner.script.json';
import script from '../../../scripts/uc-map-003.script.json';
import legend from '../../../scripts/uc-map-004.script.json';
import next from '../../../scripts/uc-map-005.script.json';
import { Stage } from '../Stage';
import { elementColor } from '../theme';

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

/** What the cards of numbers are painted with. */
const CARD = '#f8fafc';
const contrast = (one: string, other: string): number => {
  const [light, dark] = [relativeLuminance(one), relativeLuminance(other)].sort((a, b) => b - a) as [number, number];
  return (light + 0.05) / (dark + 0.05);
};

it.each([['uc-map-004', legend], ['uc-map-005', next], ['map-corner', corners]])('the numbers under a country in a corner (%s) have a colour each, readable and never that of the country', (_name, demo) => {
  const project = compileScript(demo);
  const colors = new Map(project.story.elements.flatMap((element, index) => (element.content.kind === 'stat' ? [[element.content.label, elementColor(project, element, index)] as const] : [])));
  expect(new Set(colors.values()).size).toBe(colors.size);
  // Revenue and margin look the same as beside a country on its map.
  expect([colors.get('Revenue, M EUR'), colors.get('Margin')]).toEqual(colorsOf());
  for (const color of colors.values()) {
    expect(color).not.toBe(DEFAULT_PALETTE.primary);
    expect(contrast(color, CARD)).toBeGreaterThanOrEqual(4.5);
  }
});
