import { describe, expect, it } from 'vitest';
import { pictureIssues } from '../lint';
import type { SpecKeySnapshot } from '../storyboard-spec';
import { HEADERS } from '../verbs/features/headers';
import { castSpec } from '../verbs/spec-cast';
import { lineEms } from '../verbs/letters';
import { textFont } from '../verbs/children';
import { issuesOf, keysOf, specOf, type Shown } from './spec-helpers';

const PLAN = 'layout: columns\nheaders: Now, Next, Later\ncolumns: Food drive, Cleanup | Coats, Tutoring, Bake sale | Summer fair\nlook: text\nsay: A. / B. / C. / D. / E. / F.';
const ROWS = 'layout: grid\nheaders: Sales, Customer support\nrows: Leads (users), Deals (handshake) | Tickets (ticket), Calls (phone)\nreveal: together\nsay: Two teams.';

const boxIn = (shown: Shown, id: string) => {
  const box = shown[id];
  if (!box) throw new Error(`${id} does not show`);
  return box;
};
const middleX = (shown: Shown, id: string): number => boxIn(shown, id).x + boxIn(shown, id).width / 2;
const middleY = (shown: Shown, id: string): number => boxIn(shown, id).y + boxIn(shown, id).height / 2;
const fontIn = (shown: Shown, id: string): number => textFont(boxIn(shown, id).height);
const last = <T,>(list: readonly T[]): T => list.at(-1) as T;

describe('headed columns', () => {
  it('brings every header with the first item of its column, without a line', () => {
    expect(issuesOf(PLAN)).toEqual([]);
    expect(issuesOf(PLAN.replace(' / F.', ''))).toEqual([expect.stringContaining('5 say lines for 6 new items')]);
    const { stills } = keysOf(PLAN);
    const shows = (id: string) => stills.findIndex(({ states }) => (states[id]?.opacity ?? 0) > 0.99);
    expect([shows('now'), shows('next'), shows('later')]).toEqual([shows('food-drive'), shows('coats'), shows('summer-fair')]);
    expect(shows('now')).toBeLessThan(shows('next'));
  });

  it('centres them over their columns in one band, in one size of at most 48 px', () => {
    const { shown } = last(keysOf(PLAN.replace('look: text', 'look: box')).keys);
    for (const [header, item] of [['now', 'food-drive'], ['next', 'coats'], ['later', 'summer-fair']] as const) {
      expect(middleX(shown, header)).toBeCloseTo(middleX(shown, item), 0);
      expect(boxIn(shown, header).y + boxIn(shown, header).height).toBeLessThan(boxIn(shown, item).y);
      expect(boxIn(shown, header).y).toBeCloseTo(boxIn(shown, 'now').y, 3);
      expect(fontIn(shown, header)).toBeCloseTo(fontIn(shown, 'now'), 3);
      expect(fontIn(shown, header)).toBeGreaterThan(40);
      expect(fontIn(shown, header)).toBeLessThanOrEqual(48);
    }
  });

  it('stands over its column with widths and with a bigger item', () => {
    const fields = 'layout: columns\nheaders: Before, Now\ncolumns: Paper (file) | App (smartphone), Chat (message-circle)\nreveal: together\nsay: x';
    for (const more of ['widths: 30%, 70%', 'bigger: Chat']) {
      const { shown } = last(keysOf(`${more}\n${fields}`).keys);
      const now = middleX(shown, 'now');
      expect(Math.abs(now - middleX(shown, 'chat'))).toBeLessThan(2);
    }
  });

  it('stays smaller than the title', () => {
    const { shown } = last(keysOf(`title: Our plan\n${PLAN}`).keys);
    expect(fontIn(shown, 'now')).toBeLessThan(fontIn(shown, 'our-plan'));
  });

  it('stays where it is when a column gets another item', () => {
    const { keys } = keysOf(PLAN, PLAN.replace('Summer fair', 'Summer fair, Book club').replace(/say: .*/, 'say: One more.'));
    for (const id of ['now', 'next', 'later']) expect(boxIn(keys[1]!.shown, id)).toEqual(boxIn(keys[0]!.shown, id));
  });

  it('moves a title into the place of a header, and does not bring it anew', () => {
    const second = 'layout: columns\nheaders: Now, Next\ncolumns: A | B\nsay: A. / B.';
    const { keys, elements } = keysOf('title: Now\nsay: Now.', second);
    expect(elements.filter(({ content }) => content.kind === 'text' && content.text === 'Now')).toHaveLength(1);
    expect(middleX(keys[1]!.shown, 'now')).toBeLessThan(middleX(keys[0]!.shown, 'now'));
    expect(fontIn(keys[1]!.shown, 'now')).toBeCloseTo(fontIn(keys[1]!.shown, 'next'), 3);
  });

  it('stays bright when others go dim', () => {
    const { shown } = last(keysOf(PLAN, 'items: Coats\nothers: dim\nsay: The coats.').keys);
    expect(['now', 'next', 'later', 'coats'].map((id) => boxIn(shown, id).opacity)).toEqual([1, 1, 1, 1]);
    expect(boxIn(shown, 'food-drive').opacity).toBeLessThan(1);
  });

  it('shrinks a long header, without a second line, and asks for a shorter one below 20 px', () => {
    const long = (header: string): string => `layout: columns\nheaders: ${header}, Now\ncolumns: Paper | App\nwidths: 30%, 70%\nreveal: together\nsay: x`;
    const { keys, contentOf } = keysOf(long('What we did before the merger'));
    expect(contentOf('what-we-did-before-the-merger')).not.toHaveProperty('lines', 2);
    const font = fontIn(last(keys).shown, 'now');
    expect(font).toBeLessThan(48);
    expect(font).toBeGreaterThanOrEqual(20);
    expect(issuesOf(long('What we did before the merger of the two companies in the spring of last year'))).toEqual([expect.stringContaining('does not fit over its column; use a shorter one')]);
  });
});

describe('headed rows', () => {
  it('stands left of its row, centred on it, and the words start in one line', () => {
    const { keys, stills, elements, frame } = keysOf(ROWS);
    const { shown } = last(keys);
    const starts = [['sales', 'Sales'], ['customer-support', 'Customer support']].map(([id, label]) => middleX(shown, id!) - (lineEms(label!) * fontIn(shown, id!)) / 2);
    expect(starts[0]).toBeCloseTo(starts[1]!, 0);
    for (const [header, item] of [['sales', 'leads'], ['customer-support', 'tickets']] as const) {
      expect(middleY(shown, header)).toBeCloseTo(middleY(shown, item), 0);
      expect(boxIn(shown, header).x + boxIn(shown, header).width).toBeLessThan(boxIn(shown, item).x);
    }
    expect(pictureIssues(elements, last(stills), frame)).toEqual([]);
  });

  it('wants rows', () => {
    expect(issuesOf(ROWS.replace('rows: Leads (users), Deals (handshake) | Tickets (ticket), Calls (phone)', 'items: Leads, Deals, Tickets, Calls'))).toEqual([expect.stringContaining('headers of a grid name its rows')]);
  });
});

describe('what a header has to be', () => {
  it('is one per column or row', () => {
    expect(issuesOf(PLAN.replace('Now, Next, Later', 'Now, Next'))).toEqual([expect.stringContaining('headers: 2 for 3 columns; give one per column')]);
    expect(issuesOf(ROWS.replace('Sales, Customer support', 'Sales'))).toEqual([expect.stringContaining('headers: 1 for 2 rows; give one per row')]);
  });

  it('is a label alone: an issue in text, dropped in a draft', () => {
    const fields = PLAN.replace('headers: Now, Next, Later', 'headers: Now (clock), Next — soon, Later');
    expect(issuesOf(fields)).toEqual([expect.stringContaining('the header "Now" is a label alone; leave out its icon'), expect.stringContaining('the header "Next" is a label alone; leave out its caption')]);
    const tidied = (text: string): SpecKeySnapshot[] => {
      const spec = specOf(text);
      const snapshot = spec.scenes[0]!.snapshots[0]!;
      return [snapshot, HEADERS.tidy!(snapshot, castSpec(spec).pictures[0]![0]!)];
    };
    expect(tidied(fields)[1]!.headers).toEqual([{ label: 'Now' }, { label: 'Next' }, { label: 'Later' }]);
    const [plain, same] = tidied(PLAN);
    expect(same).toBe(plain);
  });

  it('is not an item too', () => {
    expect(issuesOf(PLAN.replace('Later', 'Coats'))).toContainEqual(expect.stringContaining('"Coats" is in both headers and items; list it once'));
  });
});

describe('a column with an empty side', () => {
  const list = (widths: string): string => `layout: column\nitems: Outages (siren), Customers (credit-card), Bugs (bug), Ideas (lightbulb)\nwidths: ${widths}\nreveal: together\nsay: x`;

  it('keeps the list in the first share', () => {
    const { shown } = last(keysOf(list('35%, 65%')).keys);
    for (const id of ['outages', 'customers', 'bugs', 'ideas']) {
      expect(boxIn(shown, id).x).toBeCloseTo(boxIn(shown, 'outages').x, 0);
      expect(boxIn(shown, id).x + boxIn(shown, id).width).toBeLessThan(1920 * 0.4);
    }
  });

  it('puts one item in the left half', () => {
    const { shown } = last(keysOf('layout: column\nitems: 14 minutes\nlook: text\nsize: hero\nwidths: 50%, 50%\nsay: x').keys);
    expect(boxIn(shown, '14-minutes').x + boxIn(shown, '14-minutes').width).toBeLessThanOrEqual(960);
  });

  it('wants two values', () => {
    expect(issuesOf(list('30%, 30%, 40%'))).toEqual([expect.stringContaining('widths has 3 values for 2 sides ("the list", "the empty side"); give one per side')]);
  });
});

describe('a picture that shows again', () => {
  it('is the same with others: dim when all that stays is pinned, and so bright', () => {
    const pin = 'layout: grid\nitems: Goal\nat: Goal top-left\nlook: text\nsize: small\nsay: Our goal.';
    const row = 'via: move on\nlayout: row\nitems: Schools, Companies\nsay: Schools. / Companies.';
    const again = 'layout: row\nitems: Schools, Companies\nothers: dim\nsay: Again.';
    const pictures = castSpec(specOf(pin, row, again)).pictures.flat();
    expect(pictures[2]!.rest.every(({ isPinned }) => isPinned)).toBe(true);
    expect(issuesOf(pin, row, again)).toEqual([expect.stringContaining('this is the same picture as 1.2')]);
  });
});
