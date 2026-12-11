import { describe, expect, it } from 'vitest';
import bigNumber from '../../../../apps/story/scripts/uc-data-001.script.json';
import kpiRow from '../../../../apps/story/scripts/uc-data-002.script.json';
import statusList from '../../../../apps/story/scripts/uc-list-003.script.json';
import tree from '../../../../apps/story/scripts/uc-struct-004.script.json';
import { resolveWorldStates } from '../nesting';
import { connectorRoute, elbowPoints } from '../stroke';
import { blendSnapshots } from '../timeline';
import type { Element, ElementState } from '../types';
import { validateProject } from '../validate';
import { cardElements, expandCards, listElements } from '../verbs/cards';
import { naturalSize } from '../verbs/children';
import { compileScript, parseScript } from '../verbs/script';

const keyStills = (project: ReturnType<typeof compileScript>) => project.story.snapshots.filter((still) => still.kind !== 'interim');
/** The snapshot of every beat, in story order. */
const beatSnapshots = (project: ReturnType<typeof compileScript>) =>
  project.story.sceneIds
    .flatMap((sceneId) => project.story.scenes[sceneId]?.beats ?? [])
    .flatMap((beat) => project.story.snapshots.filter((still) => still.id === beat.snapshotId));

describe('stat and count', () => {
  const project = compileScript(parseScript(bigNumber));
  const [opening, counted, grown] = keyStills(project);

  it('stores the number each still shows', () => {
    expect(opening?.states.users?.value).toBe(0);
    expect(counted?.states.users?.value).toBe(2.4);
    // A later still keeps the counted number.
    expect(grown?.states.users?.value).toBe(2.4);
    expect(validateProject(project).ok).toBe(true);
  });

  it('tweens the number between stills while the box stays put', () => {
    if (!opening || !counted) throw new Error('missing stills');
    const middle = blendSnapshots(project, opening.id, counted.id, 0.5).elements.find((item) => item.elementId === 'users');
    expect(middle?.value).toBeGreaterThan(0);
    expect(middle?.value).toBeLessThan(2.4);
    expect(counted.states.users).toMatchObject({ x: opening.states.users?.x, width: opening.states.users?.width });
  });

  it('counts one stat of a row per step', () => {
    const kpis = compileScript(parseScript(kpiRow));
    const last = keyStills(kpis).at(-1);
    expect(last?.states.revenue?.value).toBe(12.8);
    expect(last?.states.customers?.value).toBe(4310);
    expect(last?.states.nps?.value).toBe(62);
  });

  it('rejects counting something that is not a stat', () => {
    const script = {
      id: 'bad-count',
      elements: [{ id: 'label', content: { kind: 'text', text: 'Hello' } }],
      start: { show: ['label'], line: 'Hi.' },
      scenes: [{ title: 'Count', steps: [{ verb: 'count', values: { label: 3 }, line: 'Three.' }] }],
    };
    expect(() => compileScript(parseScript(script))).toThrow(/not a stat/);
  });
});

describe('list', () => {
  const project = compileScript(parseScript(statusList));
  const stills = keyStills(project);
  const rows = ['status-1', 'status-2', 'status-3', 'status-4'];

  it('expands items into rows: status cards with icon, tone and flag', () => {
    const elements = listElements({
      id: 's',
      content: { kind: 'list', title: 'Status', items: ['Plain', { title: 'EU', status: 'in-progress', flag: 'Risk' }] },
    });
    expect(elements.map((item) => item.id)).toEqual(['s', 's-title', 's-1', 's-2', 's-2-icon', 's-2-title', 's-2-flag']);
    expect(elements.find((item) => item.id === 's-2')).toMatchObject({ parentId: 's', tone: 'warning' });
    expect(elements.find((item) => item.id === 's-2-icon')?.content).toEqual({ kind: 'icon', icon: 'lucide:circle-dot' });
    expect(elements.find((item) => item.id === 's-2-flag')).toMatchObject({ content: { kind: 'chip', text: 'Risk' }, tone: 'warning' });
  });

  it('opens with the rows waiting hidden, then reveals one per beat', () => {
    const beatStills = beatSnapshots(project);
    const shown = beatStills.map((still) => rows.filter((id) => (still.states[id]?.opacity ?? 0) > 0.5).length);
    expect(shown).toEqual([0, 1, 2, 3, 4]);
    expect(beatStills.map((still) => still.kind ?? 'key')).toEqual(['key', 'interim', 'interim', 'interim', 'key']);
    expect(stills).toHaveLength(2);
    expect(validateProject(project).ok).toBe(true);
  });

  it('keeps every row inside the list and the list still', () => {
    const last = stills.at(-1);
    const first = stills[0];
    if (!last || !first) throw new Error('missing stills');
    expect(last.states.status).toEqual(first.states.status);
    const world = resolveWorldStates(project.story.elements, last.states);
    const list = world.status as ElementState;
    for (const id of rows) {
      const row = world[id] as ElementState;
      expect(row.x).toBeGreaterThanOrEqual(list.x);
      expect(row.y + row.height).toBeLessThanOrEqual(list.y + list.height + 0.01);
    }
  });

  it('grows with its rows', () => {
    const two = listElements({ id: 'l', content: { kind: 'list', items: ['a', 'b'] } });
    const four = listElements({ id: 'l', content: { kind: 'list', items: ['a', 'b', 'c', 'd'] } });
    const listOf = (elements: Element[]) => elements[0] as Element;
    expect(naturalSize(listOf(four), four).height).toBeGreaterThan(naturalSize(listOf(two), two).height);
  });
});

describe('cards', () => {
  it('widens a card for its flag', () => {
    const plain = cardElements({ id: 'a', content: { kind: 'card', icon: 'lucide:star', title: 'A' } });
    const flagged = cardElements({ id: 'b', content: { kind: 'card', icon: 'lucide:star', title: 'B', flag: 'New' } });
    expect(naturalSize(flagged[0] as Element, flagged).width).toBeGreaterThan(naturalSize(plain[0] as Element, plain).width);
  });

  it('writes icon-label and detail in a script as cards with parts', () => {
    const elements = expandCards([
      { id: 'a', content: { kind: 'icon-label', icon: 'lucide:star', label: 'Star' }, tone: 'accent' },
      { id: 'd', content: { kind: 'detail', icon: 'lucide:star', title: 'Detail', body: 'Body' } },
    ]);
    expect(elements.map((item) => item.id)).toEqual(['a', 'a-icon', 'a-title', 'd', 'd-icon', 'd-title', 'd-body']);
    expect(elements[0]).toMatchObject({ content: { kind: 'card', titleId: 'a-title' }, tone: 'accent' });
  });
});

describe('elbow connectors', () => {
  it('runs out of the facing side, across at halfway, and into the other box', () => {
    const top = { x: 0, y: 0, width: 200, height: 100, opacity: 1 };
    // Far to the side but clearly below: an org-chart elbow, vertical first.
    const below = { x: 600, y: 300, width: 200, height: 100, opacity: 1 };
    expect(elbowPoints(top, below)).toEqual([
      { x: 100, y: 100 },
      { x: 100, y: 200 },
      { x: 700, y: 200 },
      { x: 700, y: 300 },
    ]);
  });

  it('is a straight segment when the boxes line up', () => {
    const left = { x: 0, y: 0, width: 100, height: 100, opacity: 1 };
    const right = { x: 300, y: 0, width: 100, height: 100, opacity: 1 };
    expect(elbowPoints(left, right)).toHaveLength(2);
    const boxes = [
      { elementId: 'l', ...left },
      { elementId: 'r', ...right },
    ];
    expect(connectorRoute(boxes, 'l', 'r', 'elbow')).toEqual(connectorRoute(boxes, 'l', 'r'));
  });

  it('lets explain draw elbow lines', () => {
    const project = compileScript(parseScript(tree));
    const links = project.story.elements.filter((item) => item.content.kind === 'connector');
    expect(links.length).toBe(5);
    for (const link of links) expect(link.content).toMatchObject({ route: 'elbow' });
  });
});
