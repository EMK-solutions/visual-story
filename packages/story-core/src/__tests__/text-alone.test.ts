import { describe, expect, it } from 'vitest';
import { textFont } from '../verbs/children';
import { boxesOf, issuesOf, keysOf } from './spec-helpers';

/** Type sizes on the frame of the texts `ids` in the last key picture. */
function typeOf(fields: string, ids: readonly string[]): number[] {
  const { shown } = keysOf(`${fields}\nlook: text\nreveal: together\nsay: A.`).keys.at(-1)!;
  return ids.map((id) => Math.round(textFont(shown[id]!.height)));
}

const PLANS = ['free', 'pro', 'team', 'enterprise'];
const ROW = 'layout: row\nitems: Free, Pro, Team, Enterprise';
const LIST = 'layout: column\nitems: Free, Pro, Team, Enterprise';
const GROUPS = 'layout: columns\ncolumns: Free, Pro | Team, Enterprise';
const SIDE = 'layout: sidebar\nmain: Plans (layers)\nmain-look: icon\nitems: Free, Pro, Team, Enterprise';

describe('words that have the body to themselves', () => {
  it.each([
    ['row (kl4-11)', ROW],
    ['column (kl3-03)', LIST],
    ['columns', GROUPS],
    ['sidebar beside an icon (kl3-10)', SIDE],
  ])('grow with the room in a %s, all alike, and larger with each size', (_name, fields) => {
    const sizes = ['small', 'normal', 'large', 'hero'].map((size) => typeOf(`${fields}\nsize: ${size}`, PLANS));
    for (const each of sizes) expect(new Set(each).size).toBe(1);
    const [small, normal, large, hero] = sizes.map(([first]) => first as number) as [number, number, number, number];
    expect(small).toBeLessThanOrEqual(40);
    expect(normal).toBeGreaterThanOrEqual(75);
    expect(large).toBeGreaterThan(normal);
    expect(hero).toBeGreaterThanOrEqual(large);
  });

  it('stay below the title', () => {
    for (const fields of [ROW, LIST, GROUPS, SIDE]) {
      const [title, item] = typeOf(`title: Our plans\n${fields}\nsize: large`, ['our-plans', 'pro']) as [number, number];
      expect(title).toBeGreaterThanOrEqual(item);
    }
  });

  it('are a hero that is at most 1.4 times its title, which grows first', () => {
    for (const fields of [ROW, LIST, GROUPS, SIDE]) {
      for (const [title, id] of [['Our plans', 'our-plans'], ['The plans that we sell from next year on', 'the-plans-that-we-sell-from-next-year-on']]) {
        const [heading, hero] = typeOf(`title: ${title}\n${fields}\nsize: hero`, [id!, 'pro']) as [number, number];
        const [large] = typeOf(`title: ${title}\n${fields}\nsize: large`, ['pro']) as [number];
        expect(hero).toBeLessThanOrEqual(1.42 * heading);
        expect(hero).toBeGreaterThanOrEqual(large);
      }
    }
  });

  it.each([
    ['a row', ROW, 'pro', PLANS],
    ['a sequence', 'layout: sequence\nitems: Plan, Build, Test, Ship, Learn', 'build', ['plan', 'build', 'test', 'ship', 'learn']],
    ['a row with one long name', 'layout: row\nitems: Customer retention, Growth, Pricing', 'growth', ['customer-retention', 'growth', 'pricing']],
  ])('make the one that stands out larger in %s, and the others hardly smaller', (_name, fields, lead, ids) => {
    const label = lead[0]!.toUpperCase() + lead.slice(1);
    const { keys } = keysOf(`${fields}\nlook: text\nreveal: together\nsay: A.`, `items: ${label}\nothers: dim\nbigger: ${label}\nsay: B.`);
    const [was, now] = keys.map(({ shown }) => (id: string) => textFont(shown[id]!.height)) as [(id: string) => number, (id: string) => number];
    expect(now(lead)).toBeGreaterThan(1.1 * was(lead));
    for (const id of ids.filter((each) => each !== lead)) expect(now(id)).toBeGreaterThan(0.79 * was(id));
  });

  it('keep equal columns where these are wide enough, so they stand where their cards do next', () => {
    const { shown } = keysOf('layout: row\nitems: Plan, Build, Ship\nlook: text\nsay: A. / B. / C.').keys[0]!;
    const middles = ['plan', 'build', 'ship'].map((id) => shown[id]!.x + shown[id]!.width / 2);
    expect(middles[1]! - middles[0]!).toBeCloseTo(middles[2]! - middles[1]!);
  });

  it('fit as before where there is little room', () => {
    expect(issuesOf('layout: column\nitems: One, Two, Three, Four, Five, Six, Seven, Eight, Nine\nlook: text\nreveal: together\nsay: A.')).toEqual([]);
    expect(typeOf('layout: row\nitems: Customer retention, Pipeline growth, Market expansion, New business, Pricing', ['pricing'])[0]).toBeGreaterThanOrEqual(40);
  });

  it('do not grow beside a caption, points or a main with a label', () => {
    const cardHeight = (fields: string, id: string): number => keysOf(`${fields}\nlook: text\nreveal: together\nsay: A.`).keys[0]!.shown[id]!.height;
    expect(textFont(cardHeight('layout: column\nitems: Ann — Lead, Bob', 'ann-title'))).toBeLessThan(55);
    expect(textFont(cardHeight('layout: column\nitems: Ann [Desk, Phone], Bob', 'bob'))).toBeLessThan(62);
    expect(typeOf('layout: sidebar\nmain: Plans\nmain-look: text\nitems: Free, Pro', ['free'])[0]).toBeLessThan(62);
  });

  it('look the same when they get a caption later', () => {
    const first = `${LIST}\nlook: text\nreveal: together\nsay: A.`;
    const later = `layout: column\nitems: Free — 0 dollars, Pro, Team, Enterprise\nlook: text\nreveal: together\nsay: B.`;
    const only = boxesOf(keysOf(first).keys[0]!.shown);
    const both = boxesOf(keysOf(first, later).keys[0]!.shown);
    for (const id of PLANS) expect(both[id]).toEqual(only[id]);
  });
});
