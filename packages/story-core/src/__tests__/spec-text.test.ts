import { describe, expect, it } from 'vitest';
import { compileStoryboardSpec, layoutOf, type SpecItem, type SpecKeySnapshot, type StoryboardSpec } from '../index';
import { SPEC_FIELDS } from '../spec-fields';
import { formatSpecItem, parseSpecItem, splitOutside } from '../spec-items';
import { bodyItems, bodyLists, formatStoryboardSpec, mainOf, parseStoryboardSpec } from '../storyboard-spec';
import { FEATURES } from '../verbs/features';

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
      headers: [item('Now, then'), item('Later')],
      gridColumns: 4,
      widths: [12.5, 87.5],
      heights: [40, 60],
      at: [{ label: 'Over the top', cell: 'left' }, { label: '1,500 seats', cell: 'center' }],
      direction: 'down',
      numbers: false,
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
    ['an unknown via', '- via: fly over', /^line 5: via "fly over" is not one of in place, zoom into <label>, move on, back$/],
    ['a zoom without a label', '- via: zoom into', /^line 5: via "zoom into" is not one of/],
    ['an unknown direction', '- direction: up', /^line 5: direction "up" is not one of across, down$/],
    ['numbers that are no yes or no', '- numbers: 3', /^line 5: numbers "3" is not one of yes, no$/],
    ['a dash without a caption', '- items: Sales (tag) —, Plan', /^line 5: items "Sales" has no caption after the "—"; write Label \(icon\) — caption$/],
    ['an icon after the caption', '- items: Sales — 5 a day (tag)', /^line 5: items the caption 5 a day \(tag\) of "Sales" holds a bracket; write the icon before the "—", or the caption in quotes$/],
    ['words after a quoted caption', '- items: Sales — "5, or 6" a day', /^line 5: items "a day" after the caption "5, or 6" can't be read; write Label \(icon\) — "caption"$/],
    ['an unknown layout', '- layout: circle', /^line 5: layout "circle" is not one of center, row, column, columns, grid, sidebar, ring, sequence, timeline, tree, compare, sides, cycle$/],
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

describe('caption and status', () => {
  const sameTwice = (written: string, read: SpecItem): void => {
    expect(parseSpecItem(written)).toEqual({ item: read });
    expect(formatSpecItem(read)).toBe(written);
  };

  it.each<[string, string, SpecItem]>([
    ['a caption', 'Maria (user) — Head of People', { ...item('Maria', 'user'), caption: 'Head of People' }],
    ['a caption without an icon', 'Maria — Head of People', { label: 'Maria', caption: 'Head of People' }],
    ['a status', 'Servers (server, done)', { ...item('Servers', 'server'), status: 'done' }],
    ['icon, tone and status', 'Databases (database, warning, blocked)', { ...item('Databases', 'database'), tone: 'warning', status: 'blocked' }],
    ['a status alone', 'Tests (in-progress)', { label: 'Tests', status: 'in-progress' }],
    ['all at once', 'Apps (box, accent, todo) — 12 left [Mail (mail, done) — by Ann, Chat]', { ...item('Apps', 'box'), tone: 'accent', status: 'todo', caption: '12 left', subItems: [{ ...item('Mail', 'mail'), status: 'done', caption: 'by Ann' }, item('Chat')] }],
    ['quotes on both sides', '"Basic, yearly" (tag) — "5 dollars, paid once"', { ...item('Basic, yearly', 'tag'), caption: '5 dollars, paid once' }],
    ['a comma in a number', 'Seats — 10,000 in use', { label: 'Seats', caption: '10,000 in use' }],
  ])('reads and writes %s', (_name, written, read) => sameTwice(written, read));

  it('puts a caption with a syntax character in quotes', () => {
    for (const caption of ['a, b', 'a (b)', 'a [b]', 'a | b', 'a · b', 'a — b']) sameTwice(`Sales — "${caption}"`, { label: 'Sales', caption });
    sameTwice('Sales — #1 in May', { label: 'Sales', caption: '#1 in May' });
  });

  it('reads the status in any place, and "in progress" in two words', () => {
    expect(parseSpecItem('Databases (blocked, database, warning)')).toEqual(parseSpecItem('Databases (database, warning, blocked)'));
    expect(parseSpecItem('Tests (bug, in progress)')).toEqual({ item: { ...item('Tests', 'bug'), status: 'in-progress' } });
    for (const [word, status] of [['Done', 'done'], ['In progress', 'in-progress'], ['To do', 'todo'], ['Blocked', 'blocked']]) expect(parseSpecItem(`Tests (bug, ${word})`)).toEqual({ item: { ...item('Tests', 'bug'), status } });
  });

  it('leaves hyphens and a dash without spaces in the label', () => {
    for (const label of ['Follow-up', 'Plan - draft', '2024–2025', 'Mon—Fri']) expect(parseSpecItem(label)).toEqual({ item: { label } });
  });

  it('reads them on title items, main and headers too', () => {
    const snapshot = snapshotOf(`- title: Q1 (calendar, done) — January\n- main: Dana (user) — Boss\n- headers: Now — today, Next\n- items: A\n${ONE_LINE}`);
    expect(snapshot).toMatchObject({ title: [{ status: 'done', caption: 'January' }], main: { caption: 'Boss' }, headers: [{ label: 'Now', caption: 'today' }, { label: 'Next' }] });
    expect(roundTrip(snapshot)).toStrictEqual(snapshot);
  });

  it('takes an unknown status for an icon, which the check answers', () => {
    const spec = parsed(`${HEAD}- items: Servers (server), Databases (stuck)\n- reveal: together\n${ONE_LINE}`);
    const result = compileStoryboardSpec(spec, { isKnownIcon: (icon) => icon !== 'lucide:stuck' });
    expect(result.issues).toEqual(['1.1: icon "stuck" of "Databases" does not exist']);
  });
});

describe('what uses a feature', () => {
  const issuesOf = (fields: string): string[] => compileStoryboardSpec(parsed(`${HEAD}${fields}\n${ONE_LINE}`)).issues;
  /** A feature, and a key snapshot that uses it. */
  const USES: Readonly<Record<string, string>> = {
    caption: '- layout: row\n- items: Maria (user) — Head of People, Ben',
    status: '- layout: row\n- items: Servers (server, done), Ben',
    numbers: '- layout: column\n- items: A, B\n- numbers: yes',
    'look: stat': '- layout: row\n- items: 12, 14\n- look: stat',
    headers: '- layout: columns\n- columns: A | B\n- headers: Now, Next',
    'others: dim': '- layout: row\n- items: A, B\n- others: dim',
  };

  it('knows a use of every word, wherever an item stands', () => {
    for (const feature of FEATURES.filter(({ name }) => USES[name])) expect(feature.isUsed(snapshotOf(`${USES[feature.name]}\n${ONE_LINE}`))).toBe(true);
    const marked = '(done) — now';
    const caption = FEATURES.find(({ name }) => name === 'caption')!;
    const status = FEATURES.find(({ name }) => name === 'status')!;
    for (const field of [`title: T ${marked}`, `main: M ${marked}`, `columns: A | B ${marked}`, `rows: A | B ${marked}`, `items: A [B ${marked}]`]) {
      for (const feature of [caption, status]) expect(feature.isUsed(snapshotOf(`- ${field}\n${ONE_LINE}`))).toBe(true);
    }
  });

  it('does not mind a field that asks for nothing', () => {
    expect(issuesOf('- layout: center\n- items: A\n- numbers: no · direction: across')).toEqual([]);
    expect(FEATURES.filter((feature) => feature.isUsed(snapshotOf(`- items: A, B\n- numbers: no · others: keep · look: icon\n${ONE_LINE}`)))).toEqual([]);
  });

  it('says what to do with a direction where none is read', () => {
    expect(issuesOf('- layout: center\n- items: A\n- direction: down')).toEqual([expect.stringMatching(/^1\.1 \(center\): "direction" does nothing in layout center; leave it out/)]);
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

  it('puts the main of sides between its inputs and outputs', () => {
    const sides: SpecKeySnapshot = { ...base, layout: 'sides', main: item('App'), columns: [[item('a'), item('b')], [item('c')]] };
    expect(bodyLists(sides).map(labels)).toEqual([['a', 'b'], ['App'], ['c']]);
    expect(labels(bodyItems(sides))).toEqual(['a', 'b', 'App', 'c']);
    expect(mainOf(sides)).toBeUndefined();
    expect(bodyLists({ ...sides, main: undefined }).map(labels)).toEqual([['a', 'b'], ['c']]);
    expect(bodyLists({ ...sides, columns: undefined, items: [item('a')] }).map(labels)).toEqual([['a'], ['App']]);
  });

  it('reads the columns of compare, and the main of any other layout apart', () => {
    const columns = [[item('a')], [item('b')]];
    expect(bodyLists({ ...base, layout: 'compare', columns, items: [item('c')] })).toEqual(columns);
    const tree: SpecKeySnapshot = { ...base, layout: 'tree', main: item('Dana'), items: some(2) };
    expect(mainOf(tree)).toEqual(item('Dana'));
    expect(labels(bodyItems(tree))).toEqual(['I0', 'I1']);
  });
});

describe('a say line continued with "+"', () => {
  const sayIn = (fields: string): string[] => snapshotOf(fields).say;
  const issuesIn = (fields: string): string[] => {
    const result = parseStoryboardSpec(`${HEAD}${fields}`);
    return result.ok ? [] : result.issues;
  };

  it('is one line with a line break per "+" row', () => {
    const text = `- layout: center · items: Checkout (shopping-cart)
- say:
  - The new checkout had the biggest effect.
  + Before, one in three customers left without paying.
  + Now it is one in five.
  - And that is it.`;
    expect(sayIn(text)).toEqual(['The new checkout had the biggest effect.\nBefore, one in three customers left without paying.\nNow it is one in five.', 'And that is it.']);
  });

  it.each([
    ['after "- say: X" on one row', '- say: One.\n  + Two.', ['One.\nTwo.']],
    ['without indentation', '- say:\n  - One.\n+ Two.\n  - Three.', ['One.\nTwo.', 'Three.']],
    ['with tabs', '- say:\n\t- One.\n\t+\tTwo.', ['One.\nTwo.']],
    ['with deeper indentation and blank rows', '- say:\n  - One.\n\n      +   Two.  ', ['One.\nTwo.']],
    ['with \\r\\n', '- say:\r\n  - One.\r\n  + Two.\r\n', ['One.\nTwo.']],
  ])('is read %s', (_name, fields, say) => {
    expect(sayIn(fields)).toEqual(say);
  });

  it.each([
    ['before any line', '- say:\n  + Two.', 'line 6: "+" goes on with the say line before it, and there is none; start with "- "'],
    ['before any line of a second say field', '- say: One.\n- say:\n  + Two.', 'line 7: "+" goes on with the say line before it, and there is none; start with "- "'],
    ['with nothing after it', '- say: One.\n  +  ', 'line 6: "+" needs the words that are said while the picture stays'],
    ['under another field', '- items: A\n  + Two.', 'line 6: "+" belongs under "say:"'],
    ['when a field has closed say', '- say: One.\n- items: A\n  + Two.', 'line 7: "+" belongs under "say:"'],
    ['as a number', '- say: One.\n+5 percent', 'line 6: expected a "- field: value" line'],
  ])('is refused %s', (_name, fields, issue) => {
    expect(issuesIn(fields)).toEqual([issue]);
  });

  it.each([
    ['one continued line alone', ['One.\nTwo.\nThree.']],
    ['the second of three', ['One.', 'Two.\nStill two.', 'Three.']],
    ['segments that start with "- " or "+ "', ['- One.\n- Two.\n+ Three.']],
  ])('is written and read again: %s', (_name, say) => {
    expect(roundTrip({ name: 'one', items: [], say }).say).toEqual(say);
  });

  it('is written as "+" rows, and a single line without a break as before', () => {
    const written = (...say: string[]): string => formatStoryboardSpec(specOf({ name: 'one', items: [], say }));
    expect(written('One.\nTwo.')).toBe(`${HEAD}- say:\n  - One.\n  + Two.\n`);
    expect(written('One.', 'Two.')).toBe(`${HEAD}- say:\n  - One.\n  - Two.\n`);
    expect(written('One.')).toBe(`${HEAD}- say: One.\n`);
  });
});
