import { describe, expect, it } from 'vitest';
import { resolveWorldStates } from '../nesting';
import { parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import { toDraft } from '../spec-draft';
import { checkSpecDraft } from '../verbs/generate-spec';
import { keptIssues } from '../verbs/revise-spec';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { midX, midY } from './place-helpers';

/**
 * The layouts that show how things relate (`tree`, `cycle`) as the spec writes them, through the whole
 * compile: what each key snapshot shows, which lines it draws, and what a revision may keep.
 */

const parse = (text: string): StoryboardSpec => {
  const result = parseStoryboardSpec(`# Test\n## Scene\n${text}`);
  if (!result.ok) throw new Error(result.issues.join('\n'));
  return result.spec;
};
const say = (...lines: string[]): string => `say:\n${lines.map((line) => `  - ${line}`).join('\n')}`;
const snapshot = (name: string, ...fields: string[]): string => `### Key snapshot: ${name}\n${fields.map((field) => `- ${field}`).join('\n')}`;

function build(...snapshots: string[]) {
  const result = compileStoryboardSpec(parse(snapshots.join('\n')));
  if (!result.ok) throw new Error(result.issues.join('\n'));
  const { story } = result.project;
  const world = (index: number) => resolveWorldStates(story.elements, story.snapshots.at(index)!.states);
  const drawn = (index: number) => story.elements.filter(({ content }) => content.kind === 'connector').filter(({ id }) => (story.snapshots.at(index)!.states[id]?.draw ?? 0) > 0.99).map(({ id }) => id);
  const parts = story.elements.filter(({ content, parentId }) => content.kind !== 'connector' && !parentId).map(({ id }) => id);
  const shown = (index: number) => Object.entries(world(index)).filter(([id, box]) => box.opacity > 0.01 && parts.includes(id)).map(([id]) => id);
  return { project: result.project, story, world, drawn, shown, parts };
}

const issuesOf = (...snapshots: string[]): string[] => {
  const result = compileStoryboardSpec(parse(snapshots.join('\n')));
  return result.ok ? [] : result.issues;
};

describe('tree', () => {
  const DIVISIONS = snapshot('divisions', 'layout: tree', 'main: Northside Health (hospital)', 'items: Hospitals (hospital), Outpatient Clinics (stethoscope), Home Care (house)', say('Hospitals first.', 'Then the clinics.', 'And home care.'));

  it('puts the name at the top, clearly larger, with a plain line to each division as it comes (kl5-05)', () => {
    const { story, world, drawn, shown } = build(DIVISIONS);
    const last = world(-1);
    const [main, ...items] = ['northside-health', 'hospitals', 'outpatient-clinics', 'home-care'].map((id) => last[id]!);
    expect(main!.width * main!.height).toBeGreaterThan(items[0]!.width * items[0]!.height * 1.4);
    expect(main!.y + main!.height).toBeLessThan(Math.min(...items.map(({ y }) => y)));
    expect(items.map(midX)).toEqual([...items.map(midX)].sort((a, b) => a - b));
    expect(midX(main)).toBeCloseTo((midX(items[0]) + midX(items[2])) / 2, 0);
    // One beat per division, and its line comes with it.
    const beats = story.snapshots.map((_, index) => [shown(index).filter((id) => id !== 'northside-health').length, drawn(index).length]);
    expect(beats.filter(([count]) => count > 0)).toEqual([[1, 1], [2, 2], [3, 3]]);
    expect(drawn(-1)).toEqual(['northside-health--hospitals--elbow--line', 'northside-health--outpatient-clinics--elbow--line', 'northside-health--home-care--elbow--line']);
  });

  it('draws no line with lines: no, and refuses one item and seven', () => {
    expect(build(snapshot('a', 'layout: tree', 'main: Dana', 'items: Ben, Chi', 'lines: no', 'reveal: together', say('Both.'))).drawn(-1)).toEqual([]);
    expect(issuesOf(snapshot('a', 'layout: tree', 'main: Dana', 'items: Ben', say('One.')))).toEqual(['1.1 (tree): a tree needs at least two items below main; use column for one']);
    expect(issuesOf(snapshot('a', 'layout: tree', 'main: Dana', 'items: A, B, C, D, E, F, G', 'reveal: together', say('All.')))).toEqual(['1.1 (tree): a tree takes at most six items below main, not 7; use grid, or fewer items']);
    expect(issuesOf(snapshot('a', 'layout: tree', 'items: Ben, Chi', say('Two lines.', 'Two.')))).toEqual(['1.1 (tree): layout tree needs main: the element at the top']);
  });

  it('shows one module alone and large, then goes back to the tree (kl5-06)', () => {
    const tree = snapshot('platform', 'layout: tree', 'main: Platform', 'items: Auth, Billing, Search, Notifications', say('Auth.', 'Billing.', 'Search.', 'Notifications.'));
    const { story, world } = build(tree, snapshot('billing', 'via: zoom into Billing', 'size: hero', say('Billing is the one most people touch first.')), snapshot('again', 'via: back', say('Back to the platform.')));
    const beats = story.scenes[story.sceneIds[0]!]!.beats;
    // The camera comes close to Billing, and the way back shows the tree's last picture again.
    expect(beats).toHaveLength(6);
    expect(beats.at(-1)!.snapshotId).toBe(beats[3]!.snapshotId);
    expect(beats.at(-2)!.snapshotId).not.toBe(beats[3]!.snapshotId);
    const [tall, close] = [beats[3]!, beats.at(-2)!].map(({ snapshotId }) => story.snapshots.findIndex(({ id }) => id === snapshotId));
    expect(world(close!).billing!.opacity).toBe(1);
    expect(world(close!).auth!.opacity).toBe(0);
    for (const id of ['platform', 'auth', 'billing', 'search', 'notifications']) expect(world(tall!)[id]!.opacity, id).toBe(1);
  });

  it('shapes the cards to their cells, so that six fit and the top one stays the largest', () => {
    const six = snapshot('a', 'layout: tree', 'main: Platform (cpu)', 'items: Auth (lock), Billing (wallet), Search (search), Notifications (bell), Files (folder), Teams (users)', 'reveal: together', say('All.'));
    const two = snapshot('a', 'layout: tree', 'main: Platform (cpu)', 'items: Auth (lock), Billing (wallet)', 'reveal: together', say('Both.'));
    for (const text of [six, two]) {
      const { platform, auth, billing } = build(text).world(-1);
      expect(platform!.width * platform!.height).toBeGreaterThan(auth!.width * auth!.height * 1.3);
      expect(billing!.height).toBeCloseTo(auth!.height);
    }
  });

  it('turns a ring into a tree with the same elements: the arrows go, plain elbows come, nothing is new', () => {
    const ring = snapshot('ring', 'layout: ring', 'main: Dana (user)', 'items: Ben (user), Chi (user)', 'reveal: together', say('The team.'));
    const tree = snapshot('tree', 'layout: tree', 'main: Dana (user)', 'items: Ben (user), Chi (user)', 'reveal: together', say('As an org chart.'));
    const { story, world, drawn, parts } = build(ring, tree);
    expect(story.snapshots.length).toBeGreaterThanOrEqual(2);
    const ids = parts;
    expect(ids).toEqual(['dana', 'ben', 'chi']);
    const before = story.snapshots.findIndex((_, index) => drawn(index).includes('dana--ben'));
    expect(drawn(before)).toEqual(['dana--ben', 'dana--chi']);
    expect(drawn(-1)).toEqual(['dana--ben--elbow--line', 'dana--chi--elbow--line']);
    expect(world(-1).dana!.y).toBeLessThan(world(-1).ben!.y);
  });

  it('brings a tree out of a single element in the centre', () => {
    const { world, drawn, parts } = build(snapshot('alone', 'layout: center', 'items: Dana (user)', say('Dana.')), snapshot('team', 'layout: tree', 'main: Dana (user)', 'items: Ben (user), Chi (user)', say('Ben.', 'Chi.')));
    expect(parts).toEqual(['dana', 'ben', 'chi']);
    expect(world(-1).dana!.y).toBeLessThan(world(-1).ben!.y);
    expect(drawn(-1)).toHaveLength(2);
  });

  it('keeps the org chart under a title', () => {
    const body = ['layout: tree', 'main: Dana (user)', 'items: Ben (user), Chi (user)', 'reveal: together'];
    const { world, parts } = build(snapshot('plain', ...body, say('The team.')), snapshot('titled', 'title: Operations', ...body, say('Under a title.')));
    expect(parts.sort()).toEqual(['ben', 'chi', 'dana', 'operations']);
    expect(world(-1).dana!.y).toBeGreaterThan(world(-1).operations!.y);
  });

  it('keeps an approved picture of a tree, and names what changed', () => {
    const [before, same, other] = [
      snapshot('team', 'layout: tree', 'main: Dana', 'items: Ben, Chi', 'reveal: together', say('The team.')),
      snapshot('team', 'layout: tree', 'main: Dana', 'items: Ben, Chi', 'reveal: together', say('The team.')),
      snapshot('team', 'layout: tree', 'main: Dana', 'items: Ben, Eli', 'reveal: together', say('Another team.')),
    ].map((text) => parse(text));
    const options = { notes: [], approved: [{ scene: 1, snapshot: 1 }] };
    expect(keptIssues(before!, same!, options)).toEqual([]);
    expect(keptIssues(before!, other!, options)).toContainEqual(expect.stringContaining('is approved'));
  });

  it('puts its centre over the middle of the row', () => {
    const { world } = build(snapshot('a', 'layout: tree', 'main: Dana', 'items: A, B, C, D', say('A.', 'B.', 'C.', 'D.')));
    const row = ['a', 'b', 'c', 'd'].map((id) => world(-1)[id]!);
    expect(midX(world(-1).dana)).toBeCloseTo((midX(row[0]) + midX(row[3])) / 2, 0);
    expect(midY(world(-1).dana)).toBeLessThan(midY(row[0]));
  });
});

describe('cycle', () => {
  const FEEDBACK = snapshot('loop', 'layout: cycle', 'items: Listen (ear), Share (share-2), Fix (wrench), Tell (megaphone)', say('We listen.', 'We share it.', 'We fix it.', 'We tell customers, and listen again.'));

  it('brings its steps in one by one, each arrow with its step, the last one back to the first (kl5-16)', () => {
    const { story, drawn, shown } = build(FEEDBACK);
    const beats = story.snapshots.map((_, index) => [shown(index).length, drawn(index).length]);
    expect(beats.filter(([count]) => count > 0)).toEqual([[1, 0], [2, 1], [3, 2], [4, 4]]);
    expect(drawn(-1)).toEqual(['listen--share', 'share--fix', 'fix--tell', 'tell--listen']);
  });

  it('puts Plan at the top, Do on the right, Check at the bottom and Act on the left, large (kl5-17)', () => {
    const { world, drawn } = build(snapshot('pdca', 'layout: cycle', 'items: Plan, Do, Check, Act', say('Plan.', 'Do.', 'Check.', 'Act.')));
    const [plan, doIt, check, act] = ['plan', 'do', 'check', 'act'].map((id) => world(-1)[id]!);
    expect(midX(plan)).toBeCloseTo(midX(check));
    expect(midY(doIt)).toBeCloseTo(midY(act));
    expect(midY(plan)).toBeLessThan(midY(doIt));
    expect(midY(doIt)).toBeLessThan(midY(check));
    expect(midX(act)).toBeLessThan(midX(plan));
    expect(midX(plan)).toBeLessThan(midX(doIt));
    expect(midX(doIt) - midX(act)).toBeGreaterThan(900);
    expect(drawn(-1)).toEqual(['plan--do', 'do--check', 'check--act', 'act--plan']);
  });

  it('lets the opening item stay and move into the ring (kl5-18)', () => {
    const { story, world, drawn, parts, shown } = build(
      snapshot('first', 'layout: center', 'items: Donors (heart)', say('It starts with donors.')),
      snapshot('loop', 'layout: cycle', 'items: Donors (heart), Programs (layers), Stories (book-open)', say('Donors fund programs.', 'Programs make stories.')),
    );
    expect(parts).toEqual(['donors', 'programs', 'stories']);
    expect(shown(-1)).toEqual(['donors', 'programs', 'stories']);
    // Two new items, each with its arrows: one, then the other two.
    const counts = story.snapshots.map((_, index) => drawn(index).length).filter((count, index, all) => index === 0 || count !== all[index - 1]);
    expect(counts.slice(-2)).toEqual([1, 3]);
    expect(world(-1).donors!.y).toBeLessThan(world(-1).programs!.y);
  });

  it('moves the closing arrow when a cycle of three gets a fourth item', () => {
    const three = snapshot('three', 'layout: cycle', 'items: A, B, C', 'reveal: together', say('Three.'));
    const four = snapshot('four', 'layout: cycle', 'items: A, B, C, D', say('And a fourth.'));
    const { drawn, story } = build(three, four);
    expect(drawn(0)).toEqual(['a--b', 'b--c', 'c--a']);
    expect(drawn(-1)).toEqual(['a--b', 'b--c', 'c--d', 'd--a']);
    expect(story.elements.map(({ id }) => id)).toContain('c--a');
  });

  it('keeps no line with lines: no', () => {
    expect(build(snapshot('a', 'layout: cycle', 'items: A, B, C', 'lines: no', 'reveal: together', say('Three.'))).drawn(-1)).toEqual([]);
  });

  it('refuses too few and too many items, a main element and numbers, in words of the spec', () => {
    expect(issuesOf(snapshot('a', 'layout: cycle', 'items: A, B', 'reveal: together', say('Two.')))).toEqual(['1.1 (cycle): a cycle needs at least three items; use sequence for two']);
    expect(issuesOf(snapshot('a', 'layout: cycle', 'items: A, B, C, D, E, F, G, H, I', 'reveal: together', say('Nine.')))).toEqual(['1.1 (cycle): a cycle takes at most eight items, not 9; use grid, or fewer items']);
    expect(issuesOf(snapshot('a', 'layout: cycle', 'main: Hub', 'items: A, B, C', 'reveal: together', say('Three.')))).toContain('1.1 (cycle): "main" does nothing in layout cycle; for something in the middle use ring');
    expect(issuesOf(snapshot('a', 'layout: cycle', 'items: A, B, C', 'numbers: yes', 'reveal: together', say('Three.')))).toEqual([expect.stringContaining('numbers')]);
  });

  it('keeps an approved picture of a cycle, and names what changed', () => {
    const [before, same, other] = ['A, B, C', 'A, B, C', 'A, B, D'].map((items) => parse(snapshot('loop', 'layout: cycle', `items: ${items}`, 'reveal: together', say('Round.'))));
    const options = { notes: [], approved: [{ scene: 1, snapshot: 1 }] };
    expect(keptIssues(before!, same!, options)).toEqual([]);
    expect(keptIssues(before!, other!, options)).toContainEqual(expect.stringContaining('is approved'));
  });
});

describe('sides', () => {
  const ENGINE = ['layout: sides', 'main: Pricing engine (cpu)', 'columns: Cost data, Competitor prices, Demand forecast | Suggested price, Margin report'];
  const LINES = ['Costs.', 'Rivals.', 'Demand.', 'The engine weighs them.', 'A price.', 'A report.'];
  const ORDER = ['cost-data', 'competitor-prices', 'demand-forecast', 'pricing-engine', 'suggested-price', 'margin-report'];
  /** What shows, and how many arrows, in every still that brings something. */
  const beatsOf = ({ story, shown, drawn }: ReturnType<typeof build>) => story.snapshots.map((_, index) => [shown(index), drawn(index).length] as const).filter(([ids], index, all) => ids.length > 0 && ids.length !== all[index - 1]?.[0].length);
  const sorted = (ids: readonly string[]): string[] => [...ids].sort();

  it('brings the inputs, the engine with its arrows in, then the outputs (kl5-10)', () => {
    const built = build(snapshot('engine', ...ENGINE, say(...LINES)));
    const beats = beatsOf(built);
    expect(beats.map(([ids]) => sorted(ids))).toEqual(ORDER.map((_, index) => sorted(ORDER.slice(0, index + 1))));
    expect(beats.map(([, arrows]) => arrows)).toEqual([0, 0, 0, 3, 4, 5]);
    expect(midX(built.world(-1)['pricing-engine'])).toBeCloseTo(960, 0);
  });

  it('brings the engine with the first output when there is one line fewer', () => {
    const beats = beatsOf(build(snapshot('engine', ...ENGINE, say(...LINES.slice(1)))));
    expect(beats.map(([ids, arrows]) => [ids.length, arrows])).toEqual([[1, 0], [2, 0], [3, 0], [5, 4], [6, 5]]);
    expect(issuesOf(snapshot('engine', ...ENGINE, say('One.', 'Two.')))).toEqual([expect.stringMatching(/^1\.1 \(sides\): 2 say lines for 6 new items/)]);
  });

  it('keeps the warehouse the largest, in any look (kl5-11)', () => {
    for (const look of ['icon-label', 'icon-top', 'icon-top-circle', 'icon', 'box']) {
      const { world } = build(snapshot('data', 'title: Where our data goes', 'layout: sides', 'main: Warehouse (warehouse)', `main-look: ${look}`, 'columns: CRM (users), Web shop (store), Accounting (calculator) | Dashboards (gauge), Board pack (file-text), Auditor export (download)', 'reveal: together', say('All.')));
      const { warehouse, crm } = world(-1);
      expect(warehouse!.width * warehouse!.height, look).toBeGreaterThan(crm!.width * crm!.height * 1.15);
    }
  });

  it('draws no arrow with lines: no, and keeps the places (kl5-12)', () => {
    const bot = ['layout: sides', 'main: Support bot (bot)', 'columns: Chat, Email, Voicemail | Instant answer, Human ticket, Refund', 'reveal: together'];
    const [plain, bare] = [build(snapshot('bot', ...bot, say('All.'))), build(snapshot('bot', ...bot, 'lines: no', say('All.')))];
    expect([plain.drawn(-1).length, bare.drawn(-1)]).toEqual([6, []]);
    expect(midX(bare.world(-1)['support-bot'])).toBeCloseTo(midX(plain.world(-1)['support-bot']));
  });

  it('gives an engine that is on screen already no line of its own', () => {
    const alone = snapshot('alone', 'layout: center', 'items: Pricing engine (cpu)', say('Our engine.'));
    const { parts, drawn } = build(alone, snapshot('engine', ...ENGINE, say(...LINES.slice(1))));
    expect(sorted(parts)).toEqual(sorted(ORDER));
    expect(drawn(-1)).toHaveLength(5);
    expect(issuesOf(alone, snapshot('engine', ...ENGINE, say(...LINES)))).toEqual([expect.stringMatching(/^1\.2 \(sides\): 6 say lines for 5 new items/)]);
  });

  it('takes one more output in the next picture, with one line', () => {
    const more = ENGINE.map((field) => field.replace('Margin report', 'Margin report, Alerts'));
    const { parts, drawn, world } = build(snapshot('engine', ...ENGINE, say(...LINES)), snapshot('more', ...more, say('And alerts.')));
    expect(parts).toHaveLength(7);
    expect(drawn(-1)).toHaveLength(6);
    expect(world(-1).alerts!.opacity).toBe(1);
  });

  it('zooms into an input and back, with no line left over', () => {
    const { story, world, drawn } = build(snapshot('engine', ...ENGINE, say(...LINES)), snapshot('close', 'via: zoom into Demand forecast', say('The demand counts most.')), snapshot('again', 'via: back', say('Back.')));
    const close = story.snapshots.findIndex((_, index) => index > 5 && (world(index)['pricing-engine']?.opacity ?? 0) < 0.01);
    expect(close).toBeGreaterThan(0);
    expect(drawn(close).filter((id) => (world(close)[id]?.opacity ?? 0) > 0.01)).toEqual([]);
  });

  it('says what columns it needs, and how many fit', () => {
    const columns = (value: string) => issuesOf(snapshot('a', 'layout: sides', 'main: Hub', ...(value ? [`columns: ${value}`] : []), 'reveal: together', say('All.')));
    for (const value of ['', 'A, B', 'A | B | C']) expect(columns(value)).toContain('1.1 (sides): sides needs columns: inputs | outputs');
    expect(columns('A, B, C, D, E, F | G')).toEqual(['1.1 (sides): sides takes at most five items a side, not 6; use fewer, or a box that holds some of them']);
    expect(issuesOf(snapshot('a', 'layout: sides', 'columns: A | B', 'reveal: together', say('Both.')))).toEqual(['1.1 (sides): layout sides needs main: the element in the middle']);
  });
});

describe('a zoom into one step of a cycle', () => {
  it('leaves no arrow behind, and back shows the ring again', () => {
    const { story, world, drawn } = build(snapshot('loop', 'layout: cycle', 'items: A, B, C', 'reveal: together', say('Round.')), snapshot('close', 'via: zoom into B', say('B.')), snapshot('again', 'via: back', say('Back.')));
    const close = story.snapshots.findIndex((_, index) => (world(index).a?.opacity ?? 0) < 0.01);
    expect(close).toBeGreaterThan(0);
    expect(drawn(close).filter((id) => (world(close)[id]?.opacity ?? 0) > 0.01)).toEqual([]);
  });
});

describe('the look of a tree and of sides', () => {
  const mainOf = (...fields: string[]) => build(snapshot('a', ...fields, 'reveal: together', say('All.'))).story.elements.find(({ id }) => id === 'dana')!.content;
  const BODIES = [['layout: tree', 'items: Ben, Chi'], ['layout: sides', 'columns: Ben, Chi | Eli']] as const;

  it.each(BODIES)('draws a main without an icon as a card beside cards (%s)', (layout, items) => {
    expect(mainOf(layout, 'main: Dana', items)).toMatchObject({ kind: 'card', align: 'center' });
    expect(mainOf(layout, 'main: Dana', items, 'look: box').kind).not.toBe('text');
  });

  it.each(BODIES)('leaves it words where a look asks for them, or the items are words (%s)', (layout, items) => {
    expect(mainOf(layout, 'main: Dana', items, 'mainLook: text').kind).toBe('text');
    expect(mainOf(layout, 'main: Dana', items, 'look: text').kind).toBe('text');
  });

  const TEAMS = ['Logistics (truck)', 'Procurement (shopping-cart)', 'Facilities (building)', 'Finance (credit-card)', 'People (users)', 'Safety (shield)'];
  const tree = (count: number, ...more: string[]) => snapshot('team', 'layout: tree', 'main: Dana (user)', `items: ${TEAMS.slice(0, count).join(', ')}`, ...more, 'reveal: together', say('All.'));
  const variantOf = (...snapshots: string[]) => build(...snapshots).story.elements.find(({ id }) => id === 'logistics')!.content;

  it('puts the icons on top from five items on, when no look is written', () => {
    for (const count of [5, 6]) expect(variantOf(tree(count))).toMatchObject({ kind: 'card', variant: 'icon-top' });
    expect(variantOf(tree(4))).not.toMatchObject({ variant: 'icon-top' });
    expect(variantOf(tree(6, 'look: icon-label'))).not.toMatchObject({ variant: 'icon-top' });
    const typeOf = (text: string): number => build(text).world(-1)['logistics-title']!.height;
    expect(typeOf(tree(6))).toBeGreaterThan(typeOf(tree(6, 'look: icon-label')) * 1.25);
  });

  it('makes cards of them in a draft when a later list has no room, and says so in a revision', () => {
    const list = snapshot('list', 'title: Our teams', 'layout: column', `items: ${TEAMS.map((team) => team.replace(/ \(.*/, '')).join(', ')}`, 'reveal: together', say('All.'));
    const spec = parse([tree(6), list].join('\n'));
    const checked = (kind: 'draft' | 'revision') => checkSpecDraft(JSON.stringify(toDraft(spec)), undefined, kind);
    expect(checked('revision').issues).toEqual([expect.stringMatching(/^1\.2 \(column\): 6 items do not fit .*, or use look icon-label in 1\.1$/)]);
    const { ok, issues, spec: tidied } = checked('draft');
    expect({ ok, issues }).toEqual({ ok: true, issues: [] });
    expect(tidied?.scenes[0]?.snapshots[0]).toMatchObject({ look: 'icon-label' });
  });
});
