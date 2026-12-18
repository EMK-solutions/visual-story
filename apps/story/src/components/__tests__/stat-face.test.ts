import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { StatContent } from '@visual-flow/story-core';
import { StatFace } from '../StatFace';

const s1: StatContent = { kind: 'stat', value: 400, label: 'for one parcel', prefix: '≈', suffix: ' m', sizedBy: 'box' };

const draw = (content: StatContent, props: { width?: number; height?: number; counted?: number } = {}): string =>
  renderToStaticMarkup(createElement(StatFace, { content, accent: '#2563eb', muted: '#475569', ...props }));

/** The `style` of the first element with `data-text-kind="<kind>"`. */
const styleOf = (html: string, kind: string): string => new RegExp(`data-text-kind="${kind}"[^>]*style="([^"]*)"`).exec(html)?.[1] ?? '';

describe('StatFace', () => {
  it('marks the number with its final words and the label, for the drift check', () => {
    const html = draw(s1, { width: 708, height: 350, counted: 0.5 });
    expect(html.match(/data-text-kind="stat-number"/g)).toHaveLength(1);
    expect(html.match(/data-text-kind="stat-label"/g)).toHaveLength(1);
    expect(html).toContain('data-text="≈400 m"');
    expect(html).toContain('≈200 m');
  });

  it('draws the number and the label by the rows of the text-style table, at scale 1 in its natural box', () => {
    const html = draw(s1, { width: 708, height: 350 });
    const number = styleOf(html, 'stat-number');
    expect(number).toContain('font-size:150px');
    expect(number).toContain('font-weight:750');
    expect(number).toContain('line-height:1;');
    const label = styleOf(html, 'stat-label');
    expect(label).toContain('font-size:56px');
    expect(label).toContain('font-weight:600');
    expect(label).toContain('line-height:1.15');
  });

  it('has no label span without a label on one line', () => {
    const html = draw({ ...s1, label: '' }, { width: 708, height: 268 });
    expect(html).toContain('data-text-kind="stat-number"');
    expect(html).not.toContain('stat-label');
    expect(html.match(/<span/g)).toHaveLength(3);
  });

  it('does not mark a stat of fixed size', () => {
    const { sizedBy: _sizedBy, ...fixed } = s1;
    expect(draw(fixed, { width: 708, height: 350 })).not.toContain('data-text-kind');
  });
});
