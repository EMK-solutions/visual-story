import { compileScript, type LineHeightKeyword, type Project } from '@visual-flow/story-core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Stage } from '../Stage';

const BASE: Project = compileScript({
  id: 'test',
  elements: [{ id: 'one', content: { kind: 'text', text: 'Hello there', style: 'title' } }],
  start: { show: ['one'], line: 'Here it is.' },
  scenes: [{ title: 'Scene', steps: [{ verb: 'focus', on: 'one', line: 'Look.' }] }],
});

/** The project with the text given two lines (or not) and a keyword (or not). */
function withText(lines: 1 | 2, lineHeight?: LineHeightKeyword): Project {
  const elements = BASE.story.elements.map((element) =>
    element.content.kind === 'text' ? { ...element, content: { ...element.content, ...(lines === 2 ? { lines: 2 as const } : {}), ...(lineHeight ? { lineHeight } : {}) } } : element,
  );
  return { ...BASE, story: { ...BASE.story, elements } };
}

/** The `font-size` of the article that carries the element `one`. */
function fontSizeOf(project: Project): number {
  const html = renderToStaticMarkup(createElement(Stage, { project, timeSeconds: 0.5 }));
  const tag = new RegExp('<article [^>]*data-element-id="one"[^>]*>').exec(html)?.[0] ?? expect.fail('no element');
  const size = /font-size:([\d.]+)px/.exec(tag)?.[1] ?? expect.fail('no font size');
  return Number(size);
}

describe('the stage draws the line height (TT P2.5)', () => {
  it('draws two lines in a fixed box with smaller letters for a larger line height', () => {
    const plain = fontSizeOf(withText(2));
    expect(fontSizeOf(withText(2, 'loose'))).toBeCloseTo(0.575 * plain, 6);
    expect(fontSizeOf(withText(2, 'none'))).toBeCloseTo(1.15 * plain, 6);
  });

  it('keeps the letters of one line whatever the line height', () => {
    expect(fontSizeOf(withText(1, 'loose'))).toBe(fontSizeOf(withText(1)));
  });
});
