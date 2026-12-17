import { describe, expect, it } from 'vitest';
import { frameAt } from '@visual-flow/story-core';
import { cells } from '../free-arrange';
import { expandFreeScene, withStatDecimals } from '../free-helpers';
import { assembleMixedProject } from '../mixed-story';

const segments = [
  { id: 's1', text: 'First the plan.' },
  { id: 's2', text: 'Then the team.' },
  { id: 's3', text: 'And then the launch.' },
];

const elements = [
  { id: 'plan', content: { kind: 'drawing', width: 400, height: 200, parts: [{ tag: 'rect', attrs: { x: 0, y: 0, width: 400, height: 200, fill: '#ffffff' } }] } },
  { id: 'team', content: { kind: 'icon', icon: 'lucide:users', shape: 'circle' } },
  { id: 'launch', content: { kind: 'card', icon: 'lucide:rocket', title: 'Launch', caption: 'In May' } },
];

const scene = (snapshot: Record<string, unknown>, beat: Record<string, unknown> = { id: 'b1', snapshotId: 'p1', speechSegmentId: 's1', moreSegmentIds: ['s2', 's3'] }) => ({
  title: 'Steps',
  mode: 'free',
  elements,
  snapshots: [{ id: 'p1', title: 'Three steps', kind: 'key', camera: { x: 0, y: 0, width: 1920, height: 1080 }, states: {}, ...snapshot }],
  beats: [beat],
  transitions: [],
});

const arrange = { ids: ['plan', 'team', 'launch'], layout: 'row', area: { x: 160, y: 340, width: 1600, height: 400 } };

describe('cells', () => {
  it('splits an area into equal cells with gaps', () => {
    expect(cells({ layout: 'row', area: { x: 0, y: 0, width: 1000, height: 100 }, gap: 50 }, 3).map((cell) => Math.round(cell.x))).toEqual([0, 350, 700]);
    expect(cells({ layout: 'grid', area: { x: 0, y: 0, width: 100, height: 100 }, gap: 0 }, 4).map(({ x, y }) => [x, y])).toEqual([[0, 0], [50, 0], [0, 50], [50, 50]]);
  });
});

describe('expandFreeScene', () => {
  it('places arranged elements in their cells, keeping their proportions, and lays out a card inside its box', () => {
    const { scene: expanded, faults } = expandFreeScene(scene({ arrange }, { id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }));
    expect(faults).toEqual([]);
    const states = (expanded.snapshots as Array<{ states: Record<string, { x: number; width: number; height: number }> }>)[0].states;
    expect(states.plan.width / states.plan.height).toBeCloseTo(2);
    expect(states.team.width).toBeCloseTo(states.team.height);
    expect(states.plan.x).toBeLessThan(states.team.x);
    expect(states['launch-title']).toBeDefined();
  });

  it('builds a key snapshot up in one step per segment, as interim pictures with their own beats', () => {
    const result = assembleMixedProject({ title: 'T', scenes: [scene({ arrange, build: { steps: ['plan', 'team', 'launch'], reflow: true } })] }, segments, 'build');
    expect(result.faults).toEqual([]);
    const story = result.project?.story;
    expect(story?.snapshots.map((snapshot) => snapshot.kind ?? 'key')).toEqual(['interim', 'interim', 'key']);
    const beats = Object.values(story?.scenes ?? {}).flatMap((each) => each.beats);
    expect(beats.map((beat) => beat.snapshotId.replace(/^m1-/, ''))).toEqual(['p1--step-1', 'p1--step-2', 'p1']);
    const first = story?.snapshots[0].states ?? {};
    expect(first['m1-plan'].opacity).toBe(1);
    expect(first['m1-launch'].opacity).toBe(0);
    // With reflow, the first arrival takes the whole row.
    expect(first['m1-plan'].width).toBeGreaterThan(story?.snapshots[2].states['m1-plan'].width ?? Infinity);
    expect(frameAt(result.project!, 0)).toBeDefined();
  });

  it('says so when the steps do not match the segments of the beat', () => {
    const { faults } = expandFreeScene(scene({ build: { steps: ['plan', 'team'] } }));
    expect(faults.join(' ')).toMatch(/2 steps, but its beat speaks 3 segment/);
  });

  it('names unknown elements and wrong layouts', () => {
    const { faults } = expandFreeScene(scene({ arrange: { ids: ['nope'], layout: 'circle', area: { x: 0, y: 0, width: 1, height: 1 } } }));
    expect(faults.join(' ')).toMatch(/do not exist: nope/);
    expect(faults.join(' ')).toMatch(/"layout" must be one of/);
  });

  it('leaves a scene without helpers as it was', () => {
    const plain = scene({ states: { team: { x: 0, y: 0, width: 200, height: 200, opacity: 1 } } }, { id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' });
    const { scene: expanded } = expandFreeScene({ ...plain, elements: elements.slice(0, 2) });
    expect((expanded.snapshots as unknown[]).length).toBe(1);
  });
});

describe('faults of a card made by code', () => {
  it('names the card, not its icon, when its icon is too small', () => {
    const one = [{ id: 's1', text: 'Four people in one team.' }];
    const people = ['leo', 'priya', 'sam', 'nina'].map((id) => ({ id, content: { kind: 'card', title: id, icon: 'lucide:user', variant: 'icon-left' } }));
    const row = { ids: people.map((person) => person.id), layout: 'row', area: { x: 100, y: 460, width: 1720, height: 156 }, gap: 32, fit: 'fill' };
    const answer = { scenes: [{ title: 'Team', mode: 'free', elements: people, snapshots: [{ id: 'p1', title: 'One team', kind: 'key', camera: { x: 0, y: 0, width: 1920, height: 1080 }, states: {}, arrange: [row] }], beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }], transitions: [] }] };
    const faults = assembleMixedProject(answer, one, 'cards').faults.join(' ');
    expect(faults).toContain('panels or cards too small for their icons: "leo"');
    expect(faults).not.toContain('"leo-icon"');
  });
});

describe('withStatDecimals', () => {
  const stat = (value: number, decimals?: number) => ({ id: 'rating', content: { kind: 'stat' as const, value, label: 'Rating', ...(decimals === undefined ? {} : { decimals }) } });
  const decimalsOf = (element: { content: { kind: string } }) => (element.content.kind === 'stat' ? (element.content as { decimals?: number }).decimals : undefined);

  it('keeps the decimals a number is written with, also in a picture, and leaves whole numbers and set decimals alone', () => {
    expect(decimalsOf(withStatDecimals([stat(4.6)], [])[0]!)).toBe(1);
    expect(decimalsOf(withStatDecimals([stat(4)], [{ states: { rating: { value: 4.25 } } }])[0]!)).toBe(2);
    expect(decimalsOf(withStatDecimals([stat(1200)], [])[0]!)).toBeUndefined();
    expect(decimalsOf(withStatDecimals([stat(4.6, 0)], [])[0]!)).toBe(0);
  });
});
