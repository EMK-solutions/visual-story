import { describe, expect, it } from 'vitest';
import { linkId, resolveTimeline, stateAt, type VerbStep } from '../index';
import type { ScriptElement } from '../verbs/cards';
import type { PlaceForm, PlacePicture, PlaceStep } from '../verbs/place-types';
import { boxOf, cards, compile, insideArea, midX, midY, names, type Compiled } from './place-helpers';

const IDS = names(5);
const HUB: ScriptElement = { id: 'hub', content: { kind: 'card', icon: 'lucide:box', title: 'Hub', variant: 'icon-top', surface: 'none' } };
const ELEMENTS = [...cards([...IDS, 'x']), HUB, { id: 'stat', content: { kind: 'stat', value: 4, label: 'Teams' } } as ScriptElement];
const as = (form: PlaceForm, ids: readonly string[] = IDS): Record<string, PlaceForm> => Object.fromEntries(ids.map((id) => [id, form]));
const show = (picture: PlacePicture, more: Partial<PlaceStep> = {}): VerbStep => ({ verb: 'place', picture, reveal: 'together', lines: ['Look.'], ...more });
const GRID = show({ body: { layout: 'grid', items: IDS } });
const RING = show({ body: { layout: 'ring', main: 'hub', items: IDS }, as: as('icon') });
const ROW = show({ body: { layout: 'row', items: IDS }, as: as('whole') });
const icons = IDS.map((id) => `${id}-icon`);

/** Playback between two snapshots, sampled at eleven points: boxes stay finite and no size jumps by more than 40%. */
function expectSmooth(story: Compiled): void {
  for (const segment of resolveTimeline(story.project).segments) {
    if (segment.kind !== 'transition') continue;
    let before: Record<string, { width: number; height: number; opacity: number }> = {};
    for (let sample = 0; sample <= 10; sample += 1) {
      const now = Object.fromEntries(stateAt(story.project, segment.startSeconds + (segment.durationSeconds * sample) / 10).elements.map((state) => [state.elementId, state]));
      for (const [id, box] of Object.entries(now)) {
        expect([box.x, box.y, box.width, box.height, box.opacity].every(Number.isFinite), id).toBe(true);
        const was = before[id];
        if (!was || was.opacity < 0.05 || box.opacity < 0.05 || was.width === 0) continue;
        expect(Math.abs(box.width / was.width - 1), `${id} width in ${segment.transitionId}`).toBeLessThan(0.4);
        expect(Math.abs(box.height / was.height - 1), `${id} height in ${segment.transitionId}`).toBeLessThan(0.4);
      }
      before = now;
    }
  }
}

describe('place: whole → icon', () => {
  const story = compile(ELEMENTS, [GRID, RING]);

  it('fades the cards and labels first, with the icons where they stand', () => {
    expect(story.snapshots.map((snapshot) => snapshot.kind ?? 'key')).toEqual(['key', 'interim', 'key']);
    const [grid, fade] = [story.world(0), story.world(1)];
    for (const id of IDS) {
      expect(fade[id]!.opacity).toBe(0);
      expect(fade[`${id}-title`]!.opacity).toBe(0);
      expect(boxOf(fade[`${id}-icon`])).toEqual(boxOf(grid[`${id}-icon`]));
      expect(fade[`${id}-icon`]!.opacity).toBe(1);
    }
    expect(story.transitions[0]!.durationSeconds).toBe(0.6);
    expect(story.visible(1)).not.toContain('hub');
  });

  it('gathers the icons on the ring, equal in size, with a line each', () => {
    const last = story.world(-1);
    insideArea(Object.fromEntries(icons.map((id) => [id, last[id]!])), { x: 96, y: 75.6, width: 1728, height: 928.8 });
    expect(new Set(icons.map((id) => last[id]!.width.toFixed(3))).size).toBe(1);
    expect(story.visible(-1).filter((id) => /^i\d(-title)?$/.test(id))).toEqual([]);
    expect(icons.map((id) => story.snapshots.at(-1)!.states[linkId('hub', id)]?.draw)).toEqual([1, 1, 1, 1, 1]);
    expect(icons.map((id) => story.snapshots[1]!.states[linkId('hub', id)]?.draw ?? 0)).toEqual([0, 0, 0, 0, 0]);
    expectSmooth(story);
  });

  it('keeps the form when the picture does not name one', () => {
    const next = compile(ELEMENTS, [GRID, RING, show({ body: { layout: 'row', items: ['i1', 'i2'] } })]);
    expect(next.snapshots).toHaveLength(4);
    // A retracted line keeps its state, with nothing drawn.
    expect(next.visible(-1).filter((id) => !id.includes('--'))).toEqual(['i1-icon', 'i2-icon']);
  });

  it('fades the others along, unless the step sends them off', () => {
    const ring = { ...RING, picture: { body: { layout: 'ring', main: 'hub', items: IDS }, as: as('icon') } } as VerbStep;
    const grid = show({ title: { items: ['x'] }, body: { layout: 'grid', items: IDS } });
    expect(compile(ELEMENTS, [grid, ring]).visible(1)).not.toContain('x');
    const sent = compile(ELEMENTS, [grid, { ...ring, exitTo: 'top' } as VerbStep]);
    expect(sent.visible(1)).toContain('x');
    expect(sent.world(2).x!.y).toBeLessThan(0);
  });

  it('fills a sidebar with one large icon', () => {
    const result = compile(ELEMENTS, [GRID, show({ body: { layout: 'sidebar', main: 'i1', items: ['x'] }, as: { i1: 'icon' } })]);
    expect(result.world(-1)['i1-icon']!.width).toBeCloseTo(250);
    // fade, settle, beat
    expect(result.snapshots).toHaveLength(4);
    expectSmooth(result);
  });
});

describe('place: icon → whole', () => {
  const story = compile(ELEMENTS, [GRID, RING, ROW]);

  it('puts the icons back into their cards', () => {
    const states = story.snapshots.at(-1)!.states;
    for (const id of IDS) {
      expect(states[`${id}-icon`]!.detached).toBeUndefined();
      expect(story.world(-1)[id]!.opacity).toBe(1);
      expect(story.world(-1)[`${id}-title`]!.opacity).toBe(1);
    }
    expectSmooth(story);
  });

  it('grows each card out of its icon, not from where it last stood', () => {
    const move = resolveTimeline(story.project).segments.filter((segment) => segment.kind === 'transition').at(-1)!;
    const early = Object.fromEntries(stateAt(story.project, move.startSeconds + move.durationSeconds * 0.1).elements.map((state) => [state.elementId, state]));
    for (const id of IDS) {
      const [card, icon] = [early[id]!, early[`${id}-icon`]!];
      expect(card.x).toBeLessThanOrEqual(icon.x);
      expect(card.x + card.width).toBeGreaterThanOrEqual(icon.x + icon.width);
      expect(midY(card)).toBeCloseTo(midY(icon), 0);
      expect(card.height / icon.height).toBeCloseTo(1.4, 1);
    }
  });

  it('turns an element that entered as its icon into the title', () => {
    const result = compile(ELEMENTS, [show({ body: { layout: 'row', items: ['i1', 'i2'] }, as: as('icon', ['i1', 'i2']) }), show({ title: { items: ['i1'] }, body: { layout: 'row', items: ['x'] }, as: { i1: 'whole' } })]);
    expect(result.visible(0)).toEqual(['i1-icon', 'i2-icon']);
    expect(result.visible(-1)).toEqual(expect.arrayContaining(['i1', 'i1-icon', 'i1-title', 'x']));
    expect(result.visible(-1)).not.toContain('i2-icon');
    expect(midX(result.world(-1).i1)).toBeCloseTo(960);
    expectSmooth(result);
  });
});

describe('place: parts other verbs left on screen', () => {
  const start = { show: ['i1', 'i2'], line: 'Start.' };

  it('takes the icons of a regroup back into their cards', () => {
    const regroup: VerbStep = { verb: 'regroup', group: ['i1', 'i2'], arrange: 'row', line: 'Icons.' };
    const whole = show({ body: { layout: 'row', items: ['i1', 'i2'] }, as: as('whole', ['i1', 'i2']) });
    const result = compile(ELEMENTS, [regroup, whole], start);
    const last = result.snapshots.at(-1)!.states;
    expect(last['i1-icon']!.detached).toBeUndefined();
    const [card, icon] = [result.world(-1).i1!, result.world(-1)['i1-icon']!];
    expect(icon.x).toBeGreaterThan(card.x);
    expect(icon.width).toBeLessThan(card.width / 4);
  });

  it('leaves no second part behind when only one is kept', () => {
    const decompose: VerbStep = { verb: 'decompose', from: 'i1', keep: ['icon', 'title'], line: 'Apart.' };
    const result = compile(ELEMENTS, [decompose, show({ body: { layout: 'center', items: ['i1'] } })], start);
    expect(result.visible(-1)).toEqual(['i1-icon']);
  });

  it('brings a card in anew when only its body is on screen, and the old body leaves', () => {
    const detail: ScriptElement = { id: 'd', content: { kind: 'card', icon: 'lucide:box', title: 'Detail', body: 'Text' } };
    const decompose: VerbStep = { verb: 'decompose', from: 'd', keep: ['body'], line: 'Apart.' };
    const result = compile([...ELEMENTS, detail], [decompose, show({ body: { layout: 'center', items: ['d'] } })], { show: ['d'], line: 'D.' });
    expect(result.world(2)['d-body']!.opacity).toBe(0);
    expect(result.snapshots.at(-1)!.states['d-body']!.detached).toBeUndefined();
    expect(result.visible(-1)).toEqual(expect.arrayContaining(['d', 'd-icon', 'd-title', 'd-body']));
  });
});

describe('place: a text and its container', () => {
  const group: ScriptElement[] = [
    { id: 'box', content: { kind: 'group', titleId: 'box-title' } },
    { id: 'box-title', parentId: 'box', content: { kind: 'text', text: 'Where files live', style: 'title' } },
    ...cards(['a', 'b']).map((card): ScriptElement => ({ ...card, parentId: 'box' })),
  ];
  const center = (form: PlaceForm) => show({ body: { layout: 'center', items: ['box'] }, as: { box: form } });

  it('grows a container out of its title, and folds it back', () => {
    const story = compile(group, [center('title'), center('whole'), center('title')]);
    expect(story.visible(0)).toEqual(['box-title']);
    expect(story.visible(1)).toEqual(expect.arrayContaining(['box', 'box-title', 'a', 'b', 'a-icon']));
    expect(story.snapshots[2]!.kind).toBe('interim');
    expect(story.visible(-1)).toEqual(['box-title']);
    expect(boxOf(story.world(-1)['box-title'])).toEqual(boxOf(story.world(0)['box-title']));
    expectSmooth(story);
  });
});

describe('place: forms it refuses', () => {
  it.each<[string, VerbStep, string]>([
    ['an icon the element does not have', show({ body: { layout: 'row', items: ['stat'] }, as: { stat: 'icon' } }), '"place": "stat" has no icon to show'],
    ['an icon that turns into a title', show({ body: { layout: 'row', items: ['i1'] }, as: { i1: 'title' } }), '"place": "i1" shows as its icon and cannot turn into its title in one picture; show it "whole" in a picture between them'],
    ['a form for an element that is not listed', show({ body: { layout: 'row', items: ['i1'] }, as: { i2: 'icon' } }), '"place": "i2" in "as" is not in the picture; list it in the title or the body'],
    ['an element and the icon it shows as', show({ title: { items: ['i1-icon'] }, body: { layout: 'row', items: ['i1'] } }), '"i1-icon" is part of "i1", and the picture lists both'],
  ])('%s', (_name, step, message) => {
    expect(() => compile(ELEMENTS, [show({ body: { layout: 'row', items: ['i1'] }, as: { i1: 'icon' } }), step])).toThrow(message);
  });
});
