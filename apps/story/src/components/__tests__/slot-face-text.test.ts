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

  // TM P6.5: the two-line clamp clips its span, so the span gets room for the descenders of its second line;
  // a negative margin takes that room back, and the lines stay where they were (before P6.5: no padding at all).
  it('balances a title of two lines, its descenders room taken back by a margin', () => {
    const style = spanOf({ kind: 'text', text: 'A title long enough for two lines', style: 'title', lines: 2 });
    expect(style).toContain('text-wrap:balance');
    expect(style).toContain('padding:0.12em 0');
    expect(style).toContain('margin:-0.12em 0');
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

  describe('cuts a text after the lines its box holds, with "…" (TM P6.5)', () => {
    const LONG = 'Each region sent its numbers on time, and two of them grew faster than planned.';
    const body: SlotContent = { kind: 'text', text: LONG, style: 'body' };
    const styled = (content: SlotContent, props: { height?: number; haloColor?: string }): string =>
      styleOf(renderToStaticMarkup(createElement(SlotFace, { content, accent: '#123456', ...props })), 'span');

    it('clamps a body to the lines its box holds', () => {
      const style = styled(body, { height: 81 });
      expect(style).toContain('-webkit-line-clamp:2');
      expect(style).toContain('display:-webkit-box');
      expect(style).toContain('-webkit-box-orient:vertical');
      expect(style).toContain('overflow:hidden');
    });

    it('shows at least one line of a body, however low its box', () => {
      expect(styled(body, { height: 40 })).toContain('-webkit-line-clamp:1');
      expect(styled(body, { height: 20 })).toContain('-webkit-line-clamp:1');
    });

    it('does not clamp a body without a height', () => {
      expect(styled(body, {})).not.toContain('line-clamp');
    });

    it('clamps a two-line title to two balanced lines', () => {
      const style = styled({ kind: 'text', text: LONG, style: 'title', lines: 2 }, {});
      expect(style).toContain('-webkit-line-clamp:2');
      expect(style).toContain('text-wrap:balance');
      expect(style).toContain('overflow:hidden');
    });

    it('does not clamp a two-line title with a halo, which the clip would cut', () => {
      expect(styled({ kind: 'text', text: LONG, style: 'title', lines: 2 }, { haloColor: '#0f172a' })).not.toContain('line-clamp');
    });

    it('keeps a one-line title on one line, cut by its ellipsis', () => {
      const style = styled({ kind: 'text', text: LONG, style: 'title' }, { height: 81 });
      expect(style).toContain('white-space:nowrap');
      expect(style).not.toContain('line-clamp');
    });

    it('clamps a two-line statement to two lines', () => {
      expect(styled({ kind: 'text', text: LONG, lines: 2 }, {})).toContain('-webkit-line-clamp:2');
    });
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

describe('the line height of a text (TT P2.5)', () => {
  const at = (content: SlotContent, height?: number): string =>
    styleOf(renderToStaticMarkup(createElement(SlotFace, { content, accent: '#123456', ...(height !== undefined ? { height } : {}) })), 'span');
  const WORDS = 'Each region sent its numbers on time, and two of them grew faster than planned.';

  it('draws the keyword on a title, a caption and a statement', () => {
    expect(at({ kind: 'text', text: 'Review', style: 'title', lineHeight: 'tight' })).toContain('line-height:1.25');
    expect(at({ kind: 'text', text: 'Review', style: 'caption', lineHeight: 'snug' })).toContain('line-height:1.375');
    const statement = at({ kind: 'text', text: WORDS, lines: 2, lineHeight: 'loose' });
    expect(statement).toContain('line-height:2');
    expect(statement).toContain('text-wrap:balance');
    expect(statement).toContain('margin:-0.12em 0');
  });

  it('clamps a body to the lines its line height lets its box hold', () => {
    const body = (lineHeight?: 'relaxed'): SlotContent => ({ kind: 'text', text: WORDS, style: 'body', ...(lineHeight ? { lineHeight } : {}) });
    expect(at(body('relaxed'))).toContain('line-height:1.625');
    expect(at(body('relaxed'), 243)).toContain('-webkit-line-clamp:5');
    expect(at(body(), 243)).toContain('-webkit-line-clamp:6');
  });

  it('draws the row of its style for a value that is not a keyword', () => {
    const odd = 'wide' as unknown as 'tight';
    expect(at({ kind: 'text', text: 'Review', style: 'title', lineHeight: odd })).toContain('line-height:1.15');
  });
});
