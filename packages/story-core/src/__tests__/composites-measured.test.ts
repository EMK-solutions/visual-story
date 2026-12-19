import { describe, expect, it } from 'vitest';
import { ESTIMATE_MEASURING, measuredSize, type Measuring } from '../measure';
import { textFont } from '../text-styles';
import type { Element, ElementState } from '../types';
import { cardElements, listElements } from '../verbs/cards';
import { LABEL_HEIGHT } from '../verbs/card-text';
import { childLayout, compositeLayout, naturalSize, withChildren } from '../verbs/children';
import { perCharMeasurer, recordingMeasurer } from './measurer-helpers';

const m: Measuring = { measurer: perCharMeasurer(0.5), font: 'inter' };
/** Sixty characters. */
const LONG = 'Revenue grew in every region we serve, quarter after quarter';

const styled = (id: string, words: string, style: 'title' | 'caption' | 'body', extra: Partial<Element> = {}, lines?: 2): Element => ({
  id,
  content: { kind: 'text', text: words, style, ...(lines ? { lines } : {}) },
  ...extra,
});

const card = (id: string, parentId: string): Element[] => cardElements({ id, parentId, content: { kind: 'card', icon: 'lucide:star', title: id } });
const GROUP: Element[] = [
  { id: 'g', content: { kind: 'group', titleId: 'g-title', iconId: 'g-icon', layout: 'column' } },
  styled('g-title', 'Team', 'title', { parentId: 'g' }),
  { id: 'g-icon', parentId: 'g', content: { kind: 'icon', icon: 'lucide:users' } },
  ...card('a', 'g'),
  ...card('b', 'g'),
];
const LIST = listElements({ id: 'l', content: { kind: 'list', title: 'Feedback', items: ['Late deliveries', 'Packaging', 'The address asked twice'] } });
const BARE: Element[] = [
  { id: 'bare', content: { kind: 'list', surface: 'none', titleId: 'bare-title' } },
  styled('bare-title', 'Our goals', 'title', { parentId: 'bare' }),
  { id: 'bare-1', parentId: 'bare', content: { kind: 'text', text: 'Fewer late deliveries' } },
  { id: 'bare-2', parentId: 'bare', content: { kind: 'text', text: 'One address form' } },
];
const TEXT_CARD: Element[] = [
  { id: 'tc', content: { kind: 'card', variant: 'text', titleId: 'tc-title', captionId: 'tc-caption' } },
  styled('tc-title', 'Revenue grew', 'title', { parentId: 'tc' }),
  styled('tc-caption', 'Over the whole year', 'caption', { parentId: 'tc' }),
];
const at = (id: string, width: number, height: number): Record<string, ElementState> => ({ [id]: { x: 100, y: 50, width, height, opacity: 1 } });

/** The boxes as the layout returns them (the boxes of cards carry their opacity too). */
type Boxes = Record<string, Record<string, number>>;

/** The estimate's numbers before P5, computed on `fe73d09` (the base of the branch). */
const BEFORE_P5: ReadonlyArray<[string, Element[], { width: number; height: number }, Boxes]> = [
  [
    'a group with a title, an icon and two cards',
    GROUP,
    { width: 496, height: 448 },
    {
      'g-icon': { x: 138.5, y: 32, width: 64, height: 64 },
      'g-title': { x: 218.5, y: 28, width: 139, height: 72 },
      a: { x: 28, y: 120, width: 440, height: 140, opacity: 1 },
      b: { x: 28, y: 280, width: 440, height: 140, opacity: 1 },
    },
  ],
  [
    'a list of three title rows',
    LIST,
    { width: 616, height: 362 },
    {
      'l-title': { x: 28, y: 28, width: 560, height: 72 },
      'l-1': { x: 28, y: 114, width: 560, height: 64 },
      'l-2': { x: 28, y: 192, width: 560, height: 64 },
      'l-3': { x: 28, y: 270, width: 560, height: 64 },
    },
  ],
  [
    'a bare list',
    BARE,
    { width: 360, height: 172 },
    {
      'bare-title': { x: 0, y: 0, width: 194, height: 64 },
      'bare-1': { x: 36, y: 72, width: 324, height: 46 },
      'bare-2': { x: 36, y: 126, width: 262, height: 46 },
    },
  ],
  [
    'a text card with a caption',
    TEXT_CARD,
    { width: 297, height: 140 },
    {
      'tc-title': { x: 0, width: 271, y: 23, height: 64 },
      'tc-caption': { x: 0, width: 297, y: 67, height: 50 },
    },
  ],
];

describe('composites: the estimate is unchanged', () => {
  it.each(BEFORE_P5)('%s', (_, elements, size, boxes) => {
    const [parent] = elements as [Element];
    expect(naturalSize(parent, elements)).toEqual(size);
    expect(compositeLayout(parent, elements)).toEqual({ size, boxes });
    expect(naturalSize(parent, elements, ESTIMATE_MEASURING)).toEqual(naturalSize(parent, elements));
    expect(compositeLayout(parent, elements, undefined, ESTIMATE_MEASURING)).toEqual(compositeLayout(parent, elements));
    expect(childLayout(parent, elements, undefined, undefined, ESTIMATE_MEASURING)).toEqual(childLayout(parent, elements));
    const states = at(parent.id, 600, 400);
    expect(withChildren(elements, states, undefined, undefined, undefined, ESTIMATE_MEASURING)).toEqual(withChildren(elements, states));
  });
});

describe('styled texts: natural size', () => {
  it('keeps the fixed sizes under the estimate', () => {
    expect(naturalSize(styled('t', 'Short', 'title'), [])).toEqual({ width: 560, height: 64 });
    expect(naturalSize(styled('t', LONG, 'title'), [])).toEqual({ width: 560, height: 64 });
    expect(naturalSize(styled('t', LONG, 'title', {}, 2), [])).toEqual({ width: 560, height: 96 });
    expect(naturalSize(styled('t', LONG, 'caption'), [])).toEqual({ width: 560, height: 50 });
    expect(naturalSize(styled('t', LONG, 'body'), [])).toEqual({ width: 560, height: 120 });
  });

  it('is never narrower than 560 with a real measurer', () => {
    expect(naturalSize(styled('t', 'Short', 'title'), [], m)).toEqual({ width: 560, height: 64 });
  });

  it('is as wide as the words of a long title, with room', () => {
    expect(LONG).toHaveLength(60);
    const width = Math.ceil(60 * 0.5 * textFont(64) + 0.4 * 64);
    expect(width).toBe(1024);
    expect(naturalSize(styled('t', LONG, 'title'), [], m)).toEqual({ width, height: 64 });
  });

  it('measures the wider of two lines', () => {
    const two = measuredSize(m, LONG, 'title', 64, 2);
    expect(naturalSize(styled('t', LONG, 'title', {}, 2), [], m)).toEqual({ width: Math.max(560, two.width), height: 96 });
  });

  it('measures a caption in its box of 50', () => {
    expect(naturalSize(styled('t', LONG, 'caption'), [], m)).toEqual({ width: Math.ceil(60 * 0.5 * textFont(50) + 0.4 * 50), height: 50 });
  });

  it('gives a body its wrapped height with a real measurer, 120 with the estimate', () => {
    expect(naturalSize(styled('t', LONG, 'body'), [], m)).toEqual({ width: 560, height: 81 });
    expect(naturalSize(styled('t', LONG, 'body'), [])).toEqual({ width: 560, height: 120 });
  });
});

describe('composites measured with the measurer', () => {
  it('widens a list for a long row', () => {
    const list = listElements({ id: 'l', content: { kind: 'list', title: 'Feedback', items: [LONG, 'Packaging'] } });
    const [parent] = list as [Element];
    const row = list.find(({ id }) => id === 'l-1') as Element;
    const padding = naturalSize(parent, list).width - 560;
    expect(naturalSize(parent, list, m).width).toBeGreaterThan(naturalSize(parent, list).width);
    expect(naturalSize(parent, list, m).width).toBe(naturalSize(row, list, m).width + padding);
  });

  it('sizes the title of a group with an icon by its measured words', () => {
    const [group] = GROUP as [Element];
    const measured = compositeLayout(group, GROUP, undefined, m).boxes['g-title'];
    expect(measured?.width).toBe(measuredSize(m, 'Team', 'title', 72).width);
    expect(measured?.width).not.toBe(compositeLayout(group, GROUP).boxes['g-title']?.width);
  });

  it('sizes the label of a text card by its measured words', () => {
    const [textCard] = TEXT_CARD as [Element];
    expect(compositeLayout(textCard, TEXT_CARD, undefined, m).boxes['tc-title']?.width).toBe(measuredSize(m, 'Revenue grew', 'title', LABEL_HEIGHT).width);
  });

  it('keeps a fixed card inside a list, and widens the list for a long title row', () => {
    const items = (row: string) => listElements({ id: 'l', content: { kind: 'list', items: [{ icon: 'lucide:star', title: 'Card' }, row] } });
    const short = items('Short');
    const cardOf = (elements: Element[]) => elements.find(({ id }) => id === 'l-1') as Element;
    expect(cardOf(short).content).toMatchObject({ kind: 'card', iconId: 'l-1-icon' });
    expect(childLayout(cardOf(short), short, undefined, undefined, m)).toEqual(childLayout(cardOf(short), short));
    const long = items(LONG);
    const [list] = long as [Element];
    expect(compositeLayout(list, long, undefined, m).boxes).not.toEqual(compositeLayout(list, long).boxes);
  });

  it('passes the measuring down to the texts a group holds', () => {
    const recording = recordingMeasurer();
    const group: Element = { id: 'g', content: { kind: 'group', layout: 'column' } };
    const elements = [group, styled('t', 'Revenue', 'title', { parentId: 'g' })];
    naturalSize(group, elements, { measurer: recording.measurer, font: 'inter' });
    expect(recording.styles.map(({ kind }) => kind)).toContain('title');
  });

  it('measures a bold row of a bare list at its weight', () => {
    // A real-like measurer: the words widen with the weight the font draws.
    const weighted: Measuring = {
      measurer: { id: 'weighted', lineWidth: (text, style) => Math.ceil(text.length * 0.5 * style.size * (style.weight / 600) + style.room), wrap: m.measurer.wrap },
      font: 'inter',
    };
    const row = (weight: 'regular' | 'bold'): Element[] => [
      { id: 'bare', content: { kind: 'list', surface: 'none' } },
      { id: 'bare-1', parentId: 'bare', content: { kind: 'text', text: 'Fewer late deliveries' }, look: { weight } },
    ];
    const widthAt = (weight: 'regular' | 'bold'): number => {
      const elements = row(weight);
      return compositeLayout(elements[0] as Element, elements, undefined, weighted).boxes['bare-1']?.width ?? 0;
    };
    expect(widthAt('bold')).toBeGreaterThan(widthAt('regular'));
  });
});
