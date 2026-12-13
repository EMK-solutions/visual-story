import { describe, expect, it } from 'vitest';
import { agentScriptSchema, compileScript, cornerBox, getMap, levelsOver, mapZoom, resolveTimeline, stateAt } from '../index';
import type { ElementFrameState, ElementState } from '../types';
import type { Box } from '../verbs/arrange';
import type { ScriptElement } from '../verbs/cards';
import type { VerbStep } from '../verbs/script';
import { europe, light, litOn, mark } from './map-helpers';
import { compile, midX, midY, type Compiled } from './place-helpers';

type Open = Extract<VerbStep, { verb: 'open' }>;
const open = (rest: Partial<Open> = {}): VerbStep => ({ verb: 'open', region: 'europe-ch', into: 'cantons', line: 'Canton by canton.', ...rest });
const zoomTo = (into: string, others: 'fade' | 'dim' = 'fade'): VerbStep => ({ verb: 'zoom', into, others, line: 'Closer.' });
const back: VerbStep = { verb: 'back', line: 'Back.' };
const CODES = getMap('ch/cantons')!.regions.map(({ code }) => code);
const cantons = (regions: unknown[] = CODES): ScriptElement => ({ id: 'cantons', content: { kind: 'map', map: 'ch/cantons', regions, markers: [{ name: 'Lausanne', lon: 6.6323, lat: 46.5197 }], ...(typeof regions[0] === 'string' ? {} : { scale: { steps: 3 } }) } }) as ScriptElement;
const MORE = [
  { id: 'title', content: { kind: 'text', text: 'Our markets' } },
  { id: 'n1', content: { kind: 'stat', value: 41, label: 'Revenue' } },
] as ScriptElement[];
const LEGEND = { id: 'legend', content: { kind: 'legend', mapId: 'cantons' } } as ScriptElement;
const OUTER = { id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [{ code: 'CH', figure: '41' }, 'FR', 'DE'], markers: [{ name: 'Zurich', lon: 8.5417, lat: 47.3769, country: 'CH' }] } } as ScriptElement;
const story = (steps: VerbStep[], inner = cantons(), show = ['europe']): Compiled => compile([OUTER, inner, ...MORE, ...(steps.some((step) => 'legend' in step) ? [LEGEND] : [])], steps, { show, line: 'Here is Europe.' });
const close = zoomTo('europe-ch');

interface Moment {
  share: number;
  at: Record<string, ElementFrameState>;
  /** The same, in px of the frame. */
  on: Record<string, Box>;
  camera: Box;
}

/** 61 moments of a move, counted from the end of the story. */
function moments({ project }: Compiled, move: number): Moment[] {
  const { startSeconds, durationSeconds } = resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition').at(move)!;
  return Array.from({ length: 61 }, (_, step) => {
    const { elements, camera } = stateAt(project, startSeconds + durationSeconds * Math.min(step / 60, 0.9999));
    const by = 1920 / camera.width;
    return {
      share: step / 60,
      camera,
      at: Object.fromEntries(elements.map((each) => [each.elementId, each])),
      on: Object.fromEntries(elements.map((each) => [each.elementId, { x: (each.x - camera.x) * by, y: (each.y - camera.y) * by, width: each.width * by, height: each.height * by }])),
    };
  });
}

const CANTONS = CODES.map((code) => `cantons-${code.toLowerCase()}`);
const around = (boxes: Box[]): Box => {
  const [x, y] = [Math.min(...boxes.map((box) => box.x)), Math.min(...boxes.map((box) => box.y))];
  return { x, y, width: Math.max(...boxes.map((box) => box.x + box.width)) - x, height: Math.max(...boxes.map((box) => box.y + box.height)) - y };
};
const shown = (compiled: Compiled, index: number): Record<string, ElementState> => Object.fromEntries(Object.entries(compiled.world(index)).filter(([, { opacity }]) => opacity > 0.01));

/**
 * In px. The index has the box of a country from the coarse outline, rounded to 0.1 units: that
 * alone is 3.07 px here. The outlines drawn this close are 0.05 px apart, see `cantons.test.ts`
 * in `story-maps`.
 */
const SIDES_APART = 3.1;

describe('a country that opens into its cantons', () => {
  it('ends with the inner map filling the view, its regions quiet and without names', () => {
    const compiled = story([mark('europe'), close, open()], cantons(), ['europe', 'title']);
    const { camera } = compiled.snapshots.at(-1)!;
    const map = compiled.world(-1).cantons!;
    expect(mapZoom(map, camera!)).toBeCloseTo(1, 2);
    expect([midX(map), midY(map)]).toEqual([expect.closeTo(camera!.x + camera!.width / 2), expect.closeTo(camera!.y + camera!.height / 2)]);
    expect(Object.keys(shown(compiled, -1)).sort()).toEqual([...CANTONS, 'cantons', 'europe', 'europe-ch', 'europe-de', 'europe-fr'].sort());
    expect(Object.values(litOn(compiled, -1)).every((highlight) => highlight === 0)).toBe(true);
    expect(compiled.snapshots.at(-1)!.states.europe!.dim).toBe(0.92);
    expect(compiled.snapshots.at(-1)!.title).toBe('Cantons of Switzerland');
  });

  it.each([['forward', [close, open()]], ['back', [close, open(), light('cantons-zh'), back]]] as Array<[string, VerbStep[]]>)('lies on the country at every moment, and one of the two is always whole, %s', (_, steps) => {
    for (const { at, on, share } of moments(story(steps), -1)) {
      const [country, parts] = [on['europe-ch']!, around(CANTONS.map((id) => on[id]!))];
      const apart = [parts.x - country.x, parts.y - country.y, parts.x + parts.width - country.x - country.width, parts.y + parts.height - country.y - country.height];
      expect(Math.max(...apart.map(Math.abs)), `at ${share}`).toBeLessThan(SIDES_APART);
      expect(Math.hypot(midX(parts as ElementState) - midX(country as ElementState), midY(parts as ElementState) - midY(country as ElementState)), `middle at ${share}`).toBeLessThan(3);
      const isCountryLit = at['europe-ch']!.highlight! > 0.99 && at['europe-ch']!.opacity > 0.99;
      expect(isCountryLit || CANTONS.every((id) => at[id]!.opacity > 0.99), `at ${share}`).toBe(true);
    }
  });

  it('takes marker, names and title away before the cantons come, the marker on its city', () => {
    const way = moments(story([light('europe-fr'), mark('europe'), close, open()], cantons(), ['europe', 'title']), -1);
    for (const { at, share } of way) if (at.cantons!.opacity > 0.01) for (const id of ['europe-zurich', 'europe-ch-name', 'europe-fr-name', 'title']) expect(at[id]!.opacity, `${id} at ${share}`).toBeLessThan(0.01);
    const place = ({ on }: Moment): number[] => {
      const [dot, country] = [on['europe-zurich']!, on['europe-ch']!];
      return [(dot.x + dot.width / 2 - country.x) / country.width, (dot.y + dot.height / 2 - country.y) / country.height];
    };
    for (const moment of way) expect(place(moment)).toEqual(place(way[0]!).map((each) => expect.closeTo(each, 5)));
  });

  it('is open after a zoom that leaves other countries visible too, and takes as long as asked', () => {
    const compiled = story([zoomTo('europe-ch', 'dim'), open({ seconds: 3, title: 'All 26' })]);
    expect(compiled.snapshots.at(-1)).toMatchObject({ title: 'All 26' });
    expect(compiled.transitions.at(-1)!.durationSeconds).toBe(3);
    expect(story([close, open()]).transitions.at(-1)!.durationSeconds).toBe(1.8);
    for (const { at } of moments(compiled, -1)) expect(at['europe-fr']!.highlight).toBe(0);
  });
});

describe('a step after `open`', () => {
  it('`back` shows the country again, and then the whole map', () => {
    const compiled = story([mark('europe'), close, open(), light('cantons-be'), back, back]);
    const [whole, country] = [1, 2].map((index) => shown(compiled, index));
    const beats = compiled.project.story.sceneIds.flatMap((id) => compiled.project.story.scenes[id]!.beats.map(({ snapshotId }) => snapshotId));
    expect(beats.slice(-2)).toEqual([compiled.snapshots[2]!.id, compiled.snapshots[1]!.id]);
    expect([Object.keys(whole!).includes('cantons'), country!['europe-ch']!.opacity]).toEqual([false, 1]);
  });

  it('opens again after `back`, with nothing lit', () => {
    const compiled = story([close, open(), light('cantons-be'), back, open()]);
    expect(shown(compiled, -1)).toEqual(shown(compiled, 2));
    for (const { at } of moments(compiled, -1)) expect(at['cantons-be']!.highlight! * at['cantons-be']!.opacity).toBeLessThan(0.01);
  });

  it('works on the inner map: `highlight`, `mark`, a legend in a corner of the view, and `zoom`', () => {
    const compiled = story([close, open(), mark('cantons'), light('cantons', { label: 'none', legend: 'legend', legendAt: 'top-left' }), light('cantons-zh'), zoomTo('cantons-ge')], cantons(CODES.map((code, index) => ({ code, value: index }))));
    const { camera } = compiled.snapshots[2]!;
    const legend = compiled.world(-2).legend!;
    expect({ x: legend.x, y: legend.y }).toEqual((({ x, y }) => ({ x: expect.closeTo(x, 3), y: expect.closeTo(y, 3) }))(cornerBox(legend, camera!, 'top-left')));
    expect(compiled.world(-2)['cantons-zh-name']!.opacity).toBe(1);
    expect(compiled.world(-2)['cantons-lausanne']!.width * (1920 / camera!.width)).toBeCloseTo(16, 1);
    // The map below stays, so there is no hole around the canton.
    expect([compiled.world(-1).europe!.opacity, compiled.world(-1).cantons!.dim]).toEqual([1, 0.92]);
  });

  it('`recompose` after numbers without the maps shows the picture it left, with the outer map as faint as it was', () => {
    const corner: VerbStep = { verb: 'decompose', from: 'cantons', keep: ['cantons-be'], into: 'corner', line: 'Bern.' };
    const numbers: VerbStep = { verb: 'place', picture: { body: { layout: 'row', items: ['n1'] } }, stay: ['cantons-be'], reveal: 'together', lines: ['Its revenue.'] };
    for (const between of [[], [numbers]]) {
      const compiled = story([close, open(), light('cantons-be'), corner, ...between, { verb: 'recompose', into: 'cantons', line: 'On the map again.' }]);
      expect(compiled.snapshots[4]!.camera).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
      expect(shown(compiled, -1)).toEqual(shown(compiled, 3));
      expect(compiled.snapshots.at(-1)!.camera).toEqual(compiled.snapshots[3]!.camera);
    }
  });
});

describe('what `open` refuses', () => {
  const second = { ...europe(['CH'], 'other') };
  it.each([
    ['a region that is far away', [open()], '"open": "europe-ch" is still small on the map; zoom into it first'],
    ['a region that has left its map', [light('europe-ch'), { verb: 'decompose', from: 'europe', keep: ['europe-ch'], into: 'corner', line: 'Away.' }, open()], '"europe-ch" is not in its place on a map on screen; bring its map back first'],
    ['something that is no region', [open({ region: 'title' })], '"title" is a text; only a region of a map opens into a map'],
    ['a region without a map of its parts', [zoomTo('europe-fr'), open({ region: 'europe-fr' })], '"cantons" shows "western-europe/CH" in detail, not "europe-fr"; there is no map of the parts of "europe-fr"'],
    ['something that is no map', [close, open({ into: 'title' })], '"title" is a text, not a map; "europe-ch" opens into "ch/cantons"'],
    ['a map that lies on no other', [close, open({ into: 'other' })], '"europe-ch" opens into "ch/cantons"'],
    ['a map on screen', [close, open(), open()], '"cantons" is on screen already'],
    ['an unknown element', [close, open({ into: 'nothing' })], 'nothing'],
  ] as Array<[string, VerbStep[], string]>)('%s', (_, steps, message) => {
    expect(() => compile([OUTER, cantons(), second, ...MORE], steps, { show: ['europe'], line: 'Here is Europe.' })).toThrow(message);
  });

  it('a map that an earlier picture showed elsewhere', () => {
    expect(() => compile([OUTER, cantons()], [{ verb: 'grow', group: ['europe'], lines: ['Europe.'] }, close, open()], { show: ['cantons'], line: 'Cantons.' })).toThrow('"cantons" was shown in another place before; use a map of its own here');
  });

  it('an authoring model, whose schema does not know it', () => {
    const script = { id: 's', elements: [{ id: 'a', content: { kind: 'text', text: 'A' } }], start: { show: ['a'], line: 'A.' }, scenes: [{ title: 'S', steps: [open()] }] };
    expect(agentScriptSchema.safeParse(script).success).toBe(false);
    expect(() => compileScript({ id: 's', elements: [OUTER, cantons()], start: { show: ['europe'], line: 'E.' }, scenes: [{ title: 'S', steps: [close, { ...open(), other: 1 } as unknown as VerbStep] }] })).toThrow('Unrecognized key');
  });
});

it('a map knows how many others of the story lie over it', () => {
  const { elements } = story([close]).project.story;
  expect([levelsOver(elements, 'western-europe'), levelsOver(elements, 'ch/cantons'), levelsOver(elements.filter(({ id }) => id !== 'cantons'), 'western-europe')]).toEqual([1, 0, 0]);
});
