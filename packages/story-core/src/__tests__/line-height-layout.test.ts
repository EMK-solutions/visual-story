import { describe, expect, it } from 'vitest';
import { loneTextBox } from '../areas/leaf-fit';
import { huggedHeight, panelPlan, type PanelBody } from '../free/panel-size';
import { ESTIMATE_MEASURING, type Measuring } from '../measure';
import { wrappedBodyLines } from '../text-lines';
import { textFont, twoLineBox } from '../text-styles';
import type { Element, LineHeightKeyword } from '../types';
import { compositeLayout, naturalSize } from '../verbs/children';
import { MIN_TEXT, smallestScale } from '../verbs/place-size';
import { perCharMeasurer } from './measurer-helpers';

const m: Measuring = { measurer: perCharMeasurer(0.5), font: 'inter' };
const WORDS = 'Usually within a week of the first call';
/** Sixty characters: two lines at 560 with `m`. */
const LONG = 'Revenue grew in every region we serve, quarter after quarter';

const text = (style: 'title' | 'statement' | 'body', words: string, extra: Record<string, unknown> = {}): Element => ({
  id: 'e',
  content: { kind: 'text', text: words, style, ...extra } as Element['content'],
});
const twoLine = (style: 'title' | 'statement', lineHeight?: LineHeightKeyword): Element => text(style, WORDS, { lines: 2, ...(lineHeight ? { lineHeight } : {}) });

describe('boxes the engine sizes keep the letters (TT P2.4)', () => {
  it('grows the natural box of a two-line title and keeps its width', () => {
    const plain = naturalSize(twoLine('title'), []);
    const loose = naturalSize(twoLine('title', 'loose'), []);
    const oneLine = naturalSize(text('title', WORDS), []);
    expect(plain.height).toBe(oneLine.height * 1.5);
    expect(loose.height).toBeCloseTo((plain.height / 1.5) * twoLineBox('loose'), 9);
    expect(loose.width).toBe(plain.width);
  });

  it('grows the natural box of a two-line statement', () => {
    const one = naturalSize(text('statement', WORDS), []);
    expect(naturalSize(twoLine('statement', 'tight'), []).height).toBeCloseTo(naturalSize(twoLine('statement'), []).height / 1.5 * twoLineBox('tight'), 9);
    expect(one.height).toBeGreaterThan(0);
  });

  it('gives a body its wrapped lines times its line', () => {
    const plain = naturalSize(text('body', LONG), [], m);
    const relaxed = naturalSize(text('body', LONG, { lineHeight: 'relaxed' }), [], m);
    const lines = wrappedBodyLines(m, LONG, 560);
    expect(plain.height).toBe(lines * 40.5);
    expect(relaxed.height).toBe(lines * 48.75);
  });

  it('grows the title box of a card', () => {
    const title = (lineHeight?: LineHeightKeyword): Element[] => [
      { id: 'c', content: { kind: 'card', titleId: 't', variant: 'icon-left' } },
      { id: 't', parentId: 'c', content: { kind: 'text', text: WORDS, style: 'title', lines: 2, ...(lineHeight ? { lineHeight } : {}) } },
    ];
    const heightOf = (elements: Element[]): number => compositeLayout(elements[0], elements).boxes.t.height;
    expect(heightOf(title('loose'))).toBeCloseTo((heightOf(title()) / 1.5) * twoLineBox('loose'), 9);
  });

  it('grows the box of a lone two-line title in a leaf, and the body line of a lone body', () => {
    const area = { x: 0, y: 0, width: 1600, height: 900 };
    const plain = loneTextBox(twoLine('title'), area, 'section', 1)?.height ?? NaN;
    const loose = loneTextBox(twoLine('title', 'loose'), area, 'section', 1)?.height ?? NaN;
    expect(loose / plain).toBeCloseTo(twoLineBox('loose') / 1.5, 9);
    const lines = wrappedBodyLines(m, LONG, area.width);
    expect(loneTextBox(text('body', LONG, { lineHeight: 'relaxed' }), area, 'main', 1, 1, false, m)?.height).toBe(lines * 48.75);
  });

  it('asks a panel for more height for a body with a larger line height', () => {
    const plan = panelPlan('card', undefined, { width: 400, height: 300 }, { width: 400, height: 300 });
    const body = { text: LONG, box: { x: 0, y: 100, width: 400, height: 20 } };
    const at = (bodies: PanelBody[]): number => huggedHeight(plan, bodies, 400, 1, m);
    const withRelaxed = at([{ ...body, lineHeight: 'relaxed' }]);
    expect(withRelaxed).toBeGreaterThan(at([body]));
    expect(at([body])).toBe(at([{ ...body }]));
  });

  it('floors the scale of a two-line text on its letters', () => {
    const size = { width: 800, height: 120 };
    expect(smallestScale(twoLine('title', 'loose'), [], size, 1, ESTIMATE_MEASURING)).toBe(MIN_TEXT / textFont(120, 2, 'loose'));
  });
});
