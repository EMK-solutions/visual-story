import type { SlotContent } from '@visual-flow/story-core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SlotFace } from '../SlotFace';

type Weight = 'regular' | 'bold';

function htmlOf(content: SlotContent, weight?: Weight): string {
  return renderToStaticMarkup(createElement(SlotFace, { content, accent: '#123456', ...(weight ? { weight } : {}) }));
}

/** The style attribute of the first tag named `tag`. */
function styleOf(html: string, tag: 'span' | 'div'): string {
  const open = new RegExp(`<${tag}[^>]*>`).exec(html)?.[0] ?? expect.fail(`no <${tag}>`);
  return /style="([^"]*)"/.exec(open)?.[1] ?? '';
}

const spanOf = (content: SlotContent, weight?: Weight): string => styleOf(htmlOf(content, weight), 'span');

describe('the text a slot draws', () => {
  it('draws a title bold, on one line, with room for descenders', () => {
    const style = spanOf({ kind: 'text', text: 'Quarterly review', style: 'title' });
    expect(style).toContain('font-weight:700');
    expect(style).toContain('line-height:1.15');
    expect(style).toContain('padding:0.12em 0');
    expect(style).toContain('white-space:nowrap');
  });

  it('lets the look set the weight of a title', () => {
    expect(spanOf({ kind: 'text', text: 'Quarterly review', style: 'title' }, 'bold')).toContain('font-weight:750');
    expect(spanOf({ kind: 'text', text: 'Quarterly review', style: 'title' }, 'regular')).toContain('font-weight:450');
  });

  it('balances a title of two lines, without padding', () => {
    const style = spanOf({ kind: 'text', text: 'A title long enough for two lines', style: 'title', lines: 2 });
    expect(style).toContain('text-wrap:balance');
    expect(style).not.toContain('padding');
  });

  it('draws a caption lighter', () => {
    expect(spanOf({ kind: 'text', text: 'Second line', style: 'caption' })).toContain('font-weight:500');
  });

  it('draws a statement centred', () => {
    const style = spanOf({ kind: 'text', text: 'A statement' });
    expect(style).toContain('font-weight:650');
    expect(style).toContain('line-height:1.15');
    expect(style).toContain('text-align:center');
  });

  it('draws a body at a fixed size', () => {
    const style = spanOf({ kind: 'text', text: 'Running text.', style: 'body' });
    expect(style).toContain('font-size:30px');
    expect(style).toContain('line-height:1.35');
    expect(style).toContain('font-weight:400');
  });

  it('draws a lane title inset in its corner', () => {
    const html = htmlOf({ kind: 'lane', title: 'Ground floor' });
    expect(styleOf(html, 'div')).toContain('padding:36px');
    const span = styleOf(html, 'span');
    expect(span).toContain('font-size:40px');
    expect(span).toContain('font-weight:650');
  });

  describe('marks the kind of text it draws, for the drift check', () => {
    const kindOf = (content: SlotContent): string | undefined => /data-text-kind="([^"]*)"/.exec(htmlOf(content))?.[1];

    it('marks a text without style as a statement', () => {
      expect(kindOf({ kind: 'text', text: 'A statement' })).toBe('statement');
    });

    it('marks titles, captions and body by their style', () => {
      expect(kindOf({ kind: 'text', text: 'Quarterly review', style: 'title' })).toBe('title');
      expect(kindOf({ kind: 'text', text: 'Second line', style: 'caption' })).toBe('caption');
      expect(kindOf({ kind: 'text', text: 'Running text.', style: 'body' })).toBe('body');
    });

    it('marks the span of a lane title', () => {
      expect(htmlOf({ kind: 'lane', title: 'Ground floor' })).toMatch(/<span data-text-kind="lane"/);
    });

    it('does not mark a shape label', () => {
      expect(kindOf({ kind: 'shape', shape: 'rect', label: 'Box' })).toBeUndefined();
    });
  });
});
