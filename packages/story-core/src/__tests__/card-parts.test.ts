import { describe, expect, it } from 'vitest';
import type { Element } from '../types';
import { expandCards, type InlineCardContent, type ScriptElement } from '../verbs/cards';
import { compositeLayout } from '../verbs/children';
import { boxOf, compile, specsOf } from './place-helpers';

const card = (content: Omit<InlineCardContent, 'kind'>): ScriptElement => ({ id: 'c', content: { kind: 'card', ...content } });
function layoutOf(element: ScriptElement) {
  const elements = expandCards([element]);
  return compositeLayout(elements[0] as Element, elements);
}
const middle = (box: { y: number; height: number } | undefined): number => (box ? box.y + box.height / 2 : Number.NaN);

describe('a caption of a card', () => {
  it('is a part of its own, under the title', () => {
    expect(expandCards([card({ icon: 'lucide:user', title: 'Maria', caption: 'Head of People' })])).toEqual([
      { id: 'c', content: { kind: 'card', iconId: 'c-icon', titleId: 'c-title', captionId: 'c-caption' } },
      expect.objectContaining({ id: 'c-icon' }),
      expect.objectContaining({ id: 'c-title' }),
      { id: 'c-caption', parentId: 'c', content: { kind: 'text', text: 'Head of People', tone: 'dark', style: 'caption' } },
    ]);
    expect(() => expandCards([card({ title: 'Maria', caption: 'a', body: 'b' })])).toThrow('"c": a card has a "caption" or a "body", not both');
  });

  it.each<[string, Omit<InlineCardContent, 'kind'>, number]>([
    ['with an icon', { icon: 'lucide:user', title: 'Maria' }, 140],
    ['without an icon', { title: 'Maria' }, 140],
    ['with a label of two lines', { icon: 'lucide:user', title: 'Maria', titleLines: 2 }, 200],
  ])('stands with the label in the middle of a one-row card %s', (_name, content, height) => {
    const { size, boxes } = layoutOf(card({ ...content, caption: 'Head of People' }));
    expect(size.height).toBe(height);
    const [title, caption] = [boxes['c-title']!, boxes['c-caption']!];
    expect(caption.height).toBe(50);
    expect([caption.x, caption.width]).toEqual([title.x, title.width]);
    expect((title.y + caption.y + caption.height) / 2).toBeCloseTo(height / 2);
  });

  it('stands under the label of a card with its icon on top', () => {
    const top = { icon: 'lucide:user', title: 'Maria', variant: 'icon-top', caption: 'Head of People' } as const;
    const one = layoutOf(card(top));
    expect([one.size.height, middle(one.boxes['c-caption'])]).toEqual([323, 245]);
    expect(layoutOf(card({ ...top, titleLines: 2 })).size.height).toBe(387);
    // A label that takes two lines in another picture has one here. Its box starts at the same place, and that of the caption is under two lines: the player draws both as the browser breaks the label.
    const short = layoutOf(card({ ...top, titleLines: 2, height: 323 }));
    expect([short.size.height, short.boxes['c-title']!.y, middle(short.boxes['c-caption'])]).toEqual([323, one.boxes['c-title']!.y, 245 + 38.272]);
  });

  it('is never smaller than 20 px', () => {
    const { c } = specsOf([card({ icon: 'lucide:user', title: 'Maria', caption: 'Head of People' })]);
    expect(c!.min).toBeCloseTo(20 / 26);
  });
});

describe('words without a card', () => {
  const words = (caption?: string, height?: number): Element[] => [
    { id: 'c', content: { kind: 'card', variant: 'text', surface: 'none', align: 'center', titleId: 'c-title', ...(caption ? { captionId: 'c-caption' } : {}), ...(height ? { height } : {}) } },
    { id: 'c-title', parentId: 'c', content: { kind: 'text', text: 'Basic' } },
    ...(caption ? [{ id: 'c-caption', parentId: 'c', content: { kind: 'text', text: caption, style: 'caption' } } satisfies Element] : []),
  ];

  it('are as large as a loose text until they have a caption, or room for one', () => {
    const loose = specsOf([{ id: 'c', content: { kind: 'text', text: 'Basic' } }]).c!;
    const { name: _name, ...plain } = specsOf(words()).c!;
    expect(plain).toEqual({ size: loose.size, min: loose.min, font: loose.font, isOpen: true, isText: true });
    const [captioned, beside] = [compositeLayout(words('5 dollars')[0]!, words('5 dollars')), compositeLayout(words(undefined, 140)[0]!, words(undefined, 140))];
    expect([captioned.size.height, beside.size.height]).toEqual([140, 140]);
    expect(beside.boxes['c-title']).toMatchObject({ y: captioned.boxes['c-title']!.y, height: 64 });
  });
});

describe('a flag a card gets later', () => {
  it('waits without taking room, as a caption does', () => {
    const flagged: ScriptElement[] = ['a', 'b'].map((id) => ({ id, content: { kind: 'card', icon: 'lucide:box', title: id, flag: 'Late' } }));
    const plain: ScriptElement[] = ['a', 'b'].map((id) => ({ id, content: { kind: 'card', icon: 'lucide:box', title: id } }));
    const body = { layout: 'row' as const, items: ['a', 'b'] };
    const later = compile(flagged, [{ verb: 'place', picture: { body }, lines: ['x', 'y'] }, { verb: 'place', picture: { body: { ...body, inside: { a: ['a-flag'], b: ['b-flag'] } } }, lines: ['x', 'y'] }]);
    const never = compile(plain, [{ verb: 'place', picture: { body }, lines: ['x', 'y'] }]);
    for (const id of never.visible(1)) expect(boxOf(later.world(1)[id]), id).toEqual(boxOf(never.world(1)[id]));
    expect([1, -2, -1].map((index) => later.visible(index).filter((id) => id.endsWith('-flag')))).toEqual([[], ['a-flag'], ['a-flag', 'b-flag']]);
    expect(later.world(-1).a!.width / later.world(-1).a!.height).toBeGreaterThan(later.world(1).a!.width / later.world(1).a!.height);
  });
});
