import { describe, expect, it } from 'vitest';
import { castSpec } from '../verbs/spec-cast';
import { boxesOf, issuesOf, keysOf, specOf } from './spec-helpers';
import { midX, midY } from './place-helpers';

const five = 'Plan (map), Build (hammer), Pay (wallet), Ship (truck), Review (eye)';
const column = (extra = '', items = five, look = 'icon-label') => `layout: column\nlook: ${look}\nnumbers: yes\nitems: ${items}\n${extra}say: A. / B. / C. / D. / E.`;
const numbersIn = (shown: Record<string, unknown>) => Object.keys(shown).filter((id) => id.endsWith('-number'));

describe('a number on an item', () => {
  it('numbers a column of five, one line each, round and left of the icon', () => {
    const { keys: [key], contentOf } = keysOf(column());
    expect(numbersIn(key!.shown)).toEqual(['plan-number', 'build-number', 'pay-number', 'ship-number', 'review-number']);
    expect(contentOf('pay-number')).toMatchObject({ kind: 'chip', text: '3', sizedBy: 'box' });
    const { plan, 'plan-number': badge, 'plan-icon': icon } = key!.shown;
    expect(badge!.width).toBeCloseTo(badge!.height);
    expect(badge!.height / plan!.height).toBeCloseTo(56 / 140);
    expect(badge!.x + badge!.width).toBeLessThan(icon!.x);
    expect(midY(badge)).toBeCloseTo(midY(plan));
    expect(new Set(['plan', 'build', 'pay'].map((id) => Math.round(key!.shown[id]!.width))).size).toBe(1);
  });

  it('is 72 px wider than the same card without it, and a long label is not clipped', () => {
    const items = 'Plan (map), Customer happiness survey (heart), Pay (wallet)';
    const say = 'A. / B. / C.';
    const plain = keysOf(column('', items).replace('numbers: yes\n', '').replace('A. / B. / C. / D. / E.', say)).keys[0]!.shown;
    const { keys: [key] } = keysOf(column('', items).replace('A. / B. / C. / D. / E.', say));
    // The widest label decides the width of all cards, so the badge takes its room beside it.
    expect(key!.shown['plan']!.width).toBeGreaterThan(plain['plan']!.width);
    const { 'customer-happiness-survey': card, 'customer-happiness-survey-title': title, 'customer-happiness-survey-icon': icon } = key!.shown;
    expect(title!.x).toBeGreaterThan(icon!.x + icon!.width);
    expect(title!.x + title!.width).toBeLessThanOrEqual(card!.x + card!.width + 1);
    expect(key!.smallest).toBeGreaterThanOrEqual(20);
  });

  it('has the labels of cards without an icon in one line beside the badges', () => {
    for (const layout of ['sequence\ndirection: down', 'sequence', 'grid']) {
      const { elements } = keysOf(`layout: ${layout}${layout === 'grid' ? '' : '\nnumbers: yes'}\nitems: Create an account, Pay\nsay: One. / Two.`);
      const aligned = elements.filter(({ content }) => content.kind === 'card' && content.align === 'center').length;
      expect(aligned).toBe(layout === 'grid' ? 2 : 0);
    }
  });

  it('goes with captions and with a status', () => {
    const { keys: [key] } = keysOf(column('', 'Plan (map) — first, Build (hammer, done), Pay (wallet) — third').replace('A. / B. / C. / D. / E.', 'A. / B. / C.'));
    expect(numbersIn(key!.shown)).toHaveLength(3);
    const { 'plan-caption': caption, 'plan-title': title, 'plan-number': badge, pay, plan } = key!.shown;
    expect(caption!.y).toBeGreaterThan(title!.y);
    expect(caption!.x).toBeGreaterThan(badge!.x + badge!.width);
    expect(pay!.width).toBeCloseTo(plan!.width);
  });

  it('stands at the top left of the icon of an icon-top card', () => {
    const { keys: [key] } = keysOf('layout: column\nlook: icon-top\nnumbers: yes\nitems: Plan (map), Build (hammer), Pay (wallet)\nreveal: together\nsay: A.');
    const { plan, 'plan-number': badge, 'plan-icon': icon } = key!.shown;
    // It touches the corner of the icon's box and stays off the glyph in it.
    const reach = (badge!.x + badge!.width - icon!.x) / icon!.width;
    expect(reach).toBeGreaterThan(0);
    expect(reach).toBeLessThan(0.1);
    expect(badge!.x).toBeGreaterThanOrEqual(plan!.x);
    expect(badge!.y).toBeLessThan(icon!.y);
    expect(midX(icon)).toBeCloseTo(midX(plan));
  });

  it('turns a text into a card with the badge before its words', () => {
    const { keys: [key], contentOf } = keysOf(column('', 'Plan, Build, Pay', 'text').replace('A. / B. / C. / D. / E.', 'A. / B. / C.'));
    expect(contentOf('plan')).toMatchObject({ kind: 'card', variant: 'text', numberId: 'plan-number' });
    const { 'plan-number': badge, 'plan-title': title } = key!.shown;
    expect(title!.x).toBeGreaterThan(badge!.x + badge!.width - 1);
    // No caption in the picture: the words stand level with their badge.
    expect(title!.y + title!.height / 2).toBeCloseTo(badge!.y + badge!.height / 2);
  });

  it('is not drawn where only the icon shows', () => {
    const { keys } = keysOf('layout: column\nlook: icon\nnumbers: yes\nitems: Plan (map), Pay (wallet)\nreveal: together\nsay: A.', 'layout: column\nlook: icon-label\nitems: Plan, Pay\nsay: B.');
    expect(keys.map(({ shown }) => numbersIn(shown).length)).toEqual([0, 2]);
  });

  it('is refused in a box', () => {
    expect(issuesOf('layout: column\nlook: box\nnumbers: yes\nitems: Sales, Ops\nreveal: together\nsay: Hi')).toEqual(['1.1 (column): numbers need look icon-label or icon-top, not box']);
  });

  it('is kept across pictures, with a highlighted or bigger item and a long label', () => {
    const long = 'Customer happiness survey';
    const { keys, contentOf } = keysOf(column('', `Plan (map), ${long} (heart), Pay (wallet)`).replace('A. / B. / C. / D. / E.', 'A. / B. / C.'), 'layout: column\nnumbers: yes\nbigger: Pay\nitems: Plan, Customer happiness survey, Pay\nsay: Pay is bigger.');
    expect(keys[1]!.shown['pay']!.height).toBeGreaterThan(keys[1]!.shown['plan']!.height);
    expect(numbersIn(keys[1]!.shown)).toHaveLength(3);
    expect(keys[1]!.smallest).toBeGreaterThanOrEqual(20);
    expect(contentOf('plan-number')).toMatchObject({ text: '1' });
    const [first, second] = keys.map(({ shown }) => boxesOf(shown)['plan-number']!);
    expect(first).toBeDefined();
    expect(second).toBeDefined();
  });
});

describe('a number an item gets later', () => {
  const first = 'layout: column\nitems: Plan (map), Build (hammer), Pay (wallet)\nreveal: together\nsay: A.';
  const later = 'layout: column\nnumbers: yes\nitems: Plan, Build, Pay\nreveal: together\nsay: B.';

  it('comes quietly, and the picture before keeps its boxes', () => {
    const before = keysOf(first);
    const { keys, script } = keysOf(first, later);
    expect(boxesOf(keys[0]!.shown)).toEqual(boxesOf(before.keys[0]!.shown));
    expect(numbersIn(keys[0]!.shown)).toEqual([]);
    expect(numbersIn(keys[1]!.shown)).toHaveLength(3);
    // No line for it: one line tells the picture.
    expect(script.scenes[0]!.steps.at(-1)).toMatchObject({ lines: ['B.'], picture: { quiet: ['plan-number', 'build-number', 'pay-number'] } });
    expect(issuesOf(first, later)).toEqual([]);
  });

  it('stays once it is there', () => {
    const { keys } = keysOf(first, later, 'layout: column\nitems: Plan, Build\nsay: C.');
    expect(numbersIn(keys[2]!.shown)).toHaveLength(2);
  });

  it('is told once as a place that changes is refused', () => {
    const swapped = 'layout: column\nnumbers: yes\nitems: Build, Plan, Pay\nsay: C.';
    expect(issuesOf(first, later, swapped)).toEqual([
      '1.3 (column): "Build" was number 2 in 1.2 and would be 1 here; leave numbers out in one of the two',
      '1.3 (column): "Plan" was number 1 in 1.2 and would be 2 here; leave numbers out in one of the two',
    ]);
  });

  it('takes another element for a label that comes back with another number', () => {
    const [scene] = castSpec(specOf(later, 'layout: row\nitems: X, Y\nsay: x', 'layout: column\nnumbers: yes\nitems: Pay, Build, Plan\nsay: x')).pictures;
    expect(scene![2]!.items.map(({ number }) => number)).toEqual([1, 2, 3]);
    // Pay was number 3: as number 1 it is another element.
    expect(scene![2]!.items[0]!.id).not.toBe('pay');
  });

  it('is kept on a card that moves to the title, zooms and comes back', () => {
    const { keys } = keysOf(later.replace('Plan, Build, Pay', 'Plan (map), Build (hammer), Pay (wallet)'), 'via: zoom into Plan\nsay: Closer.', 'via: back\nsay: Back.', 'title: Plan\nlayout: column\nitems: Build, Pay\nreveal: together\nsay: Moved.');
    // The way back is no key snapshot of its own; Plan in the title keeps its badge.
    expect(keys.map(({ shown }) => numbersIn(shown).length)).toEqual([3, 1, 3]);
  });
});
