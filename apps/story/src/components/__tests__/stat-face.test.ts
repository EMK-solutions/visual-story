import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { wrapText } from '@visual-flow/story-core';
import type { MeasureStyle, Measuring, StatContent } from '@visual-flow/story-core';
import { StageMeasuringProvider } from '../stage-measuring';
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

  it('fits its type with the measuring of the stage', () => {
    const half = (text: string, style: MeasureStyle): number => text.length * 0.5 * style.size;
    const measuring: Measuring = {
      font: 'inter',
      measurer: { id: 'half', lineWidth: (text, style) => Math.ceil(half(text, style) + style.room), wrap: (text, style, maxWidth, maxLines) => wrapText(text, style, maxWidth, (line) => half(line, style), maxLines) },
    };
    const face = createElement(StatFace, { content: s1, accent: '#2563eb', muted: '#475569', width: 281, height: 350 });
    const measured = renderToStaticMarkup(createElement(StageMeasuringProvider, { measuring, children: face }));
    expect(styleOf(measured, 'stat-number')).toContain('font-size:75px');
    expect(styleOf(draw(s1, { width: 281, height: 350 }), 'stat-number')).toContain(`font-size:${150 * (281 / 708)}px`);
  });
});

describe('letters the author changed on a stat', () => {
  const drawn = (byHand?: ComponentProps<typeof StatFace>['byHand']) => renderToStaticMarkup(createElement(StatFace, { content: s1, accent: '#2563eb', muted: '#475569', width: 708, height: 350, byHand }));

  it('are the ones of the number or of the label alone', () => {
    const html = drawn({ number: { weight: 'regular', color: '#d97706' }, label: { italic: true, color: '#059669' } });
    expect(styleOf(html, 'stat-number')).toContain('font-weight:450');
    expect(html).toContain('color:#d97706');
    expect(html).not.toContain('#2563eb');
    const label = styleOf(html, 'stat-label');
    expect(label).toContain('font-style:italic');
    expect(label).toContain('color:#059669');
    expect(label).toContain('font-weight:600');
  });

  it('have a size of their own, and a label too wide for the box breaks', () => {
    const fontOf = (html: string, kind: string) => Number(/font-size:([\d.]+)px/.exec(styleOf(html, kind))?.[1]);
    const html = drawn({ number: { scale: 1.5 }, label: { scale: 0.5 } });
    expect(fontOf(html, 'stat-number')).toBeCloseTo(fontOf(drawn(), 'stat-number') * 1.5);
    expect(fontOf(html, 'stat-label')).toBeCloseTo(fontOf(drawn(), 'stat-label') * 0.5);
    expect(drawn({ label: { scale: 6 } })).toContain('white-space:pre');
  });

  it('without a change are drawn as before', () => {
    expect(drawn({ number: {}, label: {} })).toBe(drawn());
  });
});
