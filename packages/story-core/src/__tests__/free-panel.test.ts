import { describe, expect, it } from 'vitest';
import { assembleFreeScene } from '../free/assemble';
import { expandFreeScene } from '../free/helpers';
import { expandPanels } from '../free/panel';
import { assembleFreeStory, type FreeStoryOptions } from '../free/story';
import type { Measuring } from '../measure';
import { resolveWorldStates } from '../nesting';
import type { Element, ElementState } from '../types';
import { perCharMeasurer } from './measurer-helpers';

const camera = { x: 0, y: 0, width: 1920, height: 1080 };

const scene = (elements: unknown[], states: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  title: 'Plans',
  mode: 'free',
  elements,
  snapshots: [{ id: 'p1', title: 'Plans', kind: 'key', camera, states, ...extra }],
  beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }],
  transitions: [],
});

const kindOf = (elements: unknown, id: string) => (elements as Element[]).find((element) => element.id === id)?.content.kind;
const statesOf = (expanded: Record<string, unknown>) => ((expanded.snapshots as Array<{ states: Record<string, ElementState> }>)[0]?.states ?? {});

describe('expandPanels', () => {
  it('turns a light panel into a plate and a dark one into a group, its children attached, words dark on light paper', () => {
    const out = expandPanels([
      { id: 'light', content: { kind: 'panel', width: 400, height: 200, children: [{ id: 'title', content: { kind: 'text', text: 'Team', style: 'title' }, box: { x: 40, y: 20, width: 320, height: 80 } }] } },
      { id: 'dark', content: { kind: 'panel', paper: 'dark', width: 400, height: 200, children: [{ id: 'figure', content: { kind: 'stat', value: 9, label: 'days' }, box: { x: 0, y: 0, width: 400, height: 200 } }] } },
    ]);
    expect(out.faults).toEqual([]);
    expect(out.elements.map((element) => [element.id, (element.content as { kind: string }).kind, element.parentId])).toEqual([
      ['light', 'plate', undefined],
      ['title', 'text', 'light'],
      ['dark', 'group', undefined],
      ['figure', 'stat', 'dark'],
    ]);
    expect(out.elements[1]?.content).toMatchObject({ tone: 'dark' });
    expect(out.elements[3]?.look).toEqual({ surface: 'none' });
    expect(out.places.get('title')).toEqual({ x: 0.1, y: 0.1, width: 0.8, height: 0.4 });
    expect(out.sizes.get('dark')).toEqual({ width: 400, height: 200 });
  });

  it('places children by the own arrange of a panel, and holds a panel inside a panel', () => {
    const out = expandPanels([
      {
        id: 'board',
        content: {
          kind: 'panel',
          width: 1000,
          height: 400,
          children: [
            { id: 'a', content: { kind: 'panel', preset: 'stat', value: 1200, label: 'Tickets' } },
            { id: 'b', content: { kind: 'panel', preset: 'stat', value: 4.6, label: 'Rating', decimals: 1 } },
          ],
          arrange: [{ ids: ['a', 'b'], layout: 'row', area: { x: 0, y: 0, width: 1000, height: 400 }, gap: 0 }],
        },
      },
    ]);
    expect(out.faults).toEqual([]);
    expect(out.places.get('a')).toEqual({ x: 0, y: 0, width: 0.5, height: 1 });
    expect(out.places.get('b')).toEqual({ x: 0.5, y: 0, width: 0.5, height: 1 });
    expect(out.elements.find((element) => element.id === 'b--figure')).toMatchObject({ parentId: 'b', content: { kind: 'stat', value: 4.6, decimals: 1 } });
  });

  it('writes the children of each preset', () => {
    const ids = (content: Record<string, unknown>) => expandPanels([{ id: 'p', content: { kind: 'panel', ...content } }]).elements.map((element) => element.id);
    expect(ids({ preset: 'item', icon: 'lucide:box', title: 'Parcels', caption: 'every day' })).toEqual(['p', 'p--icon', 'p--title', 'p--caption']);
    expect(ids({ preset: 'person', name: 'Dana Kim', role: 'Operations' })).toEqual(['p', 'p--icon', 'p--name', 'p--role']);
    expect(ids({ preset: 'plan', name: 'Team', price: '$12', per: 'per user', features: ['Shared folders', 'Comments'], badge: 'Most chosen' })).toEqual([
      'p', 'p--name', 'p--price', 'p--per', 'p--check-1', 'p--feature-1', 'p--check-2', 'p--feature-2', 'p--badge',
    ]);
    expect(ids({ preset: 'status', title: 'Reporting', state: 'Late', stateTone: 'negative', note: 'No data owner' })).toEqual(['p', 'p--state', 'p--title', 'p--note']);
  });

  it('names a child without a place and an unknown preset', () => {
    const out = expandPanels([{ id: 'p', content: { kind: 'panel', preset: 'poster', children: [{ id: 'lost', content: { kind: 'text', text: 'Where?' } }] } }]);
    expect(out.faults).toEqual([expect.stringContaining('unknown preset "poster"'), expect.stringContaining('"lost" has no "box"')]);
  });
});

describe('panels in a free scene', () => {
  const plan = { id: 'team', tone: 'primary', content: { kind: 'panel', preset: 'plan', name: 'Team', price: '$12', per: 'per user a month', features: ['Shared folders', 'Comments'] } };

  it('puts the children where their panel is, in every picture, and keeps what the model wrote for one', () => {
    const { scene: expanded, faults } = expandFreeScene(scene([plan], { team: { x: 700, y: 180, width: 520, height: 720, opacity: 1 }, 'team--feature-2': { opacity: 0.4 } }));
    expect(faults).toEqual([]);
    const states = statesOf(expanded);
    expect(kindOf(expanded.elements, 'team')).toBe('plate');
    expect(states['team--feature-2']?.opacity).toBe(0.4);
    const world = resolveWorldStates(expanded.elements as Element[], states);
    expect(world['team--name']?.x).toBeCloseTo(700 + 52, 5);
    expect(world['team--name']?.y).toBeCloseTo(180 + 52, 5);
  });

  it('keeps the proportions of a panel when it is arranged', () => {
    const arrange = [{ ids: ['team'], layout: 'center', area: { x: 0, y: 0, width: 1920, height: 1080 } }];
    const { scene: expanded } = expandFreeScene(scene([plan], {}, { arrange }));
    const box = statesOf(expanded).team;
    expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(520 / 720, 5);
  });

  it('assembles into a project whose pictures pass the checks', () => {
    const plans = ['starter', 'team', 'business'].map((id, index) => ({ ...plan, id, content: { kind: 'panel', preset: 'plan', name: id, price: `$${index * 10}`, features: ['Comments'] } }));
    const arrange = [{ ids: ['starter', 'team', 'business'], layout: 'row', area: { x: 120, y: 120, width: 1680, height: 840 }, gap: 60 }];
    expect(assembleFreeScene(scene(plans, {}, { arrange }), [{ id: 's1', text: 'Three plans, from free to business.' }], 'plans').faults).toEqual([]);
  });
});

describe('chips of a free scene', () => {
  it('follow their box unless the model says otherwise', () => {
    const out = expandPanels([
      { id: 'state', content: { kind: 'chip', text: 'On track', icon: 'lucide:circle-check' } },
      { id: 'fixed', content: { kind: 'chip', text: 'Late', sizedBy: 'content' } },
    ]);
    expect(out.elements.map((element) => (element.content as { sizedBy?: string }).sizedBy)).toEqual(['box', 'content']);
  });
});

describe('figures of a free scene', () => {
  it('reads a figure as a number with its label that follows its box, and the old preset name too', () => {
    const { elements, faults } = expandPanels([
      { id: 'kpi', content: { kind: 'figure', value: 40, label: 'Users' } },
      { id: 'tile', content: { kind: 'panel', preset: 'figure', value: 7, label: 'Days' } },
      { id: 'old', content: { kind: 'panel', preset: 'stat', value: 3, label: 'Weeks' } },
    ]);
    expect(faults).toEqual([]);
    const kpi = elements.find((element) => element.id === 'kpi');
    expect(kpi?.content).toEqual({ kind: 'stat', value: 40, label: 'Users', sizedBy: 'box' });
    expect(elements.map((element) => element.id)).toEqual(expect.arrayContaining(['tile--figure', 'old--figure']));
  });
});

describe('the item preset', () => {
  const item = (more: Record<string, unknown>) => expandPanels([{ id: 'it', content: { kind: 'panel', preset: 'item', width: 400, height: 400, icon: 'lucide:box', title: 'Box', ...more } }]);

  it('puts the label on the side it is asked, with a sub-label under it', () => {
    const top = item({ labelSide: 'top', caption: 'A sub-label' });
    expect(top.faults).toEqual([]);
    const icon = top.places.get('it--icon');
    const title = top.places.get('it--title');
    expect(title?.y).toBeLessThan(icon?.y ?? 0);
    expect(top.places.get('it--caption')?.y).toBeGreaterThan(title?.y ?? 1);
    expect(top.elements.find((element) => element.id === 'it--title')?.content).toMatchObject({ align: 'center' });
    const left = item({ labelSide: 'left' });
    expect(left.places.get('it--title')?.x).toBeLessThan(left.places.get('it--icon')?.x ?? 0);
  });

  it('sizes the icon by iconSize, within its limits, and takes the icon shape', () => {
    const small = item({ labelSide: 'bottom', iconSize: 0.1, iconShape: 'rounded' });
    expect(small.places.get('it--icon')?.height).toBeCloseTo(0.3);
    expect(small.elements.find((element) => element.id === 'it--icon')?.content).toMatchObject({ shape: 'rounded' });
  });
});

describe('preset chips on the measurer (TM P6.7)', () => {
  const m: Measuring = { measurer: perCharMeasurer(0.5), font: 'inter' };
  /** 20 letters. */
  const STATE = 'Waiting for approval';
  const status = (state: string, measuring?: Measuring) =>
    expandPanels([{ id: 'st', content: { kind: 'panel', preset: 'status', width: 640, height: 260, title: 'Reporting', state } }], measuring).places.get('st--state');
  const plan = (measuring?: Measuring) =>
    expandPanels([{ id: 'pl', content: { kind: 'panel', preset: 'plan', width: 520, height: 720, name: 'Team', price: '$12', badge: 'Most popular' } }], measuring).places.get('pl--badge');

  it('gives a status chip 60 + 26 a letter under the estimate, and its measured words with a real measurer', () => {
    expect((status(STATE)?.width ?? 0) * 640).toBeCloseTo(580, 9);
    // 60 + ceil(20 × 0.5 × 26 + 0.4 × 50)
    expect((status(STATE, m)?.width ?? 0) * 640).toBeCloseTo(340, 9);
  });

  it('caps a status chip at the panel less its padding, with either measurer', () => {
    const long = 'Waiting for the approval of every regional team lead';
    // pad = min(640, 260) × 0.1 = 26
    expect((status(long)?.width ?? 0) * 640).toBeCloseTo(640 - 52, 9);
    expect((status(long, m)?.width ?? 0) * 640).toBeCloseTo(640 - 52, 9);
  });

  it('gives a plan badge at most half the panel, at its right edge', () => {
    const pad = 52;
    const estimate = plan();
    expect((estimate?.width ?? 0) * 520).toBeCloseTo(260, 9); // min(260, 60 + 12 × 22 = 324)
    expect((estimate?.x ?? 0) * 520).toBeCloseTo(520 - pad - 260, 9);
    const measured = plan(m);
    expect((measured?.width ?? 0) * 520).toBeCloseTo(236, 9); // 60 + ceil(12 × 13 + 20)
    expect((measured?.x ?? 0) * 520).toBeCloseTo(520 - pad - 236, 9);
  });

  it('stores the measured chip of a status panel in an assembled story', () => {
    const answer = {
      elements: [{ id: 'st', content: { kind: 'panel', type: 'card', preset: 'status', width: 640, height: 260, title: 'Reporting', state: STATE } }],
      snapshots: [{ id: 'p1', title: 'p1', kind: 'key', camera, states: { st: { x: 640, y: 410, width: 640, height: 260, opacity: 1 } } }],
      scenes: [{ id: 'one', title: 'One', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
      transitions: [],
    };
    const chip = (options: FreeStoryOptions) => assembleFreeStory(answer, [{ id: 's1', text: 'Reporting waits.' }], 'story', options).project?.story.snapshots[0]?.states['st--state'];
    expect(chip({ measurer: perCharMeasurer(0.5), font: 'inter' })?.width).toBeCloseTo(340 / 640, 9);
    expect(chip({})?.width).toBeCloseTo(580 / 640, 9);
  });
});
