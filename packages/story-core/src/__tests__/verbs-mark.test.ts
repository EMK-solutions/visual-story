import { describe, expect, it } from 'vitest';
import { agentScriptSchema, crowdedSnapshots, resolveTimeline, stateAt } from '../index';
import type { VerbStep } from '../verbs/script';
import { OFFICES, OFFICE_IDS, europe, light, mark, officeStory } from './map-helpers';
import { compile, midY } from './place-helpers';

const CITY: VerbStep = { verb: 'zoom', into: 'title', line: 'Closer.' };
const opacities = (story: ReturnType<typeof officeStory>, index: number, end = ''): Array<number | undefined> => OFFICE_IDS.map((id) => story.snapshots.at(index)?.states[`${id}${end}`]?.opacity);

describe('mark', () => {
  it('shows the markers of the map with their names, where they are, and nothing else changes', () => {
    const story = officeStory([mark('europe')]);
    expect(opacities(story, 0)).toEqual([0, 0, 0, 0, 0]);
    expect(opacities(story, 1)).toEqual([1, 1, 1, 1, 1]);
    expect(opacities(story, 1, '-name')).toEqual([1, 1, 1, 1, 1]);
    expect(story.snapshots[1]?.states['europe-zurich-figure']?.opacity).toBe(0);
    expect(story.snapshots[1]?.camera).toEqual(story.snapshots[0]?.camera);
    expect(story.snapshots[1]?.states.europe).toEqual(story.snapshots[0]?.states.europe);
    expect(crowdedSnapshots(story.project)).toEqual([]);
  });

  it('drops them 40 px onto their place', () => {
    const { world } = officeStory([mark('europe')]);
    for (const id of OFFICE_IDS) expect(midY(world(1)[id]) - midY(world(0)[id]), id).toBeCloseTo(40);
  });

  it('brings them in one after the other in the order given, each with its label', () => {
    const order = [...OFFICE_IDS].reverse();
    const { transitions } = officeStory([mark(order)]);
    const timing = transitions[0]!.timing!;
    const starts = order.map((id) => timing[id]!.start);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(new Set(starts).size).toBe(5);
    for (const id of order) expect(timing[`${id}-name`]).toEqual(timing[id]);
    expect(Object.keys(timing)).toHaveLength(10);
  });

  it('shows no label before its marker, at any moment', () => {
    const { project } = officeStory([mark('europe')]);
    const move = resolveTimeline(project).segments.find(({ kind }) => kind === 'transition')!;
    for (let part = 0; part <= 40; part += 1) {
      const { elements } = stateAt(project, move.startSeconds + (move.durationSeconds * part) / 40);
      const seen = (id: string) => elements.find(({ elementId }) => elementId === id)?.opacity ?? 0;
      for (const id of OFFICE_IDS) expect(seen(`${id}-name`)).toBeCloseTo(seen(id));
    }
  });

  it('takes longer with more markers, and at most 2.4 s', () => {
    const ten = [...OFFICES, ...OFFICES.map((office, index) => ({ ...office, name: `More ${index}`, lon: office.lon + 1 }))];
    const secondsOf = (markers: string | string[], rest = {}) => officeStory([mark(markers, rest)], [], ten).transitions[0]!.durationSeconds;
    expect(secondsOf('europe-zurich')).toBeCloseTo(0.8);
    expect(secondsOf(OFFICE_IDS)).toBeCloseTo(2);
    expect(secondsOf('europe')).toBeCloseTo(2.4);
    expect(secondsOf('europe', { together: true })).toBeCloseTo(0.8);
    expect(secondsOf('europe', { seconds: 1.5 })).toBeCloseTo(1.5);
  });

  it('with `together`, brings them in at once', () => {
    expect(officeStory([mark('europe', { together: true })]).transitions[0]).toMatchObject({ ease: 'settle' });
    expect(officeStory([mark('europe', { together: true })]).transitions[0]?.timing).toBeUndefined();
  });

  it('shows the labels it is asked for', () => {
    const labelsAfter = (label: 'none' | 'name' | 'figure') => {
      const { states } = officeStory([mark('europe-zurich', { label })]).snapshots[1]!;
      return [states['europe-zurich-name']?.opacity, states['europe-zurich-figure']?.opacity];
    };
    expect([labelsAfter('none'), labelsAfter('name'), labelsAfter('figure')]).toEqual([[0, 0], [1, 0], [1, 1]]);
  });

  it('adds to what a step before has shown', () => {
    const story = officeStory([mark(OFFICE_IDS.slice(0, 2)), mark(OFFICE_IDS.slice(2))]);
    expect([0, 1, 2].map((index) => opacities(story, index))).toEqual([[0, 0, 0, 0, 0], [1, 1, 0, 0, 0], [1, 1, 1, 1, 1]]);
  });

  it('keeps the look of the regions', () => {
    const { snapshots } = officeStory([light('europe-ch'), mark('europe')], ['CH']);
    expect(snapshots.at(-1)?.states['europe-ch']?.highlight).toBe(1);
    expect(snapshots.at(-1)?.states['europe-ch-name']?.opacity).toBe(1);
  });
});

describe('markers in the steps after', () => {
  const title = { id: 'title', content: { kind: 'text' as const, text: 'Our offices', style: 'title' as const } };
  const withTitle = (steps: VerbStep[]) => compile([{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [], markers: OFFICES } }, title], steps, { show: ['europe', 'title'], line: 'Here.' });

  it('are again as faint and as large as they were, after `back`', () => {
    const story = withTitle([mark('europe'), light('europe-zurich', { others: 'dim' }), CITY, { verb: 'back', line: 'Back.' }, CITY, { verb: 'back', line: 'Back.' }]);
    const [before, close, again] = [2, 3, 4].map((index) => story.snapshots[index]!);
    for (const id of OFFICE_IDS) {
      for (const part of [id, `${id}-name`]) expect(again!.states[part], part).toEqual(close!.states[part]);
      expect(close!.states[id]!.width * 1920 / close!.camera!.width).toBeCloseTo(before!.states[id]!.width);
    }
    expect([before, close, again].map((still) => still!.states['europe-madrid']?.opacity)).toEqual([0.5, 0.5, 0.5]);
    const timing = story.transitions.at(-1)!.timing ?? {};
    expect(Object.keys(timing).filter((id) => id.startsWith('europe-'))).toEqual([]);
  });

  it('set no limit to how small their map may be: they keep their own size', () => {
    const { world } = withTitle([{ verb: 'place', picture: { title: { items: ['title'] }, body: { layout: 'center', items: ['europe'] } }, lines: ['Here.'] }, mark('europe')]);
    expect(world(-1).europe!.width).toBeLessThan(1700);
    expect(world(-1)['europe-zurich']!.width).toBeCloseTo(16);
  });

  it('wait again when their map left and comes back', () => {
    const place = (item: string): VerbStep => ({ verb: 'place', picture: { body: { layout: 'center', items: [item] } }, lines: ['Here.'] });
    const { snapshots } = withTitle([mark('europe'), place('title'), place('europe'), mark('europe')]);
    expect(snapshots.at(-2)?.states['europe-zurich']?.opacity).toBe(0);
    expect(snapshots.at(-1)?.states['europe-zurich']?.opacity).toBe(1);
  });
});

describe('mark refuses', () => {
  const failing = (steps: VerbStep[]) => () => compile([europe(['FR']), { id: 'second', content: { kind: 'map', map: 'western-europe', regions: [], markers: OFFICES } }, { id: 'third', content: { kind: 'map', map: 'western-europe', regions: [], markers: OFFICES } }], steps, { show: ['second'], line: 'Here.' });

  it.each([
    ['what is neither a marker nor a map', [mark('second-zurich-name')], '"mark": "second-zurich-name" is a text, not a marker or a map'],
    ['markers of two maps', [mark(['second-zurich', 'third-zurich'])], '"mark" names markers of 2 maps ("second", "third"); use one step per map'],
    ['a map that is not on screen', [mark('third')], '"mark": the map "third" is not on screen'],
    ['a map without markers', [mark('europe')], '"mark": the map "europe" has no markers; list them in its "markers"'],
    ['a marker that shows already', [mark('second-zurich'), mark('second')], '"mark": the marker "second-zurich" shows already'],
    ['a figure that is not there', [mark('second', { label: 'figure' })], '"mark": "second-frankfurt-am-main" has no figure to show'],
    ['a field it does not know', [{ ...mark('second'), others: 'dim' } as unknown as VerbStep], 'Unrecognized key: "others"'],
  ])('%s', (_name, steps, message) => {
    expect(failing(steps)).toThrow(message);
  });

  it('an authoring model', () => {
    const script = { id: 'a', elements: [{ id: 't', content: { kind: 'text', text: 'T' } }], start: { show: ['t'], line: 'T.' }, scenes: [{ title: 'S', steps: [mark('t')] }] };
    expect(agentScriptSchema.safeParse(script).success).toBe(false);
  });
});
