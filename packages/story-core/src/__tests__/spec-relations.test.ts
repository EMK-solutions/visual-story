import { describe, expect, it } from 'vitest';
import { resolveWorldStates } from '../nesting';
import { parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import { keptIssues } from '../verbs/revise-spec';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { midX, midY } from './place-helpers';

/**
 * The layouts that show how things relate (`tree`) as the spec writes them, through the whole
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
