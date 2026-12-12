import { describe, expect, it } from 'vitest';
import type { Element } from '../types';
import { compositeLayout } from '../verbs/children';
import { drawnAlignOf, firstLine, underIcon } from '../verbs/icon-top-text';

const FONT = 33.28;

function card(lines: { title?: 2; caption?: 2 } = {}, variant: 'icon-top' | 'icon-left' = 'icon-top'): Element[] {
  const text = (id: string, words: string, style: 'title' | 'caption', two?: 2): Element => ({ id, parentId: 'c', content: { kind: 'text', text: words, style, ...(two ? { lines: two } : {}) } });
  return [
    { id: 'c', content: { kind: 'card', variant, width: 268, iconId: 'icon', titleId: 'title', captionId: 'caption' } },
    { id: 'icon', parentId: 'c', content: { kind: 'icon', icon: 'lucide:database' } },
    text('title', 'Connect data', 'title', lines.title),
    text('caption', 'By the new team', 'caption', lines.caption),
  ];
}

const boxesOf = (elements: Element[]) => compositeLayout(elements[0]!, elements).boxes;
const part = (elements: Element[], id: string): Element => elements.find((element) => element.id === id)!;

describe('the words under the icon of a card', () => {
  it('have the first line where one line alone stands, whether the box is for one or two', () => {
    const [one, two] = [card(), card({ title: 2 })];
    const alone = boxesOf(one).title!;
    expect(firstLine(two, part(two, 'title'), boxesOf(two), FONT)).toBeCloseTo(alone.y + alone.height / 2, 1);
    expect(underIcon(one, part(one, 'title'), boxesOf(one))).toBeUndefined();
  });

  it('have the caption at one distance from the label, however the label breaks', () => {
    const [one, two] = [card(), card({ title: 2, caption: 2 })];
    const alone = boxesOf(one).caption!;
    const at = (elements: Element[]): number => firstLine(elements, part(elements, 'caption'), boxesOf(elements), 26)!;
    // The label fits one line of this card.
    expect(at(two)).toBeCloseTo(alone.y + alone.height / 2, 1);
    const long = two.map((element): Element => (element.id === 'title' ? { ...element, content: { kind: 'text', text: 'Connect all of the data', style: 'title', lines: 2 } } : element));
    expect(at(long) - at(two)).toBeCloseTo(FONT * 1.15, 1);
    expect(underIcon(two, part(two, 'caption'), boxesOf(two))?.label).toMatchObject({ text: 'Connect data', width: 1 });
    expect(underIcon(two, part(two, 'caption'), boxesOf(two))?.label?.type).toBeCloseTo(1.28);
  });

  it('stand in the middle of their box beside an icon, and change over without a jump', () => {
    const top = card({ title: 2 });
    const beside = card({ title: 2 }, 'icon-left');
    const title = part(top, 'title');
    expect(underIcon(beside, part(beside, 'title'), boxesOf(beside))).toBeUndefined();
    // In a title band the card has its icon on the left: only the boxes tell.
    expect(underIcon(top, title, boxesOf(beside))).toBeUndefined();
    const [from, to] = [boxesOf(top), boxesOf(beside)];
    const shares = Array.from({ length: 101 }, (_, step) => {
      const mix = (id: string) => ({ ...to[id]!, y: from[id]!.y + ((to[id]!.y - from[id]!.y) * step) / 100, height: from[id]!.height + ((to[id]!.height - from[id]!.height) * step) / 100 });
      return underIcon(top, title, { icon: mix('icon'), title: mix('title') })?.share ?? 0;
    });
    expect(shares[0]).toBe(1);
    expect(shares.at(-1)).toBe(0);
    expect(Math.max(...shares.slice(1).map((share, index) => Math.abs(share - shares[index]!)))).toBeLessThan(0.06);
  });

  it('line up by where the icon stands, whatever the content of the card says', () => {
    for (const elements of [card(), card({}, 'icon-left')]) {
      for (const id of ['title', 'caption']) {
        expect(drawnAlignOf(elements, part(elements, id), boxesOf(card()))).toBe('center');
        expect(drawnAlignOf(elements, part(elements, id), boxesOf(card({}, 'icon-left')))).toBe('left');
      }
    }
    const right = card().map((element): Element => (element.content.kind === 'card' ? { ...element, content: { ...element.content, align: 'right' } } : element));
    expect(drawnAlignOf(right, part(right, 'title'), boxesOf(right))).toBe('right');
  });

  it('are left alone without an icon on screen, and in a card of another kind', () => {
    const elements = card({ title: 2 });
    const { icon: _icon, ...rest } = boxesOf(elements);
    expect(underIcon(elements, part(elements, 'title'), rest)).toBeUndefined();
    expect(firstLine(elements, part(elements, 'icon'), boxesOf(elements), FONT)).toBeUndefined();
  });
});
