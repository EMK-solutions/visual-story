import { describe, expect, it } from 'vitest';
import { bodyItems, layoutOf, type SpecItem, type SpecKeySnapshot, type StoryboardSpec } from '../index';
import { SPEC_FIELDS } from '../spec-fields';
import { formatSpecItem, parseSpecItem, splitOutside } from '../spec-items';
import { formatStoryboardSpec, parseStoryboardSpec } from '../storyboard-spec';

const HEAD = '# Test\n\n## Scene\n### Key snapshot: one\n';
const ONE_LINE = '- say: One line.';

function parsed(text: string): StoryboardSpec {
  const result = parseStoryboardSpec(text);
  if (!result.ok) throw new Error(result.issues.join('\n'));
  return result.spec;
}

/** The one key snapshot these field lines describe. */
function snapshotOf(fields: string): SpecKeySnapshot {
  return parsed(`${HEAD}${fields}`).scenes[0]!.snapshots[0]!;
}

const specOf = (snapshot: SpecKeySnapshot): StoryboardSpec => ({ title: 'Test', scenes: [{ title: 'Scene', snapshots: [snapshot] }] });
const roundTrip = (snapshot: SpecKeySnapshot): SpecKeySnapshot => parsed(formatStoryboardSpec(specOf(snapshot))).scenes[0]!.snapshots[0]!;
const labels = (items: readonly SpecItem[] = []): string[] => items.map((item) => item.label);
const item = (label: string, icon?: string): SpecItem => ({ label, ...(icon ? { icon: `lucide:${icon}` } : {}) });

const RULES = [item('Outages first', 'siren'), item('Paying customers', 'credit-card'), item('Bugs before questions', 'bug')];
const RULE_ITEMS = '- items: Outages first (siren), Paying customers (credit-card), Bugs before questions (bug)';

describe('the examples of the vocabulary', () => {
  const examples: Array<[name: string, fields: string, expected: Omit<SpecKeySnapshot, 'name' | 'say'>]> = [
    [
      'columns with a title',
      `- title: AI Media Library
- layout: columns
- columns: Face detection (scan-face), Search (search) | Analysis (chart-bar), Data extraction (database)
- widths: 50%, 50%
- others: leave
- look: icon-top · reveal: one by one · lines: no`,
      {
        title: [item('AI Media Library')],
        layout: 'columns',
        items: [],
        columns: [
          [item('Face detection', 'scan-face'), item('Search', 'search')],
          [item('Analysis', 'chart-bar'), item('Data extraction', 'database')],
        ],
        widths: [50, 50],
        others: 'leave',
        look: 'icon-top',
        reveal: 'one-by-one',
        lines: false,
      },
    ],
    ['no title', `- title: none\n- layout: column\n${RULE_ITEMS}`, { layout: 'column', items: RULES }],
    ['a title text', `- title: How we triage\n- layout: column\n${RULE_ITEMS}`, { title: [item('How we triage')], layout: 'column', items: RULES }],
    [
      'three title items',
      '- title: Q1 (calendar), Q2 (calendar), Q3 (calendar)\n- title-layout: row\n- layout: row\n- items: Hire (users), Build (hammer), Launch (rocket)',
      {
        title: [item('Q1', 'calendar'), item('Q2', 'calendar'), item('Q3', 'calendar')],
        titleLayout: 'row',
        layout: 'row',
        items: [item('Hire', 'users'), item('Build', 'hammer'), item('Launch', 'rocket')],
      },
    ],
    [
      'others that stay',
      '- others: keep\n- layout: column\n- items: Pilot (flask-conical), Rollout (rocket)',
      { others: 'keep', layout: 'column', items: [item('Pilot', 'flask-conical'), item('Rollout', 'rocket')] },
    ],
    [
      'quadrants',
      `- title: none
- layout: grid
- items: Marketing (megaphone), Sales (handshake), Operations (settings), Finance (wallet)
- at: Marketing top-left, Sales bottom-left, Operations top-right, Finance bottom-right
- look: icon-bare · size: large`,
      {
        layout: 'grid',
        items: [item('Marketing', 'megaphone'), item('Sales', 'handshake'), item('Operations', 'settings'), item('Finance', 'wallet')],
        at: [
          { label: 'Marketing', cell: 'top-left' },
          { label: 'Sales', cell: 'bottom-left' },
          { label: 'Operations', cell: 'top-right' },
          { label: 'Finance', cell: 'bottom-right' },
        ],
        look: 'icon-bare',
        size: 'large',
      },
    ],
  ];

  it.each(examples)('%s', (_name, fields, expected) => {
    const snapshot = snapshotOf(`${fields}\n${ONE_LINE}`);
    expect(snapshot).toStrictEqual({ name: 'one', say: ['One line.'], ...expected });
    expect(roundTrip(snapshot)).toStrictEqual(snapshot);
  });
});

describe('items', () => {
  const items = (value: string) => snapshotOf(`- items: ${value}\n${ONE_LINE}`).items;

  it('splits at commas, but not in a number, in quotes or in brackets', () => {
    expect(labels(items('10,000 visitors, Sales'))).toEqual(['10,000 visitors', 'Sales']);
    expect(labels(items('1,200,000 users, 3'))).toEqual(['1,200,000 users', '3']);
    expect(labels(items('1,2'))).toEqual(['1', '2']);
    expect(items('"Faster, cheaper" (zap), Safe (lock, accent)')).toEqual([item('Faster, cheaper', 'zap'), { ...item('Safe', 'lock'), tone: 'accent' }]);
    expect(splitOutside('a | "b | c" | d [e | f]', '|')).toEqual(['a', '"b | c"', 'd [e | f]']);
  });

  it('reads sub-items with their icons', () => {
    expect(items('Findings (search) [Slow onboarding (clock), Unclear pricing], Next')).toEqual([
      { ...item('Findings', 'search'), subItems: [item('Slow onboarding', 'clock'), item('Unclear pricing')] },
      item('Next'),
    ]);
  });

  it('writes quotes only where they are needed', () => {
    const written = (label: string) => formatSpecItem({ label, icon: 'lucide:zap' });
    expect(written('10,000 visitors')).toBe('10,000 visitors (zap)');
    for (const label of ['Faster, cheaper', 'Plan (draft)', 'A [b]', 'Either | or', 'Now — later', 'Now · later', '#1 choice', 'none', '1,2']) {
      expect(written(label)).toBe(`"${label}" (zap)`);
      expect(parseSpecItem(written(label))).toEqual({ item: { label, icon: 'lucide:zap' } });
    }
  });
});

describe('fields', () => {
  it('takes the text name and the JSON name, in any case', () => {
    const kebab = snapshotOf(`- Title-Layout: grid\n- MAIN-LOOK: icon bare\n- grid: 3 columns\n${ONE_LINE}`);
    expect(kebab).toMatchObject({ titleLayout: 'grid', mainLook: 'icon-bare', gridColumns: 3 });
    expect(snapshotOf(`- titleLayout: grid\n- mainLook: icon-bare\n- gridColumns: 3\n${ONE_LINE}`)).toEqual(kebab);
  });

  it('reads rows of different lengths', () => {
    expect(snapshotOf(`- rows: Plan, Build | Run, Watch, Learn\n${ONE_LINE}`).rows?.map(labels)).toEqual([['Plan', 'Build'], ['Run', 'Watch', 'Learn']]);
  });

  it('reads percentages with and without the sign', () => {
    expect(snapshotOf(`- widths: 20, 80%\n- heights: 33.3 %, 66.7\n${ONE_LINE}`)).toMatchObject({ widths: [20, 80], heights: [33.3, 66.7] });
  });

  it('reads the cell as the last word of an entry, or the last two', () => {
    expect(snapshotOf(`- at: Alerts top-right, "Faster, cheaper" left, Big news bottom left, "Over the top" right\n${ONE_LINE}`).at).toEqual([
      { label: 'Alerts', cell: 'top-right' },
      { label: 'Faster, cheaper', cell: 'left' },
      { label: 'Big news', cell: 'bottom-left' },
      { label: 'Over the top', cell: 'right' },
    ]);
  });

  it('splits fields at " · " outside quotes, and leaves a say line as it is', () => {
    const snapshot = snapshotOf('- size: small · items: "Now · later" (clock), Done · lines: yes · say: One · reveal: "two, (three');
    expect(snapshot).toMatchObject({ size: 'small', lines: true, say: ['One · reveal: "two, (three'] });
    expect(snapshot).not.toHaveProperty('reveal');
    expect(labels(snapshot.items)).toEqual(['Now · later', 'Done']);
    expect(roundTrip(snapshot)).toEqual(snapshot);
  });

  it('gives back every field it writes', () => {
    const every: Required<SpecKeySnapshot> = {
      via: { move: 'zoom', into: 'Sales' },
      name: 'everything',
      layout: 'grid',
      pattern: 'zoom-into',
      title: [{ ...item('none'), tone: 'accent' }, item('Plan, build', 'hammer')],
      titleLayout: 'columns',
      main: item('A · B', 'box'),
      mainLook: 'icon-top',
      items: [{ ...item('Over the top', 'mountain'), tone: 'warning', subItems: [item('Sub, one', 'bug'), item('Two')] }, item('1,500 seats')],
      columns: [[item('a')], [item('b'), item('c | d')]],
      rows: [[item('a'), item('b')], [item('c')]],
      gridColumns: 4,
      widths: [12.5, 87.5],
      heights: [40, 60],
      at: [{ label: 'Over the top', cell: 'left' }, { label: '1,500 seats', cell: 'center' }],
      others: 'keep',
      look: 'container',
      size: 'hero',
      bigger: 'Plan, build',
      reveal: 'typing',
      lines: false,
      say: ['First · with a dot.', '- Second.'],
    };
    expect(Object.keys(every).sort()).toEqual([...SPEC_FIELDS.map((field) => field.key), 'name', 'say'].sort());
    expect(roundTrip(every)).toStrictEqual(every);
  });
});

describe('issues', () => {
  it.each<[string, string, RegExp]>([
    ['a bad cell', '- at: Alerts middle', /^line 5: at "Alerts middle" does not end in a cell; write the label and one of top-left, top, /],
    ['a bad percentage', '- widths: 20%, wide', /^line 5: widths "wide" is not a percentage; write one per track, like 25%, 75%$/],
    ['an unclosed quote', '- items: "Faster, cheaper (zap)', /^line 5: items a quote \("\) in .* is not closed$/],
    ['an unclosed bracket', '- items: Findings [Slow, Unclear', /^line 5: items a "\[" in "Findings \[Slow, Unclear" has no "\]"$/],
    ['an unclosed bracket in a column', '- columns: Now (clock | Later', /^line 5: columns a "\(" in .* has no "\)"$/],
    ['an unknown field', '- colour: red', /^line 5: unknown field "colour"$/],
    ['a later field', '- headers: Q1, Q2', /^line 5: "headers" arrives in KL4$/],
    ['an unknown via', '- via: fly over', /^line 5: via "fly over" is not one of in place, zoom into <label>, move on, back$/],
    ['a zoom without a label', '- via: zoom into', /^line 5: via "zoom into" is not one of/],
    ['a later layout', '- layout: timeline', /^line 5: layout "timeline" arrives in KL5$/],
    ['a later look', '- look: stat', /^line 5: look "stat" arrives in KL4$/],
    ['a later value of others', '- others: dim', /^line 5: others "dim" arrives in KL4$/],
    ['an unknown layout', '- layout: circle', /^line 5: layout "circle" is not one of center, row, column, columns, grid, sidebar, ring$/],
    ['too many grid columns', '- grid: 7 columns', /^line 5: grid "7 columns" is not like "3 columns"; a grid has 2 to 4 columns$/],
    ['sub-items of sub-items', '- items: A [B [C]]', /^line 5: items "B" is already a sub-item; sub-items go one level deep$/],
    ['sub-items in the title', '- title: Plan [Build]', /^line 5: title "Plan" can't hold \[sub-items\] here; only body items can$/],
    ['an item without a label', '- items: (zap), Sales', /^line 5: items the item \(zap\) has no label/],
    ['words after a quoted label', '- items: "Faster" and better', /^line 5: items "and better" after "Faster" can't be read/],
  ])('%s', (_name, line, message) => {
    const result = parseStoryboardSpec(`${HEAD}${line}\n${ONE_LINE}`);
    expect(result.ok ? [] : result.issues).toEqual([expect.stringMatching(message)]);
  });
});

describe('layoutOf and bodyItems', () => {
  const base: SpecKeySnapshot = { items: [], say: ['Go.'] };
  const some = (count: number) => Array.from({ length: count }, (_, index) => item(`I${index}`));

  it.each<[string, Partial<SpecKeySnapshot>, string | undefined]>([
    ['the layout it names', { layout: 'ring', items: some(1) }, 'ring'],
    ['columns', { columns: [some(1)] }, 'columns'],
    ['rows', { rows: [some(1)] }, 'grid'],
    ['a grid', { items: some(2), gridColumns: 2 }, 'grid'],
    ['cells', { items: some(1), at: [{ label: 'I0', cell: 'top' }] }, 'grid'],
    ['one item', { items: some(1) }, 'center'],
    ['four items', { items: some(4) }, 'row'],
    ['five items', { items: some(5) }, 'grid'],
    ['a main element', { main: item('Hub'), items: some(3) }, undefined],
    ['a zoom that lists nothing', { via: { move: 'zoom', into: 'I0' } }, undefined],
    ['nothing', {}, undefined],
  ])('picks the layout from %s', (_name, fields, layout) => {
    expect(layoutOf({ ...base, ...fields })).toBe(layout);
  });

  it('lists the body items in reveal order, without main', () => {
    expect(labels(bodyItems({ ...base, main: item('Hub'), items: [item('a'), item('b')] }))).toEqual(['a', 'b']);
    expect(labels(bodyItems({ ...base, columns: [[item('a'), item('b')], [item('c')]] }))).toEqual(['a', 'b', 'c']);
    expect(labels(bodyItems({ ...base, rows: [[item('c')], [item('a')]] }))).toEqual(['c', 'a']);
  });
});
