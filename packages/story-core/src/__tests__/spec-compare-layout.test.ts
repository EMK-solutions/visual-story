import { describe, expect, it } from 'vitest';
import { crowdedSnapshots, pictureIssues } from '../lint';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { DIVIDER_ID } from '../verbs/spec-divider';
import { keptIssues } from '../verbs/revise-spec';
import { castSpec } from '../verbs/spec-cast';
import { pictureChanges } from '../verbs/spec-compare';
import { issuesOf, keysOf, specOf, type Shown } from './spec-helpers';

/** KL5.5: `compare`, two headed columns with a divider between them. */

const SIX = 'layout: compare\nheaders: Before, After\ncolumns: Paper lists (file-text), Lost pallets (package-x), Slow counts (clock) | Scanners (scan-line), Live stock (chart-line), Fast counts (zap)';
const SAY = (count: number): string => `say: ${Array.from({ length: count }, (_, index) => `Line ${index + 1}.`).join(' / ')}`;
const PLAIN = `${SIX}\n${SAY(6)}`;

const boxIn = (shown: Shown, id: string) => {
  const box = shown[id];
  if (!box) throw new Error(`${id} does not show`);
  return box;
};
const last = <T,>(list: readonly T[]): T => list.at(-1) as T;
const lastShown = (...snapshots: string[]): Shown => last(keysOf(...snapshots).keys).shown;
const middle = (shown: Shown, id: string): number => boxIn(shown, id).x + boxIn(shown, id).width / 2;
/** Where the middle of the gap is, from the middle of the two headers (each centred over its track), the share of the left track and the gap of 96. */
function dividerFor(shown: Shown, left: string, right: string, share: number): number {
  const [from, to] = [middle(shown, left), middle(shown, right)];
  const room = 2 * (to - from - 96);
  return from + (share * room) / 2 + 48;
}
const foot = (shown: Shown, id: string): number => boxIn(shown, id).y + boxIn(shown, id).height;

describe('the compare layout', () => {
  it('puts the left column first, the headers over the columns and the divider in the middle of the gap (kl5-07)', () => {
    expect(issuesOf(PLAIN)).toEqual([]);
    const shown = lastShown(PLAIN);
    for (const [header, item] of [['before', 'paper-lists'], ['after', 'scanners']] as const) expect(middle(shown, header)).toBeCloseTo(middle(shown, item), 0);
    const leftEdge = boxIn(shown, 'paper-lists').x + boxIn(shown, 'paper-lists').width;
    const rightEdge = boxIn(shown, 'scanners').x;
    expect(leftEdge).toBeLessThan(rightEdge);
    const divider = boxIn(shown, DIVIDER_ID);
    expect(divider.x + divider.width / 2).toBeCloseTo((leftEdge + rightEdge) / 2, 1);
    expect(divider.x + divider.width / 2).toBeCloseTo(dividerFor(shown, 'before', 'after', 0.5), 1);
    expect(divider.width).toBe(4);
  });

  it('is as high as the headers and the items, and does not overlap anything', () => {
    const shown = lastShown(PLAIN);
    expect(boxIn(shown, DIVIDER_ID).y).toBeCloseTo(boxIn(shown, 'before').y, 3);
    expect(boxIn(shown, DIVIDER_ID).y + boxIn(shown, DIVIDER_ID).height).toBeCloseTo(Math.max(foot(shown, 'slow-counts'), foot(shown, 'fast-counts')), 3);
    const result = compileStoryboardSpec(specOf(PLAIN));
    expect(result.ok && crowdedSnapshots(result.project)).toEqual([]);
    const { elements, stills, frame } = keysOf(PLAIN);
    expect(pictureIssues(elements, last(stills), frame)).toEqual([]);
  });

  it('is a neutral line, one element for the whole story', () => {
    const { elements } = keysOf(`${SIX}\nreveal: together\nsay: One.`, `${SIX.replace('Before, After', 'Then, Now')}\nreveal: together\nsay: Two.`);
    expect(elements.filter(({ id }) => id === DIVIDER_ID)).toEqual([expect.objectContaining({ content: { kind: 'shape', shape: 'line' }, tone: 'neutral' })]);
  });

  it('brings the left column before the right one, with the divider and the headers in the first beats, six lines for six items', () => {
    const { stills } = keysOf(PLAIN);
    const shows = (id: string) => stills.findIndex(({ states }) => (states[id]?.opacity ?? 0) > 0.99);
    const order = ['paper-lists', 'lost-pallets', 'slow-counts', 'scanners', 'live-stock', 'fast-counts'].map(shows);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(order).size).toBe(6);
    expect(order[0]).toBeGreaterThanOrEqual(0);
    expect(shows(DIVIDER_ID)).toBe(shows('paper-lists'));
    expect(shows('before')).toBe(shows('paper-lists'));
    expect(shows('after')).toBe(shows('scanners'));
  });

  it('shows both sides in one beat together, with one line', () => {
    const { stills } = keysOf(`${SIX}\nreveal: together\nsay: Everything changed.`);
    expect(stills.filter(({ kind }) => kind !== 'interim')).toHaveLength(1);
  });

  it('keeps the widths: 40/60, and then 50/50 with the divider moving into the new gap (kl5-08)', () => {
    const fields = 'layout: compare\nheaders: Old way, New way\ncolumns: Forms (file-text), Meetings (users), Manuals (book) | Buddy (user), Checklist (list-checks), Chat (message-circle)\nreveal: together';
    const { keys } = keysOf(`${fields}\nwidths: 40%, 60%\nsay: Old and new.`, `${fields}\nwidths: 50%, 50%\nsay: Equal now.`);
    const [uneven, equal] = [keys[0]!.shown, keys[1]!.shown];
    const share = (shown: Shown): number => boxIn(shown, 'buddy').width / (boxIn(shown, 'forms').width + boxIn(shown, 'buddy').width);
    expect(share(uneven)).toBeGreaterThan(0.55);
    expect(share(equal)).toBeCloseTo(0.5, 2);
    for (const [shown, left] of [[uneven, 0.4], [equal, 0.5]] as const) {
      expect(boxIn(shown, DIVIDER_ID).x + 2).toBeCloseTo(dividerFor(shown, 'old-way', 'new-way', left), 1);
      expect(boxIn(shown, 'forms').x + boxIn(shown, 'forms').width).toBeLessThan(boxIn(shown, DIVIDER_ID).x);
      expect(boxIn(shown, 'buddy').x).toBeGreaterThan(boxIn(shown, DIVIDER_ID).x);
    }
    expect(boxIn(uneven, DIVIDER_ID).x).toBeLessThan(boxIn(equal, DIVIDER_ID).x);
    expect(issuesOf(`${fields}\nwidths: 40%, 30%, 30%\nsay: x`).join()).toContain('widths');
  });

  it('lets the divider and the headers leave with the picture when a closing line stands alone (kl5-09)', () => {
    const { keys } = keysOf(`${SIX}\nreveal: together\nsay: Compared.`, 'layout: center\nitems: Worth a trial\nsize: hero\nsay: Worth a trial.');
    const closing = keys[1]!.shown;
    for (const id of [DIVIDER_ID, 'before', 'after', 'paper-lists', 'scanners']) expect(closing[id], id).toBeUndefined();
    expect(closing['worth-a-trial']).toBeDefined();
  });

  it('keeps the divider from one compare to the next', () => {
    const { keys, stills } = keysOf(`${SIX}\nreveal: together\nsay: One.`, `${SIX.replace('Before, After', 'Then, Now')}\nreveal: together\nsay: Two.`);
    expect(keys[1]!.shown[DIVIDER_ID]).toBeDefined();
    const opacities = stills.map(({ states }) => states[DIVIDER_ID]?.opacity ?? 0);
    expect(opacities.slice(opacities.findIndex((value) => value > 0.99))).not.toContain(0);
  });

  it('starts both columns at the top when one is longer (4 | 2)', () => {
    const shown = lastShown('layout: compare\nheaders: Pros, Cons\ncolumns: Reach (globe), Hours (clock), Data (database), Margin (percent) | Returns (undo), Support (headset)\nreveal: together\nsay: x');
    expect(boxIn(shown, 'reach').y).toBeCloseTo(boxIn(shown, 'returns').y, 3);
    expect(boxIn(shown, DIVIDER_ID).y + boxIn(shown, DIVIDER_ID).height).toBeCloseTo(foot(shown, 'margin'), 3);
    expect(foot(shown, 'support')).toBeLessThan(foot(shown, 'margin'));
  });

  it('needs two headers and two columns, with the words of the spec', () => {
    expect(issuesOf(PLAIN.replace('headers: Before, After\n', ''))).toEqual(['1.1 (compare): compare needs two headers, like headers: Before, After']);
    expect(issuesOf(PLAIN.replace('Before, After', 'Before'))).toEqual(['1.1 (compare): compare needs two headers, like headers: Before, After']);
    const three = 'layout: compare\nheaders: A, B, C\ncolumns: One | Two | Three\nreveal: together\nsay: x';
    expect(issuesOf(three)).toEqual(['1.1 (compare): compare has two columns; use columns with headers for three']);
    expect(issuesOf('layout: compare\nheaders: A, B\nitems: One, Two\nsay: x / y').join()).toContain('compare has two columns');
  });

  it('takes icons on one side only, and a header on one line each', () => {
    const fields = 'layout: compare\nheaders: The way we did everything before, After\ncolumns: Paper lists, Lost pallets | Scanners (scan-line), Live stock (chart-line)\nreveal: together\nsay: x';
    expect(issuesOf(fields)).toEqual([]);
    const { keys, contentOf } = keysOf(fields);
    const shown = keys[0]!.shown;
    for (const id of ['the-way-we-did-everything-before', 'after']) {
      expect(contentOf(id)).not.toHaveProperty('lines');
      expect(boxIn(shown, id).height).toBeLessThanOrEqual(84);
      expect(boxIn(shown, id).width / boxIn(shown, id).height).toBeGreaterThan(1.5);
    }
    expect(boxIn(shown, 'the-way-we-did-everything-before').y).toBeCloseTo(boxIn(shown, 'after').y, 3);
  });

  it('keeps the points under items of both columns with look: text', () => {
    const fields = 'layout: compare\nlook: text\nheaders: Today, Tomorrow\ncolumns: Slow checks [Manual counts, Paper forms], Late orders [Night shifts] | Fast checks [Scanners, Live stock], Right orders [Alerts]\nreveal: together\nsay: x';
    expect(issuesOf(fields)).toEqual([]);
    const shown = lastShown(fields);
    expect(boxIn(shown, 'manual-counts').x).toBeGreaterThan(boxIn(shown, 'slow-checks').x);
    expect(boxIn(shown, 'scanners').x).toBeGreaterThan(boxIn(shown, 'fast-checks').x);
    expect(boxIn(shown, 'slow-checks').x).toBeLessThan(boxIn(shown, DIVIDER_ID).x);
    expect(boxIn(shown, 'fast-checks').x).toBeGreaterThan(boxIn(shown, DIVIDER_ID).x);
    expect(boxIn(shown, 'slow-checks').y).toBeCloseTo(boxIn(shown, 'fast-checks').y, 3);
  });

  it('shows captions and statuses in both columns', () => {
    const fields = 'layout: compare\nheaders: Before, After\ncolumns: Lease (file-text, done) — signed in May, Internet (wifi, blocked) — waiting | Parking (car, todo), Furniture (armchair, in-progress) — on its way\nreveal: together\nsay: x';
    expect(issuesOf(fields)).toEqual([]);
    const { keys, contentOf } = keysOf(fields);
    expect(contentOf('lease-caption')).toMatchObject({ text: 'signed in May' });
    expect(contentOf('furniture-caption')).toMatchObject({ text: 'on its way' });
    expect(boxIn(keys[0]!.shown, 'lease').height).toBeCloseTo(boxIn(keys[0]!.shown, 'parking').height, 3);
  });

  it('lights one item and dims the rest, never the divider (highlight)', () => {
    const { keys, stills } = keysOf(`${SIX}\nreveal: together\nsay: Both.`, 'items: Scanners\nothers: dim\nsay: Scanners matter most.');
    const lit = keys[1]!.shown;
    expect(boxIn(lit, 'scanners').opacity).toBe(1);
    expect(boxIn(lit, 'paper-lists').opacity).toBeLessThan(1);
    expect(boxIn(lit, DIVIDER_ID).opacity).toBe(1);
    expect(boxIn(lit, DIVIDER_ID)).toEqual(boxIn(keys[0]!.shown, DIVIDER_ID));
    expect(stills.every(({ states }) => (states[DIVIDER_ID]?.opacity ?? 1) === 1 || states[DIVIDER_ID]?.opacity === 0)).toBe(true);
  });

  it('cannot list the divider in a highlight, and no message names its id', () => {
    const messages = [
      ...issuesOf(`${SIX}\nreveal: together\nsay: Both.`, 'items: the line between the columns\nothers: dim\nsay: x'),
      ...issuesOf(PLAIN.replace('Before, After', 'Before')),
      ...issuesOf(`${SIX}\nsay: Only one.`),
    ];
    expect(messages.length).toBeGreaterThan(1);
    expect(messages.join('\n')).not.toContain(DIVIDER_ID);
  });

  it('does not count the divider when a revision is compared with what was approved', () => {
    const [before, same] = [specOf(PLAIN), specOf(PLAIN)];
    expect(keptIssues(before, same, { notes: [], approved: [] })).toEqual([]);
    const [a, b] = [castSpec(before).pictures.flat()[0]!, castSpec(specOf(PLAIN)).pictures.flat()[0]!];
    expect(pictureChanges(a, b)).toEqual([]);
    expect(JSON.stringify(pictureChanges(a, castSpec(specOf(PLAIN.replace('Before', 'Then'))).pictures.flat()[0]!))).not.toContain(DIVIDER_ID);
  });

  const ITEMS = ['paper-lists', 'lost-pallets', 'slow-counts', 'scanners', 'live-stock', 'fast-counts'];
  const CASES = ['Paper lists', 'Slow counts', 'Scanners', 'Fast counts'].flatMap((label) => ['', '\nwidths: 40%, 60%', '\nwidths: 65%, 35%'].map((widths) => [label, widths] as const));

  it.each(CASES)('keeps every item in its column when %s is bigger%s, as a picture and as a highlight', (label, widths) => {
    const compare = `${SIX}${widths}\nreveal: together`;
    const { keys } = keysOf(`${compare}\nsay: Both.`, `items: ${label}\nbigger: ${label}\nothers: dim\nsay: One.`);
    const plain = lastShown(`${compare}\nbigger: ${label}\nsay: Both.`);
    for (const shown of [plain, keys[1]!.shown]) {
      const divider = boxIn(shown, DIVIDER_ID);
      expect({ x: divider.x, y: divider.y }).toEqual({ x: boxIn(keys[0]!.shown, DIVIDER_ID).x, y: boxIn(keys[0]!.shown, DIVIDER_ID).y });
      // Half the gap, 48, is free on both sides of the line.
      for (const id of ITEMS.slice(0, 3)) expect(boxIn(shown, id).x + boxIn(shown, id).width, id).toBeLessThanOrEqual(divider.x + 2 - 47.9);
      for (const id of ITEMS.slice(3)) expect(boxIn(shown, id).x, id).toBeGreaterThanOrEqual(divider.x + 2 + 47.9);
      const led = label.toLowerCase().replace(' ', '-');
      for (const id of ITEMS.filter((each) => each !== led)) expect(boxIn(shown, led).height, id).toBeGreaterThan(boxIn(shown, id).height * 1.19);
    }
  });

  it.each(['widths: 40%, 60%', 'widths: 65%, 35%'])('has cards of one height in the same rows on both sides (%s)', (widths) => {
    const shown = lastShown(`${SIX}\n${widths}\nreveal: together\nsay: x`);
    for (const [left, right] of [['paper-lists', 'scanners'], ['lost-pallets', 'live-stock'], ['slow-counts', 'fast-counts']] as const) {
      expect(boxIn(shown, left).y).toBeCloseTo(boxIn(shown, right).y, 1);
      expect(boxIn(shown, left).height).toBeCloseTo(boxIn(shown, right).height, 1);
      expect(boxIn(shown, `${left}-title`).height).toBeCloseTo(boxIn(shown, `${right}-title`).height, 1);
    }
  });

  it('starts the items right under the headers, cards and texts with points alike', () => {
    const text = 'layout: compare\nlook: text\nheaders: Before, After\ncolumns: Late orders [Night shifts] | Right orders [Alerts]\nreveal: together\nsay: x';
    const tops = [boxIn(lastShown(PLAIN), 'paper-lists').y, boxIn(lastShown(text), 'late-orders').y];
    const area = boxIn(lastShown(PLAIN), DIVIDER_ID).y;
    for (const top of tops) expect(top - area).toBeCloseTo(108, 1);
  });
});

describe('a line break in a say line', () => {
  const withSay = (...say: string[]) => ({ title: 'T', scenes: [{ title: 'S', snapshots: [{ name: 'k', items: [{ label: 'Paper' }, { label: 'Scanners' }], say }] }] });
  const changes = (before: ReturnType<typeof withSay>, after: ReturnType<typeof withSay>): string[] => pictureChanges(castSpec(before).pictures[0]![0]!, castSpec(after).pictures[0]![0]!);
  const SPLIT = withSay('One.\nTwo.', 'Three.');

  it('is part of the picture: another one is a changed say', () => {
    expect(changes(SPLIT, withSay('One.\nTwo.', 'Three.'))).toEqual([]);
    expect(changes(SPLIT, withSay('One. Two.', 'Three.'))).toEqual(['say']);
    expect(changes(SPLIT, withSay('One.', 'Two.\nThree.'))).toEqual(['say']);
  });

  it('counts in a scene without notes', () => {
    expect(keptIssues(SPLIT, withSay('One.\nTwo.', 'Three.'), { notes: [] })).toEqual([]);
    expect(keptIssues(SPLIT, withSay('One. Two.', 'Three.'), { notes: [] })).toEqual(['Scene 1 "S" has no notes; return it exactly as it was']);
  });
});
