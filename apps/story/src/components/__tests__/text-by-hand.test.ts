import { bodyLine, compileScript, type Element, type Project, type TextLook } from '@visual-flow/story-core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Stage } from '../Stage';
import { handColor } from '../label-color';

const styles = [undefined, 'title', 'caption', 'body'] as const;

function storyWith(style: (typeof styles)[number], text: TextLook | undefined): Project {
  const project = compileScript({
    id: 'test',
    elements: [{ id: 'one', content: { kind: 'text', text: 'Hello', ...(style ? { style } : {}) } }],
    start: { show: ['one'], line: 'Here it is.' },
    scenes: [{ title: 'Scene', steps: [{ verb: 'focus', on: 'one', line: 'Look.' }] }],
  });
  const elements = project.story.elements.map((element): Element => (element.id === 'one' && text ? { ...element, look: { ...element.look, text } } : element));
  return { ...project, story: { ...project.story, elements } };
}
const htmlOf = (style: (typeof styles)[number], text?: TextLook): string => {
  const html = renderToStaticMarkup(createElement(Stage, { project: storyWith(style, text), timeSeconds: 0.5 }));
  return /<article[^>]*data-element-id="one"[\s\S]*?<\/article>/.exec(html)?.[0] ?? expect.fail('no text');
};

describe('a text the author changed by hand', () => {
  it.each(styles)('draws %s bold, slanted, at the side and in the colour chosen', (style) => {
    const html = htmlOf(style, { weight: 'bold', italic: true, align: 'right', tone: 'positive' });
    expect(html).toContain('font-weight:750');
    expect(html).toContain('font-style:italic');
    expect(html).toContain('text-align:right');
    expect(html).toContain('color-mix(in srgb, #059669 70%, white)');
  });

  it('moves a statement to its side in the box', () => {
    expect(htmlOf(undefined)).toContain('align-items:center');
    expect(htmlOf(undefined, { align: 'left' })).toContain('align-items:flex-start');
  });

  it('gives a body letters of another size', () => {
    expect(htmlOf('body', { size: 44 })).toContain('font-size:44px');
    expect(bodyLine(undefined, 60)).toBe(81);
  });

  it('draws an unchanged text as before', () => {
    for (const style of styles) expect(htmlOf(style, {})).toBe(htmlOf(style));
  });

  it('makes a colour darker on the light paper of a card', () => {
    const card: Element = { id: 'card', content: { kind: 'card', titleId: 'one' } };
    const one: Element = { id: 'one', parentId: 'card', content: { kind: 'text', text: 'A', style: 'title' }, look: { text: { tone: 'positive' } } };
    const project = { story: { elements: [card, one], snapshots: [] } } as unknown as Project;
    expect(handColor(project, { elements: [{ elementId: 'card', opacity: 1 }], stills: [] }, one)).toContain('black');
  });
});
