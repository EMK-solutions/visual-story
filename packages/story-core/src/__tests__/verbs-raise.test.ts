import { describe, expect, it } from 'vitest';
import { resolveTimeline, seenFrame, stateAt } from '../index';
import type { ElementState, Project } from '../types';
import type { ScriptElement } from '../verbs/cards';
import type { VerbStep } from '../verbs/script';
import { light, mark } from './map-helpers';
import { compile, type Compiled } from './place-helpers';

type Zoom = Extract<VerbStep, { verb: 'zoom' }>;
const tilt = (to = 45, map = 'europe'): VerbStep => ({ verb: 'tilt', map, to, line: 'A closer look.' });
const into = (id: string, rest: Partial<Zoom> = {}): VerbStep => ({ verb: 'zoom', into: id, line: 'Closer.', ...rest });
const back: VerbStep = { verb: 'back', line: 'Back.' };
const corner = (id: string): VerbStep => ({ verb: 'decompose', from: 'europe', keep: [id], into: 'corner', line: 'In detail.' });
const onMap: VerbStep = { verb: 'recompose', into: 'europe', line: 'On the map again.' };
const open: VerbStep = { verb: 'open', region: 'europe-ch', into: 'cantons', line: 'Canton by canton.' };
const up = (codes: string[], raise: 'even' | 'none' = 'even'): VerbStep => light(codes.map((code) => `europe-${code}`), { raise });

const CODES = ['CH', 'DE', 'FR', 'ES', 'IT', 'PT', 'AT'];
const ELEMENTS = [
  { id: 'europe', content: { kind: 'map', map: 'western-europe', regions: CODES, markers: [{ name: 'Zurich', lon: 8.5417, lat: 47.3769 }] } },
  { id: 'cantons', content: { kind: 'map', map: 'ch/cantons', regions: ['ZH', 'BE'] } },
  { id: 'n1', content: { kind: 'stat', value: 41, label: 'Margin' } },
] as ScriptElement[];
const story = (steps: readonly VerbStep[]): Compiled => compile(ELEMENTS, steps, { show: ['europe'], line: 'Here we are.' });

/** The raised countries of a still, by the end of their ids. */
const heightsOn = (states: Readonly<Record<string, ElementState>>): Record<string, number> =>
  Object.fromEntries(Object.entries(states).flatMap(([id, { raise }]) => (raise === undefined ? [] : [[id.replace('europe-', ''), raise]])));
/** Those of the picture after the last step. */
const heights = (steps: readonly VerbStep[]): Record<string, number> => {
  const { project } = story(steps);
  const last = Object.values(project.story.scenes).at(-1)!.beats.at(-1)!.snapshotId;
  return heightsOn(project.story.snapshots.find(({ id }) => id === last)!.states);
};
/** The height of a country at 21 moments of the last move, or of the one so many before it. */
const way = (project: Project, id: string, before = 0): number[] => {
  const move = resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition').at(-1 - before)!;
  return Array.from({ length: 21 }, (_, step) => stateAt(project, move.startSeconds + move.durationSeconds * Math.min(step / 20, 0.9999)).elements.find(({ elementId }) => elementId === id)!.raise ?? 0);
};
const refuse = (steps: readonly VerbStep[], message: string): void => expect(() => story(steps)).toThrow(message);

describe('the height of a map', () => {
  const withHeight = (raiseHeight: number): ScriptElement[] => ELEMENTS.map((each) => (each.id === 'europe' ? ({ ...each, content: { ...each.content, raiseHeight } } as ScriptElement) : each));
  const own = (raiseHeight: number, steps: readonly VerbStep[]): Compiled => compile(withHeight(raiseHeight), steps, { show: ['europe'], line: 'Here we are.' });

  it('is 18 px, or what the map says, the same for all its countries', () => {
    expect(heights([tilt(), up(['de', 'fr'])])).toEqual({ de: 18, fr: 18 });
    expect(heightsOn(own(30, [tilt(), up(['de']), up(['fr'])]).snapshots.at(-1)!.states)).toEqual({ de: 30, fr: 30 });
  });

  it('is 6 to 72 px', () => {
    for (const height of [5, 73]) expect(() => own(height, [tilt()])).toThrow('raiseHeight');
  });

  it('does not follow a value', () => {
    expect(() => story([tilt(), light('europe-de', { raise: 'value' } as object)])).toThrow('raise');
  });
});

describe('`highlight` with `raise`', () => {
  it('lifts the named countries to one height, and changes nothing else', () => {
    const [lifted, flat] = [story([tilt(), up(['de', 'fr'])]), story([tilt(), light(['europe-de', 'europe-fr'])])].map(({ snapshots }) => snapshots.at(-1)!);
    expect(heightsOn(lifted!.states)).toEqual({ de: 18, fr: 18 });
    expect({ ...lifted!.states, 'europe-de': { ...lifted!.states['europe-de'], raise: undefined }, 'europe-fr': { ...lifted!.states['europe-fr'], raise: undefined } }).toEqual(flat!.states);
  });

  it('leaves the others as high as they are, and lets the named ones down', () => {
    expect(heights([tilt(), up(['de']), up(['fr'])])).toEqual({ de: 18, fr: 18 });
    expect(heights([tilt(), up(['de']), light('europe-fr'), light('europe-de')])).toEqual({ de: 18 });
    expect(heights([tilt(), up(['de', 'fr']), up(['de'], 'none')])).toEqual({ fr: 18 });
    expect(heights([tilt(), up(['de', 'fr']), light('europe-es', { others: 'dim' })])).toEqual({ de: 18, fr: 18 });
  });

  it('only goes up while a country rises, with its name on it', () => {
    const { project } = story([tilt(), light('europe-de'), up(['de'])]);
    const heightsNow = way(project, 'europe-de');
    expect(heightsNow[0]).toBe(0);
    expect(heightsNow.at(-1)).toBeCloseTo(18, 1);
    expect(heightsNow.every((height, index) => index === 0 || height >= heightsNow[index - 1]!)).toBe(true);
    const { startSeconds, durationSeconds } = resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition').at(-1)!;
    const nameAt = (share: number): number => seenFrame(project, stateAt(project, startSeconds + share * durationSeconds)).elements.find(({ elementId }) => elementId === 'europe-de-name')!.y;
    expect(nameAt(0) - nameAt(0.9999)).toBeCloseTo(18 * Math.SQRT1_2, 1);
  });

  it('wants a map that is tipped back by 20 degrees', () => {
    refuse([up(['de'])], '"europe" lies flat; tilt the map first');
    refuse([tilt(19), up(['de'])], '"europe" is tipped back by 19; tilt the map first');
    expect(heights([tilt(20), up(['de'])])).toEqual({ de: 18 });
  });

  it('wants countries, at most five, in their place', () => {
    refuse([mark('europe'), tilt(), light(['europe-de', 'europe-zurich'], { raise: 'even' })], '"raise" is for countries, and "europe-zurich" is a marker');
    refuse([tilt(), light('europe', { raise: 'even' })], '"raise" is for countries, and "europe" is a map; name its regions');
    expect(Object.keys(heights([tilt(), up(['de', 'fr', 'es', 'it', 'pt'])]))).toHaveLength(5);
    refuse([tilt(), up(['de', 'fr', 'es', 'it', 'pt']), up(['ch'])], '6 countries would stand raised, and more than 5 are too much to read');
    expect(heights([tilt(), up(['de', 'fr', 'es', 'it', 'pt']), up(['pt'], 'none'), up(['ch'])])).toMatchObject({ ch: 18 });
  });

  it('wants no other map over the country', () => {
    refuse([tilt(), into('europe-ch'), open, up(['ch'])], 'would lift a country of "europe" under the map "cantons"');
    expect(heights([tilt(), into('europe-ch'), open, light('cantons-zh', { raise: 'even' })])).toEqual({ 'cantons-zh': 18 });
  });
});

describe('a raised country', () => {
  const raised = [tilt(), up(['de', 'ch'])];

  it('stays as high in a zoom into it, while the others go down, and `back` raises them again', () => {
    const { project } = story([...raised, into('europe-de')]);
    expect(heightsOn(project.story.snapshots.at(-1)!.states)).toEqual({ de: 18 });
    expect(new Set(way(project, 'europe-de').map((height) => height.toFixed(6)))).toEqual(new Set(['18.000000']));
    expect(way(project, 'europe-ch').at(-1)).toBeCloseTo(0, 1);
    expect(heights([...raised, into('europe-de'), back])).toEqual({ de: 18, ch: 18 });
    expect(heights([...raised, into('europe-fr', { others: 'keep' })])).toEqual({ de: 18, ch: 18 });
    expect(heights([...raised, into('europe-fr')])).toEqual({ fr: 18 });
    expect(heights([...raised, into('europe-fr', { raise: 'none' })])).toEqual({});
  });

  it('goes down when its map is laid flat or nearly so, and stays down', () => {
    expect(heights([...raised, tilt(5)])).toEqual({});
    expect(heights([...raised, tilt(0)])).toEqual({});
    expect(heights([...raised, tilt(0), tilt(45)])).toEqual({});
    expect(heights([...raised, tilt(20)])).toEqual({ de: 18, ch: 18 });
  });

  it('keeps its size on the frame all the way down, also in the south', () => {
    const { project } = story([tilt(), up(['it', 'es', 'pt']), tilt(0)]);
    const move = resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition').at(-1)!;
    const wide = (id: string, share: number): number => seenFrame(project, stateAt(project, move.startSeconds + move.durationSeconds * share)).elements.find(({ elementId }) => elementId === id)!.width;
    for (const id of ['europe-it', 'europe-es', 'europe-pt']) {
      const widths = Array.from({ length: 61 }, (_, step) => wide(id, Math.min(step / 60, 0.9999)));
      const most = 1.03 * Math.max(widths[0]!, widths.at(-1)!);
      expect(Math.max(...widths), id).toBeLessThan(most);
    }
  });

  it('lands flat in a corner, and rises again when it comes back', () => {
    const { project } = story([...raised, corner('europe-de')]);
    expect(heightsOn(project.story.snapshots.at(-1)!.states)).toEqual({});
    const down = way(project, 'europe-de');
    expect([down[0], down.at(-1)]).toEqual([18, expect.closeTo(0, 1)]);
    expect(down.every((height, index) => index === 0 || height <= down[index - 1]!)).toBe(true);
    // The other one goes with its map, as high as it stands.
    expect(new Set(way(project, 'europe-ch'))).toEqual(new Set([18]));
    expect(heights([...raised, corner('europe-de'), onMap])).toEqual({ de: 18, ch: 18 });
  });

  it('lies down before the map of its parts comes over it, and rises after it has gone', () => {
    const { project } = story([...raised, into('europe-ch'), open, back]);
    const [opening, closing] = [way(project, 'europe-ch', 1), way(project, 'europe-ch')];
    expect([opening[0], opening[6], closing[14]]).toEqual([18, expect.closeTo(0, 6), expect.closeTo(0, 6)]);
    expect(closing.at(-1)).toBeCloseTo(18, 1);
  });

  it('goes with its map out of the picture, and comes back with a new one lying flat', () => {
    const only = (items: string[]): VerbStep => ({ verb: 'place', picture: { body: { layout: 'center', items } }, reveal: 'together', lines: ['Only this.'] });
    expect(heights([...raised, only(['n1'])])).toEqual({});
    expect(heights([...raised, only(['n1']), { verb: 'grow', group: ['europe'], lines: ['And the map.'], clear: true }])).toEqual({});
    const { project } = story([...raised, only(['n1'])]);
    // The map fades first, and the number comes after it.
    expect(new Set(way(project, 'europe-de', 1))).toEqual(new Set([18]));
  });
});

describe('a zoom into a country', () => {
  const lastFrame = (project: Project) => stateAt(project, resolveTimeline(project).durationSeconds).elements;
  const tiltNow = (steps: readonly VerbStep[]): number => lastFrame(story(steps).project).find(({ elementId }) => elementId === 'europe')!.tilt ?? 0;

  it('tips a flat map back and raises the country, in one move', () => {
    const { project, snapshots } = story([into('europe-de')]);
    expect([tiltNow([into('europe-de')]), heightsOn(snapshots.at(-1)!.states)]).toEqual([40, { de: 18 }]);
    expect(resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition')).toHaveLength(1);
  });

  it('keeps the tilt that the map has, and goes on to the next country with it', () => {
    expect([tiltNow([tilt(50), into('europe-de')]), heights([tilt(50), into('europe-de')])]).toEqual([50, { de: 18 }]);
    expect([tiltNow([into('europe-de'), into('europe-fr')]), heights([into('europe-de'), into('europe-fr')])]).toEqual([40, { fr: 18 }]);
  });

  it.each([
    ['`raise: none`', [into('europe-de', { raise: 'none' })], 0],
    ['`raise: none` after a zoom that raised one', [into('europe-de'), into('europe-fr', { raise: 'none' })], 0],
    ['`raise: none` on a map that a step tipped back', [tilt(50), into('europe-fr', { raise: 'none' })], 50],
    ['`tilt: 0`', [into('europe-de', { tilt: 0 })], 0],
    ['a slight tilt', [tilt(10), into('europe-de')], 10],
    ['`others: keep`', [into('europe-de', { others: 'keep' })], 0],
  ] as Array<[string, VerbStep[], number]>)('raises nothing with %s', (_, steps, angle) => {
    expect([heights(steps), tiltNow(steps)]).toEqual([{}, angle]);
  });

  it('lands flat where the map cannot be tipped back', () => {
    const inGroup = [{ id: 'group', content: { kind: 'group' } }, { id: 'europe', parentId: 'group', content: { kind: 'map', map: 'western-europe' } }, { id: 'fr', parentId: 'europe', content: { kind: 'map-region', region: 'western-europe/FR' } }] as ScriptElement[];
    const zoomed = (rest: Partial<Zoom> = {}) => compile(inGroup, [into('fr', rest)], { show: ['group'], line: 'A group.' });
    expect(heightsOn(zoomed().snapshots.at(-1)!.states)).toEqual({});
    expect(() => zoomed({ raise: 'even' })).toThrow('only a map on its own can be tipped back');
  });

  it('lies flat again on the way back, and when the country opens, unless a step had tipped the map back', () => {
    expect([tiltNow([into('europe-de'), back]), heights([into('europe-de'), back])]).toEqual([0, {}]);
    expect(tiltNow([into('europe-ch'), open])).toBe(0);
    expect(tiltNow([into('europe-ch'), light(['europe-ch'], { raise: 'none' }), open])).toBe(0);
    expect(heights([into('europe-ch'), open, back])).toEqual({ ch: 18 });
    expect(tiltNow([tilt(45), into('europe-ch'), open])).toBe(45);
    expect(tiltNow([into('europe-ch', { tilt: 30 }), open])).toBe(30);
  });

  it.each([
    [{ raise: 'even', tilt: 10 }, 'rises only out of a map that is tipped back by 20 degrees'],
    [{ raise: 'even', others: 'keep' }, '"raise" does not go with "others": "keep"'],
  ] as Array<[Partial<Zoom>, string]>)('refuses %o', (rest, reason) => {
    expect(() => story([into('europe-de', rest)])).toThrow(reason);
  });
});
