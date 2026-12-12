import { describe, expect, it } from 'vitest';
import { toDraft } from '../spec-draft';
import { crowdedSnapshots } from '../lint';
import type { Element } from '../types';
import { compositeLayout } from '../verbs/children';
import { drawnWords, isDrawnSame } from '../verbs/drawn-words';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { checkSpecDraft } from '../verbs/generate-spec';
import { keptIssues } from '../verbs/revise-spec';
import { castSpec } from '../verbs/spec-cast';
import { boxesOf, issuesOf, keysOf, specOf } from './spec-helpers';

/** KL5.6: `look: text` with sub-items in a list, smaller points under their item. */

const FINDINGS = `layout: column
title: Findings
look: text
items: Too much paperwork [Duplicate forms, Weekly reports nobody reads], Unclear timetables [Late changes, No shared calendar], Not enough planning time [Covering for absent colleagues]
`;
const OWNERS = ['too-much-paperwork', 'unclear-timetables', 'not-enough-planning-time'];
const POINTS = ['duplicate-forms', 'weekly-reports-nobody-reads', 'late-changes', 'no-shared-calendar', 'covering-for-absent-colleagues'];
const lines = (count: number): string => `say: ${Array.from({ length: count }, (_, index) => `Line ${index + 1}.`).join(' / ')}`;
const PAIR = 'layout: column\nlook: text\nitems: Staff [Pay, Hours], Rooms';

/** Every value once, to the pixel. */
const distinct = (values: ReadonlyArray<number | undefined>): number[] => [...new Set(values.map((value) => Math.round(value ?? NaN)))];
const crowdOf = (...snapshots: string[]): string[] => {
  const result = compileStoryboardSpec(specOf(...snapshots));
  return result.ok ? crowdedSnapshots(result.project) : result.issues;
};

describe('a list without paper', () => {
  const text = (id: string, words: string): Element => ({ id, parentId: 'list', content: { kind: 'text', text: words } });
  const list = (hasIcon: boolean): Element[] => [
    { id: 'list', content: { kind: 'list', titleId: 'name', surface: 'none' } },
    ...(hasIcon ? [{ id: 'icon', parentId: 'list', content: { kind: 'icon' as const, icon: 'lucide:truck' } }] : []),
    text('name', 'Causes'), text('a', 'Old vans'), text('b', 'Night shifts'),
  ];

  it('has its points under the label, indented, with no padding', () => {
    const all = list(false);
    const { size, boxes } = compositeLayout(all[0]!, all);
    expect(boxes).toMatchObject({ name: { x: 0, y: 0, height: 64 }, a: { x: 36, y: 72, height: 46 }, b: { x: 36, y: 126, height: 46 } });
    expect(size).toEqual({ width: Math.max(...Object.values(boxes).map(({ x, width }) => x + width)), height: 172 });
  });

  it('has the icon before the label, and the points under the label', () => {
    const all = list(true);
    const { boxes } = compositeLayout(all[0]!, all);
    expect(boxes).toMatchObject({ icon: { x: 0, y: 0, width: 64, height: 64 }, name: { x: 80 }, a: { x: 116 }, b: { x: 116 } });
  });
});

describe('points under the items of a list', () => {
  // With its finding, one after the other, or each point with the finding in the beat of its first.
  it.each([3, 8, 5])('come with %i lines into the same picture', (count) => {
    const { keys, script } = keysOf(`${FINDINGS}${lines(count)}`);
    const { shown, smallest } = keys.at(-1)!;
    expect(keys).toHaveLength(1);
    expect(script.scenes[0]?.steps[0]).toMatchObject({ reveal: 'one-by-one', lines: { length: count } });
    expect(smallest).toBeGreaterThanOrEqual(24);
    expect(distinct(OWNERS.map((id) => shown[`${id}-title`]?.x))).toHaveLength(1);
    expect(distinct(POINTS.map((id) => shown[id]?.x))).toHaveLength(1);
    expect(distinct(POINTS.map((id) => shown[id]?.height))).toHaveLength(1);
    expect(shown[POINTS[0]!]!.x).toBeGreaterThan(shown['too-much-paperwork-title']!.x);
    expect(shown[POINTS[0]!]!.height).toBeLessThan(shown['too-much-paperwork-title']!.height);
    // Each cause under its finding and over the next one.
    const order = ['too-much-paperwork-title', 'duplicate-forms', 'weekly-reports-nobody-reads', 'unclear-timetables-title', 'late-changes', 'no-shared-calendar', 'not-enough-planning-time-title', 'covering-for-absent-colleagues'];
    const tops = order.map((id) => shown[id]!.y);
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
    expect(boxesOf(shown)).toEqual(boxesOf(keysOf(`${FINDINGS}${lines(8)}`).keys[0]!.shown));
    expect(crowdOf(`${FINDINGS}${lines(count)}`)).toEqual([]);
  });

  it('say the two counts when the lines are none of them', () => {
    expect(issuesOf(`${FINDINGS}${lines(6)}`)).toEqual([expect.stringContaining('6 say lines; write 3 lines, one per item with all it holds')]);
  });

  it('keep the heading and stand at the left with widths', () => {
    const agenda = `layout: column\ntitle: Agenda\nlook: text\nwidths: 45%, 55%\nitems: Results [Revenue, Churn], Customers [Top accounts, Complaints], Plan [Hiring]\n${lines(3)}`;
    const { keys: [first, second] } = keysOf('title: Agenda\nsay: Hi.', agenda);
    expect(second!.shown.agenda).toMatchObject({ x: first!.shown.agenda!.x, width: first!.shown.agenda!.width });
    expect(Math.max(...Object.entries(second!.shown).filter(([id]) => id !== 'agenda').map(([, box]) => box.x + box.width))).toBeLessThan(960);
    expect(distinct(['revenue', 'top-accounts', 'hiring'].map((id) => second!.shown[id]?.height))).toHaveLength(1);
  });

  it.each([
    ['columns', 'columns: Machine breakdown [Spare parts, Weekly checks] | Supplier delay [A second supplier, A month of stock] | Staff shortage [Cross-training]', 3],
    ['sidebar', 'main: Risks (siren)\nitems: Machine breakdown [Spare parts, Weekly checks], Supplier delay [A second supplier, A month of stock]', 2],
  ])('work in %s too', (layout, items, count) => {
    const fields = `layout: ${layout}\ntitle: Plant\nlook: text\n${items}\n${lines(count)}`;
    const { shown, smallest } = keysOf(fields).keys[0]!;
    expect(distinct(['machine-breakdown-title', 'supplier-delay-title'].map((id) => shown[id]?.height))).toHaveLength(1);
    expect(distinct(['spare-parts', 'a-month-of-stock'].map((id) => shown[id]?.height))).toHaveLength(1);
    expect(smallest).toBeGreaterThanOrEqual(20);
    expect(crowdOf(fields)).toEqual([]);
  });

  it('have the size and the left edge of their label also beside a text without points', () => {
    const { shown } = keysOf(`${PAIR}\n${lines(2)}`).keys[0]!;
    expect(shown.rooms).toMatchObject({ x: shown['staff-title']!.x, height: shown['staff-title']!.height });
  });

  it('keep their labels below the size of the title', () => {
    for (const more of ['', '\nbigger: Staff']) {
      const { shown } = keysOf(`${PAIR.replace(', Rooms', ', Rooms [Desks]')}\ntitle: Work\nsize: large${more}\n${lines(2)}`).keys[0]!;
      expect(shown.work!.height).toBeGreaterThan(shown['rooms-title']!.height);
      expect(shown['rooms-title']!.height).toBeGreaterThan(shown.desks!.height);
      // Over words alone, which have more room, the title is larger.
      if (!more) expect(shown.work!.height).toBeLessThan(keysOf('layout: column\nlook: text\nitems: Staff, Rooms\ntitle: Work\nsize: large\nsay: A. / B.').keys[0]!.shown.work!.height);
    }
  });

  it('keep the icon and the tone of their item', () => {
    const { elements } = castSpec(specOf('layout: column\nlook: text\nitems: Delay (truck, warning) [A second supplier]\nsay: A.'));
    expect(elements).toEqual([
      { id: 'delay', tone: 'warning', content: { kind: 'list', titleId: 'delay-title', surface: 'none' } },
      { id: 'delay-icon', parentId: 'delay', tone: 'warning', content: { kind: 'icon', icon: 'lucide:truck' } },
      { id: 'delay-title', parentId: 'delay', tone: 'warning', content: { kind: 'text', text: 'Delay', style: 'title' } },
      { id: 'a-second-supplier', parentId: 'delay', content: { kind: 'text', text: 'A second supplier' } },
    ]);
  });
});

describe('points from picture to picture', () => {
  const first = `${PAIR}\n${lines(2)}`;

  it('come later, one line each, and the picture before has no gap for them', () => {
    const { keys: [before, after], script } = keysOf(first, 'layout: column\nlook: text\nitems: Staff [Pay, Hours, Training], Rooms\nsay: And training.');
    expect(boxesOf(before!.shown)).toEqual(boxesOf(keysOf(first).keys[0]!.shown));
    expect(after!.shown.training).toMatchObject({ x: after!.shown.pay!.x, height: after!.shown.pay!.height });
    expect(after!.shown.training!.y).toBeGreaterThan(after!.shown.hours!.y);
    expect(after!.shown.rooms!.y).toBeGreaterThan(after!.shown.training!.y);
    expect(script.scenes[0]?.steps[1]).toMatchObject({ picture: { body: { inside: { staff: ['training'] } } }, lines: ['And training.'] });
  });

  it('come under an item that had none', () => {
    const plain = 'layout: column\nlook: text\nitems: Staff, Rooms\nsay: A. / B.';
    const spec = specOf(plain, `${PAIR}\n${lines(2)}`);
    const [alone, both] = [specOf(plain), spec].map(drawnWords);
    expect(isDrawnSame(alone![0], both![0])).toBe(true);
    expect(castSpec(spec).pictures.flat()[0]?.items.map(({ drawn }) => drawn)).toEqual(['text, large', 'text, large']);
    expect(Object.keys(keysOf(plain, `${PAIR}\n${lines(2)}`).keys[1]!.shown)).toEqual(expect.arrayContaining(['staff-title', 'pay', 'hours', 'rooms']));
  });

  it('stay when the item is listed without them, and leave when others are listed', () => {
    const { keys } = keysOf(first, 'layout: column\nlook: text\nitems: Staff, Rooms, Tools\nsay: Tools.', 'layout: column\nlook: text\nitems: Staff [Hours], Rooms, Tools\nsay: Hours matter.');
    expect(keys.map(({ shown }) => ['pay', 'hours'].filter((id) => shown[id]))).toEqual([['pay', 'hours'], ['pay', 'hours'], ['hours']]);
  });

  it('are gone where the item stands as its text, and can be zoomed into', () => {
    expect(Object.keys(keysOf(first, 'layout: row\nlook: text\nitems: Staff, Tools\nsay: Tools.').keys[1]!.shown)).toEqual(['staff-title', 'tools']);
    const zoomed = [first, 'via: zoom into Staff\nlayout: column\nlook: text\nitems: Pay, Hours\nsay: Look.', 'via: back\nsay: So.'];
    const { keys, script } = keysOf(...zoomed);
    expect(script.scenes[0]?.steps.map(({ verb }) => verb)).toEqual(['place', 'zoom', 'place', 'back']);
    expect(Object.keys(keys[1]!.shown)).toEqual(['staff-title', 'pay', 'hours']);
    expect(crowdOf(...zoomed)).toEqual([]);
  });

  it('go dim and stay bright with their item', () => {
    const { keys: [before, lit] } = keysOf(`${FINDINGS}${lines(3)}`, 'items: Unclear timetables\nothers: dim\nsay: This one.');
    const opacity = (id: string): number => lit!.shown[id]!.opacity;
    expect(['unclear-timetables-title', 'late-changes', 'no-shared-calendar', 'findings'].map(opacity)).toEqual([1, 1, 1, 1]);
    for (const id of ['too-much-paperwork-title', 'duplicate-forms', 'covering-for-absent-colleagues']) expect(opacity(id)).toBeCloseTo(0.4);
    expect(boxesOf(lit!.shown)).toEqual(boxesOf(before!.shown));
    // One point keeps its whole list bright.
    expect(castSpec(specOf(`${FINDINGS}${lines(3)}`, 'items: Late changes\nothers: dim\nsay: This one.')).pictures.flat()[1]?.dimmed).toEqual(['too-much-paperwork', 'not-enough-planning-time']);
  });
});

describe('what a spec with points is told', () => {
  it.each([
    ['a caption on the item', 'layout: column\nlook: text\nitems: A — first [B], C', '"A" can\'t have a caption, as it has points under it; write it as a point'],
    ['a status on the item', 'layout: column\nlook: text\nitems: A (done) [B], C', '"A" can\'t have a status, as it has points under it; leave it out, or say it in a point'],
    ['numbers', 'layout: column\nlook: text\nnumbers: yes\nitems: A [B], C [D]', '"A", "C" have points under them and can\'t have a number; leave numbers out'],
  ])('%s', (_name, fields, issue) => {
    expect(issuesOf(`${fields}\nreveal: together\nsay: A.`)).toEqual([`1.1 (column): ${issue}`]);
  });

  it('that a point has no caption or status', () => {
    expect(issuesOf('layout: column\nlook: text\nitems: A [B — first, C (done)]\nsay: A.')).toEqual([
      '1.1 (column): "B" is a point and can\'t have a caption; leave it out, or write it in the point',
      '1.1 (column): "C" is a point and can\'t have a status; leave it out, or write it in the point',
    ]);
  });

  it('once per element, in a draft and in a revision, and no list becomes a card', () => {
    const marked = ['layout: column\nlook: text\nitems: A — first [B (done)], C\nreveal: together\nsay: A.', 'layout: column\nlook: text\nitems: A — first [B (done)], C, D\nsay: D.'];
    const issues = [
      '1.1 (column): "A" can\'t have a caption, as it has points under it; write it as a point',
      '1.1 (column): "B" is a point and can\'t have a status; leave it out, or write it in the point',
    ];
    for (const kind of ['draft', 'revision'] as const) {
      expect(checkSpecDraft(JSON.stringify(toDraft(specOf(...marked))), undefined, kind).issues.sort()).toEqual(issues);
    }
    const later = ['layout: column\nlook: text\nitems: A — first, C\nsay: A. / C.', 'layout: column\nlook: text\nitems: A [B], C\nsay: B.'];
    expect(issuesOf(...later)).toEqual(['1.1 (column): "A" can\'t have a caption, as it has points under it in 1.2; write it as a point']);
  });

  it('that too many points can\'t be read', () => {
    const four = (name: string): string => `${name} [${[1, 2, 3, 4].map((index) => `${name}${index}`).join(', ')}]`;
    const [a, b, c, d] = ['A', 'B', 'C', 'D'].map(four);
    expect(issuesOf(`layout: column\nlook: text\nitems: ${a}, ${b}, ${c}, ${d}\n${lines(4)}`)).toEqual(['1.1 (column): 4 items with 16 points under one another can\'t be read; use columns, or fewer points']);
    expect(issuesOf(`layout: columns\nlook: text\ncolumns: ${a}, ${b} | ${c}, ${d}\n${lines(4)}`)).toEqual([]);
    expect(issuesOf(`layout: columns\nlook: text\ncolumns: ${a}, ${b}, ${c}, ${d} | E\n${lines(5)}`)).toEqual(['1.1 (columns): 4 items with 16 points under one another can\'t be read; use fewer points']);
  });

  it('that a box or a card can\'t become a text with points', () => {
    const points = 'layout: column\nlook: text\nitems: A [B]\nsay: A.';
    expect(issuesOf('layout: column\nlook: container\nitems: A [B]\nsay: A.', points)).toContain('1.2: "A" is container in 1.1 and can\'t become a text with points while it stays on screen; use one look for both');
    expect(issuesOf(points, 'layout: column\nlook: icon-label\nitems: A, C\nsay: A.')).toEqual(['1.2: "A" is a text with points in 1.1 and can\'t become icon-label while it stays on screen; use one look for both']);
  });

  it('that a layout other than a list needs boxes', () => {
    expect(issuesOf('layout: row\nlook: text\nitems: A [B], C\nsay: A. / B.')).toEqual([expect.stringContaining('"A" has sub-items, which only a box can hold; use look container')]);
  });
});

describe('drafts and revisions', () => {
  const sayOf = (...snapshots: string[]) => checkSpecDraft(JSON.stringify(toDraft(specOf(...snapshots)))).spec?.scenes[0]?.snapshots.map(({ say }) => say);

  it('keep one line per point, and join the lines of a single new one', () => {
    expect(sayOf('layout: column\nlook: text\nitems: A [B, C]\nsay: One. / Two.', 'layout: column\nlook: text\nitems: A [B, C, D]\nsay: Three. / Four.')).toEqual([['One.', 'Two.'], ['Three. Four.']]);
  });

  it('see a point that is added as another picture, and none in those around it', () => {
    const [plain, full] = [`${PAIR}\n${lines(2)}`, `layout: column\nlook: text\nitems: Staff [Pay, Hours, Training], Rooms\n${lines(2)}`];
    const kept = (before: string[], after: string[]): string[] => keptIssues(specOf(...before), specOf(...after), { notes: [{ scene: 1, snapshot: 2, note: 'Add training' }], approved: [{ scene: 1, snapshot: 1 }] });
    const next = 'layout: column\nlook: text\nitems: Staff, Rooms, Tools\nsay: Tools.';
    expect(kept([plain, next], [full, next])).toEqual([expect.stringContaining('is approved; return it exactly as it was')]);
    expect(kept([plain, next], [plain, 'layout: column\nlook: text\nitems: Staff [Pay, Hours, Training], Rooms, Tools\nsay: Training. / Tools.'])).toEqual([]);
  });
});

it('sub-items without look: text stay a box with cards', () => {
  for (const layout of ['column', 'row']) {
    const { elements } = castSpec(specOf(`layout: ${layout}\nitems: A [B], C\nsay: A. / B.`));
    expect(elements.map(({ id, content }) => [id, content.kind])).toEqual([['a', 'group'], ['a-title', 'text'], ['c', 'card'], ['b', 'card']]);
  }
});
