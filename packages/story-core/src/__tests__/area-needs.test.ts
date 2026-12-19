import { describe, expect, it } from 'vitest';
import { contentNeeds, type NeedsInput } from '../areas/needs';
import type { AreaContents, AreaRole } from '../areas/types';
import type { Element } from '../types';
import { naturalSize, textSize, textWidth } from '../verbs/children';
import { LABEL_HEIGHT } from '../verbs/card-text';

const TITLE = 'Quarterly review';
const text = (id: string, words: string, lines?: 2): Element => ({ id, content: { kind: 'text', text: words, ...(lines ? { lines } : {}) } });
const elements: Element[] = [
  text('title', TITLE),
  text('left', 'Revenue'),
  text('right', 'Margin'),
  text('long', 'A title long enough for two lines', 2),
  { id: 'panel', content: { kind: 'plate' } },
  { id: 'sketch', content: { kind: 'drawing', width: 300, height: 120, parts: [] } },
  { id: 'star', content: { kind: 'icon', icon: 'lucide:star' } },
];

const roles = new Map<string, AreaRole>([
  ['header', 'header'],
  ['footer', 'footer'],
  ['main', 'main'],
]);

const needsOf = (contents: Record<string, AreaContents>, extra: Partial<NeedsInput> = {}) => contentNeeds({ contents, roles, elements, sizes: new Map(), unit: 1, ...extra });

describe('contentNeeds: texts by role', () => {
  it('gives a one-line text in a header a line 110 high and its width', () => {
    const needs = needsOf({ header: { ids: ['title'] } });
    expect(needs('header', 'height')).toBe(110);
    expect(needs('header', 'width')).toBe(textWidth(TITLE, 110));
  });

  it('scales by the unit', () => {
    const needs = needsOf({ header: { ids: ['title'] } }, { unit: 0.5 });
    expect(needs('header', 'height')).toBe(55);
    expect(needs('header', 'width')).toBe(textWidth(TITLE, 110) / 2);
  });

  it('gives a text in a footer the footer line height', () => {
    expect(needsOf({ footer: { ids: ['title'] } })('footer', 'height')).toBe(LABEL_HEIGHT);
  });

  it('measures a two-line text with textSize', () => {
    const size = textSize('A title long enough for two lines', 110, 2);
    const needs = needsOf({ header: { ids: ['long'] } });
    expect(needs('header', 'width')).toBe(size.width);
    expect(needs('header', 'height')).toBe(size.height);
  });

  it('shrinks one text that is wider than the leaf, down to its role\'s floor (TM P6.4)', () => {
    const width = textWidth(TITLE, 110);
    // Before TM P6.4: 55 (half the line, below the floor). The lead approved the floor of answer A.
    expect(needsOf({ header: { ids: ['title'] } })('header', 'height', width / 2)).toBe(80);
  });
});

describe('contentNeeds: arrangements', () => {
  const left = textWidth('Revenue', 110);
  const right = textWidth('Margin', 110);

  it('sums the widths and gaps of a row and shrinks its height when the leaf is narrower', () => {
    const needs = needsOf({ header: { arrange: 'row', ids: ['left', 'right'], gap: 20 } });
    expect(needs('header', 'width')).toBe(left + right + 20);
    expect(needs('header', 'height', left + right + 20 + 1000)).toBe(110);
    expect(needs('header', 'height', (left + right) / 2 + 20)).toBeCloseTo(55, 6);
  });

  it('measures more ids without arrange as a row across and a column down', () => {
    const needs = needsOf({ header: { ids: ['left', 'right'] } });
    expect(needs('header', 'height')).toBe(110);
    expect(needs('header', 'width')).toBe(Math.max(left, right));
  });

  it('sums the heights and gaps of a column', () => {
    const needs = needsOf({ header: { arrange: 'column', ids: ['left', 'right'] } });
    expect(needs('header', 'width')).toBe(Math.max(left, right));
    expect(needs('header', 'height')).toBe(110 + 110 + 40);
    expect(needs('header', 'height', left / 2)).toBeCloseTo(55 + 110 * Math.min(1, left / 2 / right) + 40, 6);
  });

  it('measures a grid by its largest element', () => {
    const needs = needsOf({ main: { arrange: 'grid', ids: ['left', 'right', 'title'], columns: 2 } });
    const widest = Math.max(left, right, textWidth(TITLE, 110));
    expect(needs('main', 'width')).toBe(2 * widest + 40);
    expect(needs('main', 'height')).toBe(2 * 110 + 40);
    expect(needs('main', 'height', widest + 40)).toBeCloseTo(2 * 110 * 0.5 + 40, 6);
  });

  it('adds the offsets of a stack', () => {
    const needs = needsOf({ main: { arrange: 'stack', ids: ['left', 'right'], offset: 30 } });
    expect(needs('main', 'width')).toBe(Math.max(left, right) + 30);
    expect(needs('main', 'height')).toBe(110 + 30);
  });
});

describe('contentNeeds: other elements', () => {
  it('uses the size of a panel from sizes', () => {
    const needs = needsOf({ main: { ids: ['panel'] } }, { sizes: new Map([['panel', { width: 600, height: 240 }]]) });
    expect(needs('main', 'width')).toBe(600);
    expect(needs('main', 'height')).toBe(240);
  });

  it('uses the size of a drawing', () => {
    const needs = needsOf({ main: { ids: ['sketch'] } });
    expect(needs('main', 'width')).toBe(300);
    expect(needs('main', 'height')).toBe(120);
  });

  it('uses the natural size of anything else', () => {
    const star = elements.find((element) => element.id === 'star') as Element;
    expect(needsOf({ main: { ids: ['star'] } })('main', 'height')).toBe(naturalSize(star, elements).height);
  });

  it('caps an element at one line in a header or footer, keeping its shape; not in main', () => {
    const star = elements.find((element) => element.id === 'star') as Element;
    const own = naturalSize(star, elements);
    expect(own.height).toBeGreaterThan(110);
    const header = needsOf({ header: { ids: ['star'] } });
    expect(header('header', 'height')).toBe(110);
    expect(header('header', 'width')).toBeCloseTo((own.width * 110) / own.height, 6);
    expect(needsOf({ footer: { ids: ['star'] } })('footer', 'height')).toBe(LABEL_HEIGHT);
    expect(needsOf({ header: { ids: ['sketch'] } })('header', 'height')).toBe(110);
    expect(needsOf({ main: { ids: ['star'] } })('main', 'height')).toBe(own.height);
  });

  it('keeps the two lines of a two-line text in a header', () => {
    expect(needsOf({ header: { ids: ['long'] } })('header', 'height')).toBe(textSize('A title long enough for two lines', 110, 2).height);
  });

  it('says nothing for slots, free boxes and a leaf without contents', () => {
    const needs = needsOf({ main: { arrange: 'slots', ids: ['star'] }, header: { free: { title: { x: 0, y: 0, width: 1, height: 1 } } } });
    expect(needs('main', 'height')).toBeUndefined();
    expect(needs('header', 'height')).toBeUndefined();
    expect(needs('footer', 'height')).toBeUndefined();
  });
});
