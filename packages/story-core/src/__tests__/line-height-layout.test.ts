import { describe, expect, it } from 'vitest';
import { loneTextBox } from '../areas/leaf-fit';
import { contentNeeds } from '../areas/needs';
import { huggedHeight, panelPlan, spanGain, type PanelBody } from '../free/panel-size';
import { ESTIMATE_MEASURING, type Measuring } from '../measure';
import { bodyHeight, wrappedBodyLines } from '../text-lines';
import { readableHeight, textFont, twoLineBox } from '../text-styles';
import type { Element, LineHeightKeyword } from '../types';
import { compositeLayout, naturalSize } from '../verbs/children';
import { LABEL_HEIGHT } from '../verbs/card-text';
import { MIN_TEXT, smallestScale } from '../verbs/place-size';
import { perCharMeasurer } from './measurer-helpers';

const m: Measuring = { measurer: perCharMeasurer(0.5), font: 'inter' };
const WORDS = 'Usually within a week of the first call';
/** The box of that text with no keyword: its role floor, today's value. */
const PLAIN_FLOOR_BOX = 80;
/** Sixty characters: two lines at 560 with `m`. */
const LONG = 'Revenue grew in every region we serve, quarter after quarter';

const text = (style: 'title' | 'body' | undefined, words: string, extra: Record<string, unknown> = {}): Element => ({
  id: 'e',
  content: { kind: 'text', text: words, ...(style ? { style } : {}), ...extra } as Element['content'],
});
const twoLine = (style: 'title' | undefined, lineHeight?: LineHeightKeyword): Element => text(style, WORDS, { lines: 2, ...(lineHeight ? { lineHeight } : {}) });

describe('boxes the engine sizes keep the letters (TT P2.4)', () => {
  it('grows the natural box of a two-line title and keeps its width', () => {
    const plain = naturalSize(twoLine('title'), []);
    const loose = naturalSize(twoLine('title', 'loose'), []);
    const oneLine = naturalSize(text('title', WORDS), []);
    expect(plain.height).toBe(oneLine.height * 1.5);
    expect(loose.height).toBeCloseTo((plain.height / 1.5) * twoLineBox('loose'), 9);
    expect(loose.width).toBe(plain.width);
  });

  it('grows the natural box of a two-line text without a style', () => {
    const one = naturalSize(text(undefined, WORDS), []);
    expect(one.height).toBeGreaterThan(0);
    expect(naturalSize(twoLine(undefined, 'tight'), []).height).toBeCloseTo(one.height * twoLineBox('tight'), 9);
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

  it('keeps the floor of a lone two-line text on its letters', () => {
    const area = { x: 0, y: 0, width: 300, height: 900 };
    const words = 'A title of sixty-six letters that cannot fit across a narrow leaf!';
    const boxOf = (lineHeight?: LineHeightKeyword): { height: number; readable: number } => {
      const element = twoLine('title', lineHeight);
      element.content = { ...element.content, text: words } as Element['content'];
      const box = loneTextBox(element, area, 'section', 1);
      return { height: box?.height ?? NaN, readable: readableHeight(element.content, box?.height ?? NaN) };
    };
    expect(words).toHaveLength(66);
    const plain = boxOf();
    expect(plain.height).toBe(PLAIN_FLOOR_BOX);
    expect(plain.readable).toBe(plain.height);
    expect(boxOf('loose').readable).toBeGreaterThanOrEqual(80 - 1e-9);
    expect(boxOf('loose').height).toBeGreaterThan(plain.height);
    expect(boxOf('none').readable).toBeGreaterThanOrEqual(80 - 1e-9);
    expect(boxOf('none').height).toBeLessThan(plain.height);
  });

  it('asks a panel for more height for a body with a larger line height', () => {
    const plan = panelPlan('card', undefined, { width: 400, height: 300 }, { width: 400, height: 300 });
    const body = { text: LONG, box: { x: 0, y: 100, width: 400, height: 20 } };
    const at = (bodies: PanelBody[]): number => huggedHeight(plan, bodies, 400, 1, m);
    const gain = spanGain(100, 120, 300);
    const expected = (lineHeight?: LineHeightKeyword): number => Math.max(300, 300 + (bodyHeight(m, LONG, 400, lineHeight) - 20) / gain);
    expect(at([{ ...body, lineHeight: 'relaxed' }])).toBeCloseTo(expected('relaxed'), 9);
    expect(at([{ ...body, lineHeight: 'relaxed' }])).toBeGreaterThan(at([body]));
    expect(at([body])).toBeCloseTo(expected(), 9);
  });

  it('keeps the legacy title box of an icon-top card', () => {
    const elements: Element[] = [
      { id: 'c', content: { kind: 'card', titleId: 't', variant: 'icon-top' } },
      { id: 't', parentId: 'c', content: { kind: 'text', text: WORDS, style: 'title', lines: 2, lineHeight: 'loose' } },
    ];
    expect(compositeLayout(elements[0], elements).boxes.t.height).toBe(LABEL_HEIGHT * 1.5);
  });

  it('needs of a lone two-line title as high as the box loneTextBox keeps', () => {
    const area = { x: 0, y: 0, width: 300, height: 900 };
    for (const lineHeight of ['loose', 'none'] as const) {
      const element = { ...twoLine('title', lineHeight), id: 'e' };
      const need = contentNeeds({ contents: { leaf: { ids: ['e'] } }, roles: new Map([['leaf', 'section' as const]]), elements: [element], sizes: new Map(), unit: 1 })('leaf', 'height', 300);
      const box = loneTextBox(element, area, 'section', 1)?.height ?? NaN;
      expect(need).toBeCloseTo(box, 9);
    }
    expect(loneTextBox(twoLine('title', 'loose'), { x: 0, y: 0, width: 300, height: 900 }, 'section', 1)?.height).toBeCloseTo(139.13, 2);
    expect(loneTextBox(twoLine('title', 'none'), { x: 0, y: 0, width: 300, height: 900 }, 'section', 1)?.height).toBeCloseTo(69.57, 2);
  });

  it('floors the scale of a two-line text on its letters', () => {
    const size = { width: 800, height: 120 };
    expect(smallestScale(twoLine('title', 'loose'), [], size, 1, ESTIMATE_MEASURING)).toBe(MIN_TEXT / textFont(120, 2, 'loose'));
  });
});
