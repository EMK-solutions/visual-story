import { describe, expect, it } from 'vitest';
import { parseStoryboardSpec } from '../storyboard-spec';
import { compileStoryboardSpec } from '../verbs/from-spec';

/** Each string is one key snapshot: its fields, one per line. `say` is the number of its say lines. */
function issuesOf(...snapshots: Array<[fields: string, say: number] | string>): string[] {
  const body = snapshots.map((each) => {
    const [fields, say] = typeof each === 'string' ? [each, 1] : each;
    const lines = fields.trim().split('\n').map((line) => `- ${line.trim()}`);
    return ['### Key snapshot', ...lines, '- say:', ...Array.from({ length: say }, (_, index) => `  - Line ${index + 1}.`)].join('\n');
  });
  const parsed = parseStoryboardSpec(`# T\n## S\n${body.join('\n')}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return compileStoryboardSpec(parsed.spec).issues;
}

const RING = 'layout: ring\nmain: Hub (star)\nitems: A, B\nreveal: together';

describe('field checks', () => {
  it.each<[string, string, number, string]>([
    ['main without a layout', 'main: Hub\nitems: A', 1, '1.1: say where main goes: layout sidebar (left) or ring (centre)'],
    ['a ring without main', 'layout: ring\nitems: A, B\nreveal: together', 1, '1.1 (ring): layout ring needs main: the element in the centre'],
    ['a sidebar without main', 'layout: sidebar\nitems: A', 1, '1.1 (sidebar): layout sidebar needs main: the element on the left'],
    ['a ring of one', 'layout: ring\nmain: Hub\nitems: A', 1, '1.1 (ring): a ring needs at least two items; use sidebar for one'],
    ['a full center', 'layout: center\nitems: A, B, C\nreveal: together', 1, '1.1 (center): center shows exactly one item, not 3; use row or column'],
    ['an empty row', 'layout: row\ntitle: T', 1, '1.1 (row): row needs items'],
    ['both lists', 'layout: columns\ncolumns: A | B\nitems: C\nreveal: together', 1, '1.1 (columns): give columns or items, not both'],
    ['a field not read', `${RING}\nwidths: 50%, 50%`, 1, '1.1 (ring): "widths" does nothing in layout ring; leave it out, or use row, columns, grid or sidebar'],
    ['a layout and a pattern', 'layout: row\npattern: zoom-into\nmain: A\nitems: B', 1, '1.1 (zoom-into): give layout: row or pattern: zoom-into, not both'],
    ['a count of widths', 'layout: columns\ncolumns: A | B, C | D\nwidths: 50%, 50%\nreveal: together', 1, '1.1 (columns): widths has 2 values for 3 columns ("A", "B", "D"); give one per column'],
    ['a sum of widths', 'layout: row\nitems: A, B\nwidths: 50%, 40%\nreveal: together', 1, '1.1 (row): widths add up to 90%, not 100%'],
    ['a small height', 'layout: grid\nrows: A | B, C\nheights: 5%, 95%\nreveal: together', 1, '1.1 (grid): 5% in heights is too small; give every row at least 10%'],
    ['a long row', 'layout: grid\nrows: A, B, C | D\ngrid: 2\nreveal: together', 1, '1.1 (grid): a row of 3 items does not fit gridColumns 2; leave out gridColumns'],
    ['an unknown label in at', 'layout: grid\nitems: A, B\nat: C top-left\nreveal: together', 1, '1.1 (grid): "C" in at is not in items; use one of "A", "B"'],
    ['two items in a cell', 'layout: grid\nitems: A, B\nat: A top-left, B top-left\nreveal: together', 1, '1.1 (grid): "A" and "B" are both in top-left; give each its own cell'],
    ['one item in two cells', 'layout: grid\nitems: A, B\nat: A top-left, A top-right\nreveal: together', 1, '1.1 (grid): "A" has two cells in at; give it one'],
    ['at with rows', 'layout: grid\nrows: A | B\nat: A top-left\nreveal: together', 1, '1.1 (grid): at places the items itself; leave out rows'],
    ['more items than cells', 'layout: grid\nitems: A, B, C, D, E\nat: A top-left\nreveal: together', 1, '1.1 (grid): 5 items for 4 cells; name a cell such as center or top too, for 3 by 3 cells, or list fewer items'],
    ['a title layout for one item', 'title: T\ntitle-layout: grid\nitems: A, B\nreveal: together', 1, '1.1 (row): titleLayout needs a title of two or more items, not 1; leave it out'],
    ['typing in a row', 'items: A, B\nreveal: typing\nlook: text', 2, '1.1 (row): reveal typing needs layout center, look text and one new item; leave reveal out'],
    ['sub-items without a box', 'items: A [B], C\nlook: text', 3, '1.1 (row): "A" has sub-items, which only a box can hold; use look container, or leave look out'],
    ['a look without an icon', 'items: Sales, B (star)\nlook: icon-bare\nreveal: together', 1, '1.1 (row): "Sales" has look icon-bare but no icon'],
    ['an element to zoom into that is not there', 'pattern: zoom-into\nmain: A (star)\nitems: B', 1, '1.1 (zoom-into): "A" is not on screen; main names an element of the key snapshot before'],
  ])('refuses %s', (_name, fields, say, issue) => {
    expect(issuesOf([fields, say])[0]).toEqual(issue);
  });

  it('lets defaults and lines: no pass where they do nothing', () => {
    expect(issuesOf('items: A, B\nlines: no\nothers: leave\nsize: normal\nreveal: together')).toEqual([]);
  });

  it('refuses a zoom that brings in what is there, or keeps an icon that is not', () => {
    expect(issuesOf(['items: A (star), B', 2], 'pattern: zoom-into\nmain: A\nitems: B')).toEqual(['1.2 (zoom-into): "B" is already on screen; zoom-into brings in new items']);
    expect(issuesOf(['items: A, B', 2], ['pattern: rail-detail\nmain: A\nitems: C', 2])).toEqual(['1.2 (rail-detail): "A" has no icon to keep at the side; use layout sidebar']);
  });
});

describe('say lines', () => {
  it.each<[string, Array<[string, number]>, string]>([
    ['too few', [['items: A, B, C', 2]], '1.1 (row): 2 say lines for 3 new items; write one each, in this order: "A", "B", "C"'],
    ['one item', [['layout: center\nitems: A', 2]], '1.1 (center): 2 say lines for 1 new item; write one for "A"'],
    ['sub-items', [['items: A [B, C], D', 5]], '1.1 (row): 5 say lines; write 2 lines, one per item with all it holds: "A", "D"; or 4 lines, one per item and sub-item, in this order: "A", "B", "C", "D"'],
    ['one box', [['items: A [B, C]', 4]], '1.1 (center): 4 say lines; write 1 line for "A" with all it holds; or 3 lines, one per item and sub-item, in this order: "A", "B", "C"'],
    ['boxes on screen', [['items: A, B\nlook: box', 2], ['items: A [C, D], B [E, F]', 3]], '1.2 (row): 3 say lines; write 2 lines, one per item with all it holds: "A", "B"; or 4 lines, one per item and sub-item, in this order: "C", "D", "E", "F"'],
    ['kept items', [['items: A, B', 2], ['items: A, B, C, D', 4]], '1.2 (row): 4 say lines for 2 new items; write one each, in this order: "C", "D". "A", "B" are already on screen and get no line'],
    ['together', [['items: A, B\nreveal: together', 2]], '1.1 (row): reveal together takes 1 say line, not 2'],
    ['nothing new', [['items: A, B', 2], ['layout: column\nitems: A, B', 2]], '1.2 (column): nothing is new here, so it takes 1 say line, not 2'],
    ['zoom-into', [['items: A (star), B', 2], ['pattern: zoom-into\nmain: A\nitems: C, D', 2]], '1.2 (zoom-into): zoom-into takes 1 say line, not 2'],
    ['rail-detail', [['items: A (star), B', 2], ['pattern: rail-detail\nmain: A\nitems: C, D', 2]], '1.2 (rail-detail): 2 say lines, but rail-detail takes 3: one for the move, then one each for "C", "D"'],
  ])('counts them: %s', (_name, snapshots, issue) => {
    expect(issuesOf(...snapshots)).toEqual([issue]);
  });
});

describe('say lines of boxes', () => {
  it.each([
    ['a line per box', 2],
    ['a line per sub-item', 4],
    ['a line per box and sub-item', 6],
  ])('takes %s', (_name, lines) => {
    expect(issuesOf(['columns: A [B, C] | D [E, F]', lines])).toEqual([]);
  });
});

describe('at with gridColumns', () => {
  const tiles = (cells: string, columns: number): string[] => issuesOf(`layout: grid\nitems: A, B, C\nat: ${cells}\ngrid: ${columns}\nreveal: together`);

  it('lets a number of columns pass that says what the cells say, and refuses another', () => {
    expect(tiles('A top-right', 2)).toEqual([]);
    expect(tiles('A center', 3)).toEqual([]);
    expect(tiles('A top-right', 4)).toEqual(['1.1 (grid): at places the items itself; leave out gridColumns']);
  });
});

describe('key snapshots next to each other', () => {
  it('refuses a build-up cut into one-item steps, not one added item', () => {
    const steps: Array<[string, number]> = [['items: A, B', 2], ['items: A, B, C', 1], ['items: A, B, C, D', 1]];
    expect(issuesOf(...steps)).toEqual(['1.2 and 1.3 each add one item to 1.1; put all items in one key snapshot, with one say line each']);
    expect(issuesOf(...steps.slice(0, 2))).toEqual([]);
    const boxes: Array<[string, number]> = [['items: A, B\nlook: box', 2], ['items: A, B, C\nlook: box', 1], ['items: A, B, C, D\nlook: box', 1]];
    expect(issuesOf(...boxes)).toEqual([]);
  });

  it('refuses the same picture twice, not one whose others leave', () => {
    expect(issuesOf(['items: A, B', 2], 'items: A, B')).toEqual(['1.2 (row): this is the same picture as 1.1; remove it, or change what it shows']);
    expect(issuesOf(['items: A, B', 2], ['title: T\nitems: A, B\nsize: large', 1])).toEqual([]);
    const corner = 'layout: grid\nitems: Logo (star)\nat: Logo bottom-right\nlook: icon\nsize: small';
    expect(issuesOf(corner, ['items: A, B\nothers: keep', 2], 'items: A, B')).toEqual([]);
  });
});

describe('patterns of the first format', () => {
  it.each([
    ['intro', 'layout: center'],
    ['title-and-columns', 'layout: columns'],
    ['grid-catalogue', 'layout: grid'],
    ['hub-and-spoke', 'layout: ring'],
    ['regroup-circle', 'layout: ring'],
    ['text-boxes', 'look: box'],
    ['text-to-containers', 'look: container'],
    ['boxes-side-by-side', 'look: container'],
  ])('names what replaces %s, and nothing else', (pattern, instead) => {
    const issues = issuesOf([`pattern: ${pattern}\nmain: A\nitems: B, C`, 5]);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain(`1.1: pattern "${pattern}" is gone; use `);
    expect(issues[0]).toContain(instead);
  });

  it('lists the layouts for a name nobody knows', () => {
    expect(issuesOf('pattern: spiral\nitems: A, B')).toEqual(['1.1: pattern "spiral" does not exist; use layout: center, row, column, columns, grid, sidebar, ring']);
  });
});

describe('what does not fit', () => {
  const crowd = (prefix: string): string => `layout: column\nreveal: together\nitems: ${Array.from({ length: 10 }, (_, index) => `${prefix} ${index + 1}`).join(', ')}`;

  it('names every picture that does not fit in one round, in spec words', () => {
    const issues = issuesOf(crowd('Task'), 'layout: center\nitems: Pause', crowd('Goal'));
    expect(issues).toHaveLength(2);
    expect(issues[0]).toMatch(/^1\.1 \(column\): 10 items do not fit in a column: "Task 1" would be \d+% of its size/);
    expect(issues[1]).toMatch(/^1\.3 \(column\): 10 items do not fit in a column: "Goal 1"/);
  });

  it('says labels, not ids or engine words', () => {
    const issues = [...issuesOf(crowd('Big Task')), ...issuesOf(['layout: grid\nitems: Big Logo (star)\nat: Big Logo center\nsize: hero', 1], [`${crowd('Goal')}\nothers: keep`, 1])];
    expect(issues.length).toBeGreaterThan(1);
    for (const issue of issues) expect(issue).not.toMatch(/"place"|big-logo|big-task|mainScale|inside|explain|regroup|scenes\./);
  });
});
