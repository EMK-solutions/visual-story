import { describe, expect, it } from 'vitest';
import { agentScriptSchema, getMap, resolveTimeline, stateAt } from '../index';
import type { ElementFrameState } from '../types';
import type { ScriptElement } from '../verbs/cards';
import type { Corner } from '../verbs/map-layout';
import type { VerbStep } from '../verbs/script';
import { light, mapStory } from './map-helpers';
import { compile, type Compiled } from './place-helpers';

type Swap = Extract<VerbStep, { verb: 'swap' }>;
const INDEX = getMap('western-europe')!;
const GERMANY = { revenue: 412, margin: 18.2, growth: 4.1 };
const FRANCE = { revenue: 368, margin: 19.6, growth: 3.2 };
const IDS = Object.keys(FRANCE);
const NUMBERS: ScriptElement[] = IDS.map((id) => ({ id, content: { kind: 'stat', value: FRANCE[id as keyof typeof FRANCE], label: id, sizedBy: 'box', decimals: 1 } }));
const toCorner = (code: string, at: Corner = 'top-right'): VerbStep => ({ verb: 'decompose', from: 'europe', keep: [`europe-${code}`], into: 'corner', at, line: 'In detail.' });
const numbers: VerbStep = { verb: 'place', picture: { body: { layout: 'row', items: IDS } }, stay: ['europe-fr'], reveal: 'together', lines: ['Its numbers.'] };
const swap = (out: string, into: string, rest: Partial<Swap> = {}): VerbStep => ({ verb: 'swap', out: `europe-${out}`, in: `europe-${into}`, line: 'The next one.', ...rest });
const onMap: VerbStep = { verb: 'recompose', into: 'europe', line: 'On the map again.' };
const story = (steps: VerbStep[]): Compiled => mapStory(steps, [{ code: 'FR', figure: '368' }, { code: 'DE', figure: '412' }, 'CH', 'GB'], NUMBERS);
const FIRST = [light('europe-fr'), toCorner('fr'), numbers];

type Frame = Record<string, ElementFrameState>;
/** The elements at 61 moments of the way into the still of the last step, with a short first move when it has one. */
function change({ project }: Compiled): Frame[] {
  const { segments } = resolveTimeline(project);
  const holds = segments.flatMap((segment) => (segment.kind === 'hold' && segment.durationSeconds > 0 ? [segment] : []));
  const [before, after] = holds.slice(-2);
  const start = before!.startSeconds + before!.durationSeconds;
  return Array.from({ length: 61 }, (_, step) => Object.fromEntries(stateAt(project, start + ((after!.startSeconds - start) * Math.min(step, 59.999)) / 60).elements.map((each) => [each.elementId, each])));
}
const boxOf = ({ x, y, width, height }: ElementFrameState) => [x, y, width, height];
const shown = ({ world }: Compiled, index: number) => Object.fromEntries(Object.entries(world(index)).filter(([, { opacity }]) => opacity > 0.01));

describe('the next country in the corner', () => {
  it.each([
    ['with numbers', [...FIRST, swap('fr', 'de', { values: GERMANY })]],
    ['right after the landing', [light('europe-fr'), toCorner('fr'), swap('fr', 'de')]],
    ['at the bottom left', [light('europe-fr'), toCorner('fr', 'bottom-left'), swap('fr', 'de')]],
  ] as Array<[string, VerbStep[]]>)('changes in place, %s', (_, steps) => {
    const compiled = story(steps);
    const [first, ...way] = change(compiled);
    const { box } = INDEX.regions.find(({ code }) => code === 'DE')!;
    const end = compiled.world(-1)['europe-de']!;
    for (const now of [first!, ...way]) {
      const [france, germany] = [now['europe-fr']!, now['europe-de']!];
      expect(france.opacity + germany.opacity).toBeGreaterThan(0.9);
      expect(france.opacity + germany.opacity).toBeLessThan(1.1);
      expect(Math.min(now['europe-fr-name']!.opacity, now['europe-de-name']!.opacity)).toBeLessThan(0.2);
      expect(boxOf(france)).toEqual(boxOf(first!['europe-fr']!).map((side) => expect.closeTo(side)));
      for (const id of IDS) expect(boxOf(now[id]!)).toEqual(boxOf(first![id]!).map((side) => expect.closeTo(side)));
      expect([now['europe-fr-figure']!.opacity, now['europe-de-figure']!.opacity]).toEqual([0, 0]);
      if (germany.opacity < 0.001) continue;
      expect((germany.width * box.height) / (germany.height * box.width)).toBeCloseTo(1, 6);
      expect(boxOf(germany)).toEqual([end.x, end.y, end.width, end.height].map((side) => expect.closeTo(side)));
      expect(germany.highlight).toBeCloseTo(1);
    }
    expect(Object.keys(shown(compiled, -1)).filter((id) => id.startsWith('europe'))).toEqual(['europe-de', 'europe-de-name']);
  });

  it('stands in the corner as if it had come there itself', () => {
    const swapped = story([light('europe-fr'), toCorner('fr', 'top-left'), swap('fr', 'gb')]);
    const came = story([light('europe-gb'), toCorner('gb', 'top-left')]);
    for (const id of ['europe-gb', 'europe-gb-name']) expect(boxOf(swapped.world(-1)[id] as ElementFrameState)).toEqual(boxOf(came.world(-1)[id] as ElementFrameState).map((side) => expect.closeTo(side)));
  });

  it('counts straight from the old to the new numbers', () => {
    const way = change(story([...FIRST, swap('fr', 'de', { values: GERMANY })]));
    for (const id of IDS as Array<keyof typeof FRANCE>) {
      const values = way.map((now) => now[id]!.value!);
      expect([values[0], values.at(-1)]).toEqual([expect.closeTo(FRANCE[id]), expect.closeTo(GERMANY[id], 1)]);
      const direction = Math.sign(GERMANY[id] - FRANCE[id]);
      values.slice(1).forEach((value, index) => expect((value - values[index]!) * direction).toBeGreaterThanOrEqual(-1e-9));
    }
  });

  it('gives the same picture again when the first one comes back, and leaves earlier ones alone', () => {
    const before = story(FIRST);
    const there = story([...FIRST, swap('fr', 'de', { values: GERMANY }), swap('de', 'ch'), swap('ch', 'fr', { values: FRANCE })]);
    expect(shown(there, -1)).toEqual(shown(before, -1));
    before.snapshots.forEach((_, index) => expect(shown(there, index)).toEqual(shown(before, index)));
  });

  it('can be one of another map', () => {
    const other: ScriptElement = { id: 'south', content: { kind: 'map', map: 'western-europe', regions: ['IT'] } };
    const compiled = compile([{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: ['FR'] } }, other], [light('europe-fr'), toCorner('fr'), { verb: 'swap', out: 'europe-fr', in: 'south-it', line: 'Italy.' }, onMap], { show: ['europe'], line: 'Europe.' });
    const index = compiled.snapshots.findIndex(({ kind, states }) => kind !== 'interim' && states['south-it']?.opacity === 1);
    expect(Object.keys(shown(compiled, index))).toEqual(['south-it', 'south-it-name']);
    expect(shown(compiled, -1)).toEqual(shown(compiled, 1));
  });
});

describe('the map after the next country', () => {
  it.each([
    ['without numbers', [light(['europe-fr']), toCorner('fr'), swap('fr', 'de'), onMap], 1],
    ['with numbers and a third country', [light(['europe-fr', 'europe-ch'], { label: 'figure' }), toCorner('fr'), numbers, swap('fr', 'de'), swap('de', 'ch'), onMap], 1],
    ['after a zoom', [{ verb: 'zoom', into: 'europe-fr', others: 'fade', line: 'Closer.' }, toCorner('fr'), swap('fr', 'ch'), onMap], 1],
  ] as Array<[string, VerbStep[], number]>)('is the one that the first country left, and only the one in the corner travels: %s', (_, steps, left) => {
    const figures = steps.map((step) => (step.verb === 'highlight' ? { ...step, label: 'name' as const } : step));
    const compiled = story(figures);
    expect(shown(compiled, -1)).toEqual(shown(compiled, left));
    expect(compiled.snapshots.at(-1)!.camera).toEqual(compiled.snapshots[left]!.camera);
    const way = change(compiled);
    const last = compiled.world(-1);
    // France has faded: it shows again in its place, never on the way.
    for (const now of way) if (now['europe-fr']!.opacity > 0.001) expect(boxOf(now['europe-fr']!)).toEqual(boxOf(last['europe-fr'] as ElementFrameState).map((side) => expect.closeTo(side)));
    const travels = steps.at(-2) as Swap;
    for (const now of way) expect(now[travels.in]!.opacity).toBeCloseTo(1);
  });
});

describe('what `swap` refuses', () => {
  it.each([
    ['a country that is not in a corner', [light('europe-fr'), swap('fr', 'de')], '"europe-fr" does not stand in a corner'],
    ['a country that has left the corner', [...FIRST, swap('fr', 'de'), swap('fr', 'ch')], '"europe-fr" does not stand in a corner'],
    ['the same country', [...FIRST, swap('fr', 'fr')], '"europe-fr" is on screen already'],
    ['a map', [...FIRST, { ...swap('fr', 'de'), in: 'europe' }], '"europe" is a map; only regions of maps'],
    ['an element that is not a region', [...FIRST, { ...swap('fr', 'de'), out: 'margin' }], '"margin" is a stat; only regions of maps'],
    ['an unknown number', [...FIRST, swap('fr', 'de', { values: { costs: 1 } })], 'costs'],
    ['a number that does not show', [light('europe-fr'), toCorner('fr'), swap('fr', 'de', { values: GERMANY })], '"revenue" is not on screen'],
  ] as Array<[string, VerbStep[], string]>)('%s', (_, steps, message) => {
    expect(() => story(steps)).toThrow(message);
  });

  it('an authoring model, whose schema does not know it', () => {
    const script = { id: 's', elements: [{ id: 'a', content: { kind: 'text', text: 'A' } }], start: { show: ['a'], line: 'A.' }, scenes: [{ title: 'S', steps: [swap('fr', 'de')] }] };
    expect(agentScriptSchema.safeParse(script).success).toBe(false);
  });
});
