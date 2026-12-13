import { describe, expect, it } from 'vitest';
import type { Element, VoiceWord } from '../types';
import { namedItems } from '../voice/item-names';
import { lineWords } from '../voice/word-units';

const text = (id: string, words = id): Element => ({ id, content: { kind: 'text', text: words } });
const icon = (id: string, name: string): Element => ({ id, content: { kind: 'icon', icon: name } });

/** Each word is said at the second that is its place in the line, from 0. `unheard`: words without a time. */
function named(line: string, items: Element[], unheard: number[] = [], elements: Element[] = items): Record<string, number> {
  const words = lineWords(line).flatMap((_, index): VoiceWord[] => (unheard.includes(index) ? [] : [{ index, startSeconds: index, endSeconds: index + 0.5 }]));
  return Object.fromEntries(namedItems(elements, items, line, words));
}

describe('which word names an item', () => {
  it.each([
    ['the same word, whatever its case and marks', 'We ship CHECKOUT, then rest.', 'Checkout', 2],
    ['a plural for the item', 'One category is enough.', 'Categories', 1],
    ['a plural in the line', 'All categories are here.', 'Category', 1],
    ['a plural with "es" in the line', 'Put the boxes down.', 'Box', 2],
    ['a plural with "es" for the item', 'Put the box down.', 'Boxes', 2],
    ['"process" in the plural', 'Our processes are slow.', 'Process', 1],
    ['"processes" in the singular', 'Our process is slow.', 'Processes', 1],
    ['a simple plural', 'One refund is left.', 'Refunds', 1],
    ['two words in a row', 'We look at tax rules now.', 'Tax rules', 3],
    ['two words with a small word between them', 'Read the terms of the service first.', 'Terms service', 2],
    ['a small word in the name only', 'Then payouts bank details.', 'Payouts and bank', 1],
    ['a contraction', "Now it's done.", 'Done', 2],
    ['the word of a name whose number stands elsewhere', 'In 2026 we start.', 'Start 2026', 3],
    ['a name with a number, said as written', 'Then comes phase 2 with more.', 'Phase 2', 2],
    ['the first of two mentions', 'Fraud first, and later fraud again.', 'Fraud', 0],
    ['the first place where all words stand in a row', 'Tax here, and tax rules there.', 'Tax rules', 3],
  ])('%s', (_, line, name, at) => {
    expect(named(line, [text('item', name)])).toEqual({ item: at });
  });

  it.each([
    ['another word', 'We ship refunds.', 'Checkout'],
    ['a longer word that only begins the same', 'We plant trees.', 'Plan'],
    ['a short word that is no plural', 'As it is us.', 'I'],
    ['only small words', 'The end of the day.', 'Of the'],
    ['no title', 'An empty one.', ''],
  ])('not %s', (_, line, name) => {
    expect(named(line, [text('item', name)])).toEqual({});
  });
});

describe('several items in one line', () => {
  it('gives the words of the longer name to it alone', () => {
    const items = [text('photos', 'Photos'), text('google', 'Google Photos')];
    expect(named('Here are Google Photos and then photos.', items)).toEqual({ google: 2, photos: 6 });
    expect(named('Here are Google Photos.', items)).toEqual({ google: 2 });
  });

  it('finds a name by a single word of it', () => {
    expect(named('We bring churn down to three percent.', [text('churn', 'Churn to 3%')])).toEqual({ churn: 2 });
    // Too short to stand for the name.
    expect(named('We ask the new team.', [text('item', 'New hires')])).toEqual({});
  });

  it('does not take a single word that is also in the name of another item', () => {
    const items = [text('web', 'Web platform'), text('mobile', 'Mobile platform')];
    expect(named('The platform and mobile.', items)).toEqual({ mobile: 3 });
    expect(named('One platform for all.', items)).toEqual({});
  });

  it('takes the name of a card from its title', () => {
    const card: Element = { id: 'x1', content: { kind: 'card', titleId: 'x1-title' } };
    expect(named('Then refunds.', [card], [], [card, { ...text('x1-title', 'Refunds'), parentId: 'x1' }])).toEqual({ x1: 1 });
    expect(named('Then x1.', [card], [], [card])).toEqual({});
  });

  it('finds an icon by its id, else by the name of its picture', () => {
    expect(named('Your photo and video library.', [icon('photo', 'lucide:image'), icon('clip', 'lucide:video')])).toEqual({ photo: 1, clip: 3 });
    expect(named('An image of a photo.', [icon('photo', 'lucide:image')])).toEqual({ photo: 4 });
    expect(named('A shopping cart.', [icon('x', 'lucide:shopping-cart')])).toEqual({ x: 1 });
    expect(named('All users.', [icon('people', 'users')])).toEqual({ people: 1 });
  });
});

describe('names that small words are part of', () => {
  it('takes a name of two or three capitals only for a word in capitals', () => {
    const teams = [text('it', 'IT'), text('hr', 'HR'), text('finance', 'Finance')];
    expect(named('It covers HR, finance and the whole of IT.', teams)).toEqual({ hr: 2, finance: 3, it: 8 });
    const places = [text('us', 'US'), text('france', 'France'), text('germany', 'Germany')];
    expect(named('Let us look at France, Germany and then the US.', places)).toEqual({ france: 4, germany: 5, us: 9 });
    expect(named('Now it costs more.', [text('item', 'IT costs')])).toEqual({ item: 2 });
  });

  it.each([
    ['a point after each letter', 'We let us sell in the U.S. now.', 'US', 6],
    ['an ending', "With it we ask IT's team.", 'IT', 4],
    ['a plural', 'No kpi, only new KPIs.', 'KPI', 4],
    ['a longer name in capitals, said in small letters', 'All about saas tools.', 'SAAS', 2],
  ])('knows capitals with %s', (_, line, name, at) => {
    expect(named(line, [text('item', name)])).toEqual({ item: at });
  });

  it('looks for the whole name first, small words included', () => {
    const items = [text('time', 'On time'), text('budget', 'On budget')];
    expect(named('This time we will stay on budget and on time.', items)).toEqual({ budget: 5, time: 8 });
    expect(named('We watch the budget and the time.', items)).toEqual({ budget: 3, time: 6 });
  });
});

describe('numbers in a name', () => {
  it('are the same as a digit and as a word', () => {
    const phases = [1, 2, 3].map((number) => text(`p${number}`, `Phase ${number}`));
    expect(named('We plan phase one, phase two and phase three.', phases)).toEqual({ p1: 2, p2: 4, p3: 7 });
    expect(named('From twenty twenty six on.', [text('year', '2026')])).toEqual({ year: 1 });
    expect(named('We plan phase four.', phases)).toEqual({});
  });
});

describe('when a name is said', () => {
  it('has no time when none of its words was heard, also when it is said again later', () => {
    expect(named('First fraud and then fraud.', [text('fraud')], [1])).toEqual({});
  });

  it('counts from the first word that was heard', () => {
    expect(named('Now the tax rules.', [text('tax', 'Tax rules')], [2])).toEqual({ tax: 3 });
  });
});
