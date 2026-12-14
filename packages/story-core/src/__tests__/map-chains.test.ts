import { describe, expect, it } from 'vitest';
import { getMap, getRegion, pictureTilt, projectLonLat, resolveTimeline, resolveWorldStates, seenBoxes, seenFrame, stateAt, textFont } from '../index';
import type { Camera, Element, ElementState, Project } from '../types';
import type { ScriptElement } from '../verbs/cards';
import type { Corner } from '../verbs/map-layout';
import type { InlineMapMarker } from '../verbs/map-elements';
import { markerBoxes } from '../verbs/map-layout';
import { isCloseUp, mapZoom } from '../verbs/map-sizes';
import type { VerbStep } from '../verbs/script';
import { light, mark } from './map-helpers';
import { compile, midX, midY, type Compiled } from './place-helpers';

/** Stories that go close to countries and back in several steps: no step changes what an earlier one shows, and everything on the map keeps its size and its place. */

type Zoom = Extract<VerbStep, { verb: 'zoom' }>;
const into = (id: string, rest: Partial<Zoom> = {}): VerbStep => ({ verb: 'zoom', into: `europe-${id}`, line: 'Closer to the country.', ...rest });
const back: VerbStep = { verb: 'back', line: 'Back.' };
const corner = (id: string, at: Corner = 'top-right', rest: { fadeFirst?: true } = {}): VerbStep => ({ verb: 'decompose', from: 'europe', keep: [`europe-${id}`], into: 'corner', at, line: 'In detail.', ...rest });
const onMap: VerbStep = { verb: 'recompose', into: 'europe', line: 'On the map again.' };
const worldAgain: VerbStep = { verb: 'recompose', into: 'world', line: 'The world again.' };
const swapped = (out: string, inside: string): VerbStep => ({ verb: 'swap', out, in: inside, line: 'The next one.' });
const open: VerbStep = { verb: 'open', region: 'europe-ch', into: 'cantons', line: 'Canton by canton.' };
const openWorld: VerbStep = { verb: 'open', region: 'world-eu', into: 'europe', line: 'In these countries.' };
const canton = (id: string, rest: Partial<Zoom> = {}): VerbStep => into('ch', { into: `cantons-${id}`, ...rest });
const tip = (to: number, map = 'europe'): VerbStep => ({ verb: 'tilt', map, to, line: 'A closer look.' });
const up = (ids: string[], raise: 'even' | 'value' | 'none' = 'even', rest: Partial<Extract<VerbStep, { verb: 'highlight' }>> = {}): VerbStep => light(ids, { raise, ...(raise === 'value' ? { label: 'figure' } : {}), ...rest });
const cantonToCorner = (id: string, at: Corner = 'top-left'): VerbStep => ({ verb: 'decompose', from: 'cantons', keep: [`cantons-${id}`], into: 'corner', at, line: 'In detail.' });
const nextCanton = (out: string, id: string): VerbStep => ({ verb: 'swap', out: `cantons-${out}`, in: `cantons-${id}`, line: 'The next one.' });
const next = (out: string, id: string, values: Record<string, number> = {}): VerbStep => ({ verb: 'swap', out: `europe-${out}`, in: `europe-${id}`, values, line: 'The next one.' });
const numbers = (items: string[], stay: string): VerbStep => numbersOf(items, `europe-${stay}`);
const numbersOf = (items: string[], stay: string): VerbStep => ({ verb: 'place', picture: { body: { layout: 'row', items } }, stay: [stay], reveal: 'together', lines: ['Its numbers.'] });
/** A zoom to a country that has left its map. */
const closer = (id: string): VerbStep => ({ verb: 'zoom', into: id, line: 'Closer.' });
const alone = (id: string): VerbStep => ({ verb: 'place', picture: { body: { layout: 'row', items: [id] } }, reveal: 'together', lines: ['Only this.'] });
const all = mark('europe');

const MARKERS: InlineMapMarker[] = [
  { name: 'Zurich', lon: 8.5417, lat: 47.3769, country: 'CH', figure: '180 people' },
  { name: 'Geneva', lon: 6.1432, lat: 46.2044, country: 'CH' },
  { name: 'Madrid', lon: -3.7038, lat: 40.4168, country: 'ES' },
  { name: 'Brussels', lon: 4.3517, lat: 50.8503, country: 'BE' },
];
const MARKER_IDS = ['europe-zurich', 'europe-geneva', 'europe-madrid', 'europe-brussels', 'cantons-lausanne'];
const THREE = ['europe-zurich', 'europe-madrid', 'europe-brussels'];
const stat = (id: string, value: number): ScriptElement => ({ id, content: { kind: 'stat', value, label: 'Margin' } });
const ELEMENTS: ScriptElement[] = [
  { id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [{ code: 'CH', figure: '41', value: 41 }, { code: 'BE', value: 12 }, { code: 'FR', figure: '90', value: 90 }, { code: 'LU', value: 3 }, { code: 'PT', value: 20 }, { code: 'ES', value: 60 }], markers: MARKERS, scale: {} } },
  { id: 'legend', content: { kind: 'legend', mapId: 'europe' } },
  { id: 'cantons', content: { kind: 'map', map: 'ch/cantons', regions: [{ code: 'ZH', value: 1240 }, { code: 'BE', figure: '860', value: 860 }, { code: 'AI', value: 0 }, { code: 'GE', value: 690 }], markers: [{ name: 'Lausanne', lon: 6.6323, lat: 46.5197 }], scale: {} } },
  { id: 'world', content: { kind: 'map', map: 'world', regions: ['AF', 'AS', 'EU', 'OC'] } },
  { id: 'cantons-legend', content: { kind: 'legend', mapId: 'cantons' } },
  { id: 'heights-legend', content: { kind: 'legend', mapId: 'europe', heights: 'Height: revenue, from 0' } },
  stat('n1', 41),
  stat('n2', 27),
] as ScriptElement[];
/** The map that a story begins with. */
const startOf = (steps: readonly VerbStep[]): string[] => [JSON.stringify(steps).includes('"world') ? 'world' : 'europe'];
/** Only the elements a story uses: the checks go over all of them at every moment. */
const story = (steps: readonly VerbStep[], show: string[] = startOf(steps), elements: readonly ScriptElement[] = ELEMENTS): Compiled => {
  const isUsed = (id: string): boolean => JSON.stringify([steps, show]).includes(`"${id}`);
  const needs = (id: string): boolean => !/^(cantons|world)/.test(id) || isUsed(id.split('-')[0]!);
  return compile(elements.filter(({ id }) => needs(id) && (!id.endsWith('-legend') || isUsed(id))), steps, { show, line: 'Here we are.' });
};

const CHAINS: Record<string, VerbStep[]> = {
  'a number at the second country': [all, into('ch'), into('fr', { reveal: ['n1'] }), back, back],
  'a legend close to a country': [into('ch', { label: 'figure' }), light('europe-fr', { others: 'dim', legend: 'legend' }), back],
  'two countries and two steps back': [all, into('ch'), into('be'), back, back],
  'a marker that comes close to its country': [mark(THREE), into('ch'), mark('europe-geneva'), back, mark('europe-geneva'), into('fr')],
  'names over the whole map': [light(['europe-ch', 'europe-fr', 'europe-be']), all, into('ch'), into('fr'), light('europe-fr'), back, back],
  'a number shown twice': [all, into('ch', { reveal: ['n1'] }), back, into('fr', { reveal: ['n1', 'n2'] }), back, into('be', { reveal: ['n2'], return: { line: 'Back.' } })],
  'three countries from one': [all, into('fr'), into('ch'), back, into('be'), back, into('es'), back, back],
  'the rest of the map kept': [all, into('be', { others: 'keep' }), into('lu', { others: 'faint' }), light('europe-zurich', { label: 'figure', others: 'dim' }), back, back, into('pt')],
  'a country in the corner and on its map again': [light(['europe-fr', 'europe-ch'], { label: 'name' }), corner('fr'), onMap, light('europe-be')],
  'a corner after a zoom, then both ways back': [all, into('ch', { others: 'fade' }), corner('ch', 'top-left'), onMap, back, into('fr')],
  'a step back from the corner': [all, into('fr'), into('ch', { label: 'figure' }), corner('ch'), back, back],
  'numbers beside a country in the corner': [mark(THREE), light('europe-fr', { label: 'figure', others: 'dim' }), corner('fr'), numbers(['n1', 'n2'], 'fr'), onMap, mark('europe-geneva'), into('ch')],
  'numbers in the corner after a zoom, and back': [all, into('lu'), corner('lu', 'bottom-right'), numbers(['n2'], 'lu'), back, light('europe-lu')],
  'one corner after the other': [light('europe-es'), corner('es'), corner('es', 'bottom-left'), onMap, corner('be', 'top-left'), onMap],
  'the next country in the corner, then the map': [light(['europe-fr', 'europe-ch'], { label: 'name' }), corner('fr'), next('fr', 'ch'), onMap, light('europe-be')],
  'three countries with numbers after a zoom': [mark(THREE), into('fr', { others: 'fade' }), corner('fr', 'top-left'), numbers(['n1'], 'fr'), next('fr', 'lu', { n1: 3 }), next('lu', 'ch'), onMap, back, into('ch')],
  'a country opened into its parts, with their legend, and back': [all, into('ch', { others: 'fade' }), open, light(['cantons-zh', 'cantons-be'], { label: 'name' }), light('cantons-be', { label: 'figure' }), light('cantons', { label: 'none', legend: 'cantons-legend' }), mark('cantons-lausanne'), back, back],
  'another country from an opened one': [all, into('ch'), open, light('cantons-zh'), into('fr'), back, back, back],
  'a country opened twice': [into('ch', { label: 'figure' }), open, light('cantons-ai'), back, open, light('cantons-be'), back, light('europe-fr', { others: 'dim' }), back],
  'close to parts of an opened country': [into('ch'), open, mark('cantons-lausanne'), canton('ge', { label: 'name' }), back, canton('zh', { others: 'fade', reveal: ['n1'] }), light('cantons-be'), back, back, into('fr')],
  'a part of an opened country in the corner, the next one, and all ways back': [all, into('ch', { others: 'fade' }), open, light('cantons-zh'), cantonToCorner('zh'), numbersOf(['n1'], 'cantons-zh'), nextCanton('zh', 'be'), { verb: 'recompose', into: 'cantons', line: 'On its map again.' }, back, back],
  'a country from its corner and then opened': [light('europe-fr'), corner('fr'), onMap, into('ch'), open, cantonToCorner('ge', 'bottom-right'), back, back],
  'from the world to a canton and all the way back': [light('world-eu'), openWorld, light('europe-fr', { label: 'figure' }), into('ch', { others: 'fade' }), open, light('cantons-zh'), back, back, back, light('world-af')],
  'the world, then a country in the corner, the next one, and back': [light('world-eu'), openWorld, mark(THREE), into('fr'), corner('fr'), next('fr', 'ch'), onMap, back, back],
  // The review round of MP3.
  'numbers beside a country that was never lit, then the map': [corner('fr'), numbers(['n1'], 'fr'), onMap, light('europe-be')],
  'a country that had stepped back, in the corner': [light(['europe-fr', 'europe-be']), light('europe-be', { others: 'dim' }), corner('fr'), numbers(['n1'], 'fr'), onMap],
  'a canton in the corner, then the map under it': [into('ch', { others: 'fade' }), open, light('cantons-zh'), cantonToCorner('zh'), onMap, light('cantons-be'), back],
  'a country in the corner, the world, and the continent again': [openWorld, light('europe-fr'), corner('fr'), worldAgain, openWorld, light('europe-fr'), back],
  'a canton instead of its country, then the map and the cantons': [light('europe-ch'), corner('ch'), swapped('europe-ch', 'cantons-zh'), onMap, into('ch'), open, back, back],
  'a zoom there and back, then a country in the corner': [light('europe-fr'), into('be', { return: { line: 'Back.' } }), corner('fr'), onMap, light('europe-es')],
  'cantons and back, then the country in the corner': [into('ch'), open, back, corner('ch'), onMap, back],
  'a quiet fade before the corner': [light('europe-ch'), corner('fr', 'top-right', { fadeFirst: true }), onMap, light('europe-es')],
  'back from the second country in the corner': [all, into('fr', { others: 'fade' }), corner('fr'), next('fr', 'es'), back, light('europe-fr')],
  // Round 2.
  'the continent opened again, lit and named': [light('world-eu', { label: 'name' }), openWorld, corner('fr'), worldAgain, openWorld],
  'the country opened after a canton stood for it': [corner('ch'), swapped('europe-ch', 'cantons-zh'), onMap, into('ch', { label: 'name' }), open],
  'a number close to a country in the corner, and back': [corner('es'), closer('europe-es'), alone('n1'), back],
  'a number close to a country in the header, and back': [{ verb: 'decompose', from: 'europe', keep: ['europe-es'], line: 'On its own.' }, closer('europe-es'), alone('n1'), back],
  'a map beside a country in the corner, and that picture again': [light('europe-lu'), corner('lu', 'bottom-left'), { verb: 'grow', group: ['europe'], lines: ['And the map.'] }, swapped('europe-lu', 'cantons-zh'), alone('n1'), onMap],
  'the same from another corner': [light('europe-lu'), corner('lu', 'bottom-left'), { verb: 'grow', group: ['europe'], lines: ['And the map.'] }, corner('lu', 'top-right'), alone('n1'), onMap],
  // With a tilted map.
  'a tilted map, two countries and two steps back, and flat again': [all, light('europe-fr', { label: 'figure' }), tip(45), into('ch', { tilt: 55 }), into('fr', { reveal: ['n1'] }), back, light('europe-be', { others: 'dim' }), back, tip(0)],
  'tilted on the way there, with a return, and its cantons': [all, into('fr', { tilt: 30, return: { line: 'Back.' } }), into('ch', { tilt: 50, others: 'fade' }), open, light('cantons-zh'), canton('ge'), back, back, back],
  'from a tilted world to a canton and back': [tip(45, 'world'), openWorld, mark(THREE), into('ch'), tip(20), open, tip(50, 'cantons'), back, back, back, light('world-af')],
  'a country leaves a tilted map for the corner, the next one, and back': [mark(THREE), light('europe-fr'), tip(45), corner('fr', 'top-left', { fadeFirst: true }), numbers(['n1'], 'fr'), next('fr', 'es'), onMap, into('es'), corner('es'), onMap, back],
  'a canton from a tilted map in the corner, its map, and the one under it': [into('ch', { tilt: 45 }), open, light('cantons-zh'), cantonToCorner('zh'), { verb: 'recompose', into: 'cantons', line: 'On its map again.' }, onMap, back],
  'a country in the header of a tilted map, and a new flat one': [tip(45), { verb: 'decompose', from: 'europe', keep: ['europe-es'], line: 'On its own.' }, closer('europe-es'), alone('n1'), back, onMap, alone('n1'), { verb: 'grow', group: ['europe'], lines: ['And the map.'], clear: true }],
  // Found by the random check of MP4.3b.
  'far from opened cantons that still show on the tilted map': [into('be', { others: 'keep' }), open, tip(45), into('pt', { others: 'keep' }), back, back],
  'a map over a country in the corner, and back to the still on which it left a tilted map': [tip(20), into('es', { others: 'keep', tilt: 30 }), corner('es', 'top-left'), { verb: 'grow', group: ['cantons'], lines: ['And the cantons.'] }, back],
  // With raised countries.
  'countries rise, into one of them, into a quiet one, and back': [all, tip(45), up(['europe-fr', 'europe-ch']), into('ch'), into('es', { others: 'keep' }), back, back, up(['europe-fr'], 'none'), tip(0)],
  'heights by value, the next one alone, and a raised country in the corner': [tip(55), up(['europe-fr', 'europe-ch'], 'value', { legend: 'heights-legend' }), light('europe-es', { others: 'dim' }), up(['europe-fr'], 'value'), corner('fr', 'top-left', { fadeFirst: true }), numbers(['n1'], 'fr'), onMap, into('fr', { tilt: 10 }), back],
  'a raised country opens into raised cantons': [tip(30), up(['europe-ch', 'europe-es']), into('ch', { others: 'fade' }), open, up(['cantons-zh']), cantonToCorner('zh'), { verb: 'recompose', into: 'cantons', line: 'On its map again.' }, back, back],
  'a raised continent and the countries in it': [tip(45, 'world'), up(['world-eu', 'world-af']), openWorld, up(['europe-be']), { verb: 'zoom', into: 'europe-be', return: { line: 'Back.' }, line: 'Closer.' }, back],
  'a wide view from a close one': [into('lu'), all, into('es', { others: 'fade' }), back, light('europe', { legend: 'legend' }), back],
};

/** World states of what shows on a still. */
const shownOn = (project: Project, id: string): Record<string, ElementState> => {
  const states = project.story.snapshots.find((each) => each.id === id)!.states;
  return Object.fromEntries(Object.entries(resolveWorldStates(project.story.elements, states)).filter(([, { opacity, draw }]) => opacity > 0.01 && draw !== 0));
};

describe('a step on a map', () => {
  it.each(Object.entries(CHAINS))('leaves every visible element of earlier stills as it was: %s', (_, steps) => {
    for (let count = 1; count <= steps.length; count += 1) {
      const [before, after] = [count - 1, count].map((length) => story(steps.slice(0, length), startOf(steps)).project) as [Project, Project];
      for (const { id, camera } of before.story.snapshots) {
        expect(shownOn(after, id), `step ${count}, still ${id}`).toEqual(shownOn(before, id));
        expect(after.story.snapshots.find((each) => each.id === id)!.camera).toEqual(camera);
      }
      const shown = new Set(before.story.snapshots.flatMap(({ id }) => Object.keys(shownOn(before, id))));
      for (const { id, content } of before.story.elements) if (shown.has(id)) expect(after.story.elements.find((each) => each.id === id)!.content, `step ${count}, ${id}`).toEqual(content);
    }
  });

  it.each(Object.entries(CHAINS))('changes nothing on screen in the moment in which a map gets ready: %s', (_, steps) => {
    const { project } = story(steps);
    for (const { id, durationSeconds, fromSnapshotId, toSnapshotId } of project.story.transitions) {
      if (durationSeconds === 0.1) expect(shownOn(project, toSnapshotId), id).toEqual(shownOn(project, fromSnapshotId));
    }
  });

  it('keeps the name and the figure of the country close up when the next step brings something in', () => {
    const name = story([all, into('ch'), into('fr', { reveal: ['n1'] })]);
    const alone = story([all, into('ch')]);
    expect(name.snapshots[2]!.states['europe-ch-name']).toEqual(alone.snapshots[2]!.states['europe-ch-name']);
    expect(name.snapshots[2]!.states['europe-ch-name']!.opacity).toBe(1);
    expect(story(CHAINS['a legend close to a country']!).snapshots[1]!.states['europe-ch-figure']!.opacity).toBe(1);
  });
});

const INDEX = getMap('western-europe')!;
const MOMENTS = Array.from({ length: 61 }, (_, step) => step / 60);

/** Calls back at 61 moments of every move. `dropping`: what the step drops in with this move. */
function eachMoment(project: Project, check: (at: { elements: Record<string, ElementState>; camera: Camera; label: string; dropping: ReadonlySet<string>; ends: Array<Record<string, ElementState>> }) => void): void {
  const { segments } = resolveTimeline(project);
  for (const move of segments) {
    if (move.kind !== 'transition') continue;
    const [from, to] = [move.fromSnapshotId, move.toSnapshotId].map((id) => project.story.snapshots.find((each) => each.id === id)!);
    const isStill = JSON.stringify(from!.camera) === JSON.stringify(to!.camera);
    const dropping = new Set(isStill ? Object.keys(to!.states).filter((id) => (from!.states[id]?.opacity ?? 0) < 0.01 && to!.states[id]!.opacity > 0.01) : []);
    for (const share of MOMENTS) {
      const frame = stateAt(project, move.startSeconds + move.durationSeconds * Math.min(share, 0.9999));
      check({ elements: Object.fromEntries(frame.elements.map((each) => [each.elementId, each])), camera: frame.camera, label: `${move.transitionId} at ${share.toFixed(2)}`, dropping, ends: [from!.states, to!.states] });
    }
  }
}

/** The place of a marker in units of its map. */
const cityOf = (marker: Element) => {
  const { lon, lat } = marker.content as Extract<Element['content'], { kind: 'marker' }>;
  const index = marker.parentId === 'cantons' ? getMap('ch/cantons')! : INDEX;
  return { index, at: projectLonLat(index, lon, lat) };
};

describe('markers in several steps', () => {
  it.each(Object.entries(CHAINS))('are on their city, as large as ever, with their labels beside them, at 61 moments of every move: %s', (_, steps) => {
    const { project } = story(steps);
    eachMoment(project, ({ elements, camera, label, dropping, ends }) => {
      const by = 1920 / camera.width;
      // One size, unless the dot gets larger or smaller in this move.
      const dots = new Map(MARKER_IDS.map((id) => [id, ends.map((states) => 16 * (1 + 0.6 * (states[id]?.highlight ?? 0))).sort((a, b) => a - b)] as const));
      for (const marker of project.story.elements) {
        const { content } = marker;
        const dot = elements[marker.id]!;
        if (content.kind !== 'marker' || dropping.has(marker.id) || dot.opacity < 0.001) continue;
        const map = elements[marker.parentId!]!;
        const { index, at } = cityOf(marker);
        const city = { x: map.x + (at.x * map.width) / index.width, y: map.y + (at.y * map.height) / index.height };
        expect((midX(dot) - city.x) * by, `${marker.id} across, ${label}`).toBeCloseTo(0, 2);
        expect((midY(dot) - city.y) * by, `${marker.id} down, ${label}`).toBeCloseTo(0, 2);
        const [least, most] = dots.get(marker.id)!;
        expect(dot.width * by, `${marker.id} size, ${label}`).toBeGreaterThan(least - 0.005);
        expect(dot.width * by, `${marker.id} size, ${label}`).toBeLessThan(most + 0.005);
        for (const [id, box] of Object.entries(markerBoxes(marker, project.story.elements).labels)) {
          const text = elements[id]!;
          if (text.opacity < 0.001) continue;
          expect([(text.x - city.x) * by, (text.y - city.y) * by, text.height * by], `${id}, ${label}`).toEqual([box.x, box.y, box.height].map((each) => expect.closeTo(each, 2)));
        }
      }
    });
  });
});

describe('names of countries in several steps', () => {
  it.each(Object.entries(CHAINS))('go from the size of one still to that of the other along with the camera: %s', (_, steps) => {
    const { project } = story(steps);
    const sizes: Record<string, { move: string; heights: number[] }> = {};
    eachMoment(project, ({ elements, camera, label, dropping }) => {
      for (const { id, parentId } of project.story.elements) {
        const { opacity, height } = elements[id]!;
        if (!parentId?.match(/^(europe|cantons|world)-..$/) || dropping.has(id) || opacity < 0.001) continue;
        const move = label.split(' at ')[0]!;
        if (sizes[`${id} ${move}`] === undefined) sizes[`${id} ${move}`] = { move, heights: [] };
        sizes[`${id} ${move}`]!.heights.push((height * 1920) / camera.width);
      }
    });
    const { snapshots, transitions } = project.story;
    for (const [key, { move, heights }] of Object.entries(sizes)) {
      const { fromSnapshotId, toSnapshotId } = transitions.find(({ id }) => id === move)!;
      const ends = [fromSnapshotId, toSnapshotId].map((each) => {
        const still = snapshots.find(({ id }) => id === each)!;
        return (resolveWorldStates(project.story.elements, still.states)[key.split(' ')[0]!]!.height * 1920) / still.camera!.width;
      });
      expect(Math.max(...heights), key).toBeLessThanOrEqual(Math.max(...ends) + 0.01);
      expect(Math.min(...heights), key).toBeGreaterThanOrEqual(Math.min(...ends) - 0.01);
      // Close to a country off its map, the name is as large as the camera makes it.
      const stills = [fromSnapshotId, toSnapshotId].map((each) => snapshots.find(({ id }) => id === each)!);
      const regionId = project.story.elements.find(({ id }) => id === key.split(' ')[0])!.parentId!;
      if (stills.some(({ states }) => states[regionId]?.detached) && stills.some(({ camera }) => camera!.width < 1920)) continue;
      // The larger end is the close view of a country: type of 40 px, or a figure of 52 px.
      expect(Math.max(...ends), key).toBeLessThan(105);
    }
  });

  const fontOf = (compiled: Compiled, index: number, id: string): number => Math.round(textFont((compiled.world(index)[id]!.height * 1920) / compiled.snapshots.at(index)!.camera!.width));

  it('keep the close size as long as the camera stays, whatever is highlighted', () => {
    const close = story([all, into('fr'), light('europe-fr'), light('europe-es', { others: 'dim' }), light('europe-madrid')]);
    expect([-4, -3, -2, -1].map((index) => fontOf(close, index, 'europe-fr-name'))).toEqual([40, 40, 40, 40]);
    for (const index of [-3, -2, -1]) expect(isCloseUp(close.world(index)['europe-fr'], close.world(index).europe, mapZoom(close.world(index).europe!, close.snapshots.at(index)!.camera!))).toBe(true);
    expect(fontOf(close, -2, 'europe-es-name')).toBe(28);
  });

  it('have the size of the distance again when the camera has left, also after `back`', () => {
    const left = story([into('fr'), light('europe-fr'), into('es', { others: 'keep' }), back, light('europe-fr', { label: 'figure' }), back]);
    const sizes = left.project.story.scenes[left.project.story.sceneIds[0]!]!.beats.map(({ snapshotId }) => fontOf(left, left.snapshots.findIndex(({ id }) => id === snapshotId), 'europe-fr-name'));
    expect(sizes).toEqual([28, 40, 40, 28, 40, 40, 28]);
  });
});

describe('numbers in several steps', () => {
  /** Boxes of a number wherever it shows in a move. */
  const placesOf = (project: Project, id: string): Record<string, Set<string>> => {
    const places: Record<string, Set<string>> = {};
    eachMoment(project, ({ elements, label }) => {
      const { x, y, width, height, opacity } = elements[id]!;
      if (opacity > 0.001) (places[label.split(' at ')[0]!] ??= new Set()).add([x, y, width, height].map((each) => each.toFixed(3)).join(' '));
    });
    return places;
  };

  it.each([
    ['back', [into('ch', { reveal: ['n1'] }), back, into('fr', { reveal: ['n1'] }), back, into('ch', { reveal: ['n1'] })]],
    ['return', [into('ch', { reveal: ['n1'], return: { line: 'Back.' } }), into('fr', { reveal: ['n1'], return: { line: 'Back.' } })]],
    ['a step on the map', [into('ch', { reveal: ['n1'] }), back, light('europe-fr'), into('fr', { reveal: ['n1'] }), back]],
    ['a step back to a view in between', [into('fr', { reveal: ['n1'] }), back, into('be', { others: 'keep' }), into('es', { reveal: ['n1'] }), back, into('es', { return: { line: 'Back.' } }), back]],
    ['another country', [into('ch', { reveal: ['n1'] }), into('be'), into('fr', { reveal: ['n1'] }), back, back, back]],
  ] as Array<[string, VerbStep[]]>)('come up and go in their place every time they are used, after `%s`', (_, steps) => {
    const places = placesOf(story(steps).project, 'n1');
    expect(Object.keys(places).length).toBeGreaterThan(2);
    for (const [move, boxes] of Object.entries(places)) expect([...boxes], move).toHaveLength(1);
  });

  it('leave with `return` as early as with `back`', () => {
    const gone = (steps: VerbStep[]): number[] => {
      const { project } = story(steps);
      const last = resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition').at(-1)!;
      return MOMENTS.map((share) => stateAt(project, last.startSeconds + last.durationSeconds * Math.min(share, 0.999)).elements.find(({ elementId }) => elementId === 'n1')!.opacity);
    };
    const returned = gone([into('ch', { reveal: ['n1'], return: { line: 'Back.' } })]);
    expect(returned).toEqual(gone([into('ch', { reveal: ['n1'] }), back]));
    expect(returned[27]).toBeCloseTo(0);
  });

  it('count while a line is spoken, and show their value at once without one', () => {
    const steps = (line: string | undefined): VerbStep => ({ verb: 'zoom', into: 'europe-ch', reveal: ['n1'], ...(line === undefined ? {} : { line }) });
    expect(story([steps('A good margin.')]).snapshots.at(-1)!.states.n1!.counting).toBe(true);
    const silent = story([steps(undefined), light('europe-ch')]);
    expect(silent.snapshots.some(({ states }) => states.n1?.counting)).toBe(false);
    eachMoment(silent.project, ({ elements, label }) => expect((elements.n1 as { counted?: number }).counted, label).toBeUndefined());
  });

  it('cannot be one that showed in another shape before, and can be one that a zoom revealed', () => {
    const shown = story([into('ch', { others: 'dim' }), into('fr', { reveal: ['n1'] })], ['europe', 'n2']);
    expect(shown.snapshots.at(-1)!.states.n1!.opacity).toBe(1);
    expect(() => story([into('ch'), into('fr', { reveal: ['n2'] })], ['europe', 'n2'])).toThrow('"n2" shows in an earlier picture, and would look different there; use a number of its own beside "europe-fr"');
    expect(() => story([into('ch', { reveal: ['n1'] }), back, into('fr', { reveal: ['n1'] })])).not.toThrow();
  });
});

describe('`drill` into a region', () => {
  it('takes every field of `zoom`', () => {
    const fields = { into: 'europe-ch', others: 'fade', label: 'figure', fill: 0.4, reveal: ['n1'], revealAt: 'left', line: 'Closer.' } satisfies Partial<Zoom>;
    const [drilled, zoomed] = [story([{ verb: 'drill', ...fields }]), story([{ verb: 'zoom', ...fields }])];
    expect(drilled.snapshots).toEqual(zoomed.snapshots);
    expect(drilled.transitions).toEqual(zoomed.transitions);
    expect(story([{ verb: 'drill', into: 'europe-ch', carry: ['n2'] }], ['europe', 'n2']).snapshots.at(-1)!.states.n2!.opacity).toBe(1);
  });
});

describe('a country in a corner, in several steps', () => {
  const CORNERED = Object.entries(CHAINS).filter(([, steps]) => steps.some((step) => step.verb === 'decompose'));

  it.each(CORNERED)('leaves a map that fades as one, and comes back to one that does: %s', (_, steps) => {
    const { project, snapshots } = story(steps);
    const maps = project.story.elements.filter(({ content }) => content.kind === 'map');
    const shows = (states: Record<string, ElementState> | undefined, id: string) => (states?.[id]?.opacity ?? 0) > 0.01;
    const hasLeft = new Set(maps.flatMap(({ id }) => snapshots.flatMap(({ states }, index) => (index > 0 && !shows(states, id) && shows(snapshots[index - 1]!.states, id) ? [`${id} ${index}`] : []))));
    eachMoment(project, ({ elements, label, ends }) => {
      const onTheirOwn = ends.some((states) => project.story.elements.some(({ id }) => states[id]?.detached));
      for (const { id, parentId, content } of project.story.elements) {
        if (content.kind !== 'region' || ends.some((states) => states[id]?.detached)) continue;
        expect(elements[id]!.opacity, `${id}, ${label}`).toBeCloseTo(elements[parentId!]!.opacity, 2);
      }
      // A map that comes or goes keeps its look meanwhile: no land that flashes, no colour that runs.
      // Not out of the still it left to: that one has the look it left with.
      // Where no country stands alone, one map may open into the other: verbs-open.test.ts.
      for (const { id: map } of onTheirOwn ? maps : maps.filter(({ id }) => id === 'europe' && !ends.some((states) => shows(states, 'cantons')))) {
        const seen = ends.filter((states) => shows(states, map));
        const from = snapshots.findIndex(({ states }) => states === ends[0]);
        if (seen.length !== 1 || (seen[0] !== ends[0] && hasLeft.has(`${map} ${from}`))) continue;
        expect(elements[map]!.dim ?? 0, `${map}, ${label}`).toBeCloseTo(seen[0]![map]!.dim ?? 0);
        for (const { id, parentId, content } of project.story.elements) if (content.kind === 'region' && parentId === map && !ends.some((states) => states[id]?.detached)) expect(elements[id]!.highlight ?? 0, `${id}, ${label}`).toBeCloseTo(seen[0]![id]!.highlight ?? 0);
      }
    });
  });

  it.each(CORNERED)('is never stretched, and never hidden on its way: %s', (_, steps) => {
    const { project } = story(steps);
    eachMoment(project, ({ elements, label, ends }) => {
      for (const { id, parentId, content } of project.story.elements) {
        if (content.kind !== 'region' || !ends.some((states) => states[id]?.detached)) continue;
        const { width, height, opacity } = elements[id]!;
        const natural = getRegion(content.region)!.box;
        expect((width * natural.height) / (height * natural.width), `${id}, ${label}`).toBeCloseTo(1, 5);
        if (ends.every((states) => (states[id]?.opacity ?? 0) > 0.99 && (states[id]!.detached === true || (states[parentId!]?.opacity ?? 0) > 0.99))) expect(opacity, `${id}, ${label}`).toBeCloseTo(1);
      }
    });
  });
});

describe('a tilted map, in several steps', () => {
  const TILTED = Object.entries(CHAINS).filter(([, steps]) => steps.some((step) => step.verb === 'tilt' || (step.verb === 'zoom' && step.tilt !== undefined)));

  it.each(TILTED)('has one tilt for all its maps, which goes from one picture to the next with the camera: %s', (_, steps) => {
    const { project } = story(steps);
    const { elements: all } = project.story;
    const maps = all.filter(({ content }) => content.kind === 'map').map(({ id }) => id);
    eachMoment(project, ({ elements, label, ends }) => {
      const [from, to] = ends.map((states) => pictureTilt(all, states));
      const range = [from ?? to ?? 0, to ?? from ?? 0].sort((a, b) => a - b) as [number, number];
      const now = maps.filter((id) => elements[id]!.opacity > 0.001).map((id) => elements[id]!.tilt ?? 0);
      expect(new Set(now).size, label).toBeLessThanOrEqual(1);
      for (const each of now) expect(each, label).toBeGreaterThanOrEqual(range[0] - 1e-6);
      const leaving = all.filter(({ content }) => content.kind === 'region').map(({ id }) => elements[id]!.tilt ?? 0);
      expect(Math.min(0, ...leaving), label).toBe(0);
      expect(Math.max(0, ...now, ...leaving), label).toBeLessThanOrEqual(range[1] + 1e-6);
    });
    for (const { id, states } of project.story.snapshots) for (const { id: part, content } of all) if (content.kind !== 'map') expect(states[part]?.tilt, `${part} on ${id}`).toBeUndefined();
  });

  it.each(TILTED)('is seen without a jump where a move meets a still: %s', (_, steps) => {
    const { project } = story(steps);
    const seenOn = (index: number): Record<string, ElementState> => {
      const { states, camera } = project.story.snapshots[index]!;
      return seenBoxes(project.story.elements, resolveWorldStates(project.story.elements, states), camera!, project.frame);
    };
    for (const move of resolveTimeline(project).segments) {
      if (move.kind !== 'transition') continue;
      [[move.fromSnapshotId, 1e-6], [move.toSnapshotId, move.durationSeconds - 1e-6]].forEach(([id, seconds]) => {
        const still = project.story.snapshots.findIndex((each) => each.id === id);
        const by = 1920 / project.story.snapshots[still]!.camera!.width;
        const frame = seenFrame(project, stateAt(project, move.startSeconds + Number(seconds)));
        for (const [part, box] of Object.entries(seenOn(still))) {
          const moment = frame.elements.find(({ elementId }) => elementId === part)!;
          if (box.opacity > 0.01 && box.draw === undefined) expect(Math.hypot(moment.x - box.x, moment.y - box.y) * by, `${part} on ${String(id)}`).toBeLessThan(0.1);
        }
      });
    }
  });

  it.each(TILTED.filter(([, steps]) => steps.some((step) => step.verb === 'highlight' && step.raise !== undefined)))('keeps every height between those of the two pictures, without a jump: %s', (_, steps) => {
    const { project } = story(steps);
    const regions = project.story.elements.filter(({ content }) => content.kind === 'region');
    const heightOf = (states: Readonly<Record<string, ElementState>>, id: string): number => states[id]?.raise ?? 0;
    let before: Record<string, ElementState> | undefined;
    let raised = 0;
    eachMoment(project, ({ elements, label, ends }) => {
      for (const { id, parentId } of regions) {
        const [from, to] = ends.map((states) => heightOf(states, id)) as [number, number];
        const now = heightOf(elements, id);
        raised = Math.max(raised, now);
        expect(now, `${id} ${label}`).toBeGreaterThanOrEqual(0);
        expect(now, `${id} ${label}`).toBeLessThanOrEqual(Math.max(from, to) + 1e-6);
        if (before && elements[parentId!]!.opacity > 0.01 && before[parentId!]!.opacity > 0.01) expect(Math.abs(now - heightOf(before, id)), `${id} ${label}`).toBeLessThan(15);
      }
      before = elements as Record<string, ElementState>;
    });
    expect(raised).toBeGreaterThan(35);
  });

  it('keeps its tilt beside cantons that the camera leaves behind', () => {
    const { snapshots } = story(CHAINS['far from opened cantons that still show on the tilted map']!.slice(0, 4));
    expect(snapshots.at(-1)!.states).toMatchObject({ europe: { tilt: 45 }, cantons: { tilt: 45 } });
  });
});

describe('a country with a photo, in several steps', () => {
  const PHOTOS = new Set(['CH', 'FR']);
  /** The same elements, in which Switzerland and France have a tone instead of a value, and perhaps a photo. */
  const elementsWith = (extra: { photo?: string }): ScriptElement[] =>
    ELEMENTS.map((element) => {
      const { content } = element;
      if (element.id !== 'europe' || content.kind !== 'map' || !('regions' in content)) return element;
      const regions = content.regions.map((each) => (typeof each === 'string' || !PHOTOS.has(each.code) ? each : { code: each.code, figure: 'Figure', tone: 'accent' as const, ...extra }));
      return { ...element, content: { ...content, regions } } as ScriptElement;
    });
  const [plain, withPhoto] = [elementsWith({}), elementsWith({ photo: 'alps.jpg' })];
  const isByValue = (steps: readonly VerbStep[]): boolean => steps.some((step) => step.verb === 'highlight' && step.raise === 'value');

  it.each(Object.entries(CHAINS).filter(([, steps]) => !isByValue(steps)))('moves and looks in every state as without it: %s', (_, steps) => {
    const [one, other] = [plain, withPhoto].map((elements) => story(steps, startOf(steps), elements).project) as [Project, Project];
    expect(other.story.elements.filter(({ content }) => content.kind === 'region' && content.photo === 'alps.jpg')).toHaveLength(2);
    expect(other.story.snapshots).toEqual(one.story.snapshots);
    expect(other.story.transitions).toEqual(one.story.transitions);
    for (const { startSeconds, durationSeconds } of resolveTimeline(one).segments) {
      for (const share of [0, 0.3, 0.7]) expect(stateAt(other, startSeconds + share * durationSeconds)).toEqual(stateAt(one, startSeconds + share * durationSeconds));
    }
  });
});

describe('a map that comes back', () => {
  const chain = (name: string, count?: number): Compiled => story(CHAINS[name]!.slice(0, count), startOf(CHAINS[name]!));
  const stillOf = ({ project }: Compiled, index: number) => {
    const { snapshotId } = Object.values(project.story.scenes).flatMap(({ beats }) => beats).at(index)!;
    return { shown: shownOn(project, snapshotId), camera: project.story.snapshots.find(({ id }) => id === snapshotId)!.camera };
  };
  /** The picture after the last of the first `count` steps. */
  const after = (name: string, count: number) => stillOf(chain(name, count), -1);
  /** The regions of a map that are not in their place and at full strength on a still. */
  const holes = ({ project, snapshots }: Compiled, map: string, index = -1): string[] =>
    project.story.elements.filter(({ id, parentId, content }) => content.kind === 'region' && parentId === map && (snapshots.at(index)!.states[id]?.detached || snapshots.at(index)!.states[id]?.opacity !== 1)).map(({ id }) => id);

  it('leaves the colour of the country in the corner as it was beside the numbers', () => {
    const name = 'numbers beside a country that was never lit, then the map';
    const { snapshots } = chain(name, 3);
    expect(snapshots.filter(({ states }) => states['europe-fr']?.detached).map(({ states }) => states['europe-fr']!.highlight)).not.toContain(0);
  });

  it('shows the name of a country that had stepped back in full strength in the corner, and as it was on the map again', () => {
    const name = 'a country that had stepped back, in the corner';
    expect([2, 3, 4, 5].map((count) => after(name, count).shown['europe-fr-name']!.opacity)).toEqual([0.5, 1, 1, 0.5]);
  });

  it.each([
    ['a canton in the corner, then the map under it', 5, 'cantons'],
    ['a country in the corner, the world, and the continent again', 5, 'europe'],
    ['a canton instead of its country, then the map and the cantons', 6, 'cantons'],
  ])('shows the whole inner map: %s', (name, count, map) => {
    expect(holes(chain(name, count), map)).toEqual([]);
  });

  it.each([
    ['a country in the corner and on its map again', 1, 3],
    ['a canton in the corner, then the map under it', 3, 5],
    ['a country in the corner, the world, and the continent again', 0, 4],
    ['a zoom there and back, then a country in the corner', 2, 4],
    ['cantons and back, then the country in the corner', 3, 5],
    ['a quiet fade before the corner', 1, 3],
    ['back from the second country in the corner', 1, 5],
  ])('shows the picture the country left: %s, as after step %i', (name, left, count) => {
    expect(after(name, count)).toEqual(after(name, left));
  });

  it.each([
    ['a map beside a country in the corner, and that picture again', 4, 'cantons-zh'],
    ['the same from another corner', 3, 'europe-lu'],
  ])('brings back a country that stood in a corner beside the map, in its place there: %s', (name, left, id) => {
    expect(after(name, 6)).toEqual(after(name, left));
    const { project } = chain(name);
    const last = project.story.transitions.at(-1)!.id;
    const { x, y } = after(name, left).shown[id]!;
    eachMoment(project, ({ elements, label }) => {
      const { opacity, ...box } = elements[id]!;
      if (label.startsWith(`${last} `) && opacity > 0.001) expect([box.x, box.y], label).toEqual([expect.closeTo(x), expect.closeTo(y)]);
    });
  });

  it('lets the name of a quiet country wait again after a fade before the corner', () => {
    expect(after('a quiet fade before the corner', 4).shown['europe-fr-name']).toBeUndefined();
  });

  it.each([
    ['back from the second country in the corner', 5, 'europe-fr'],
    ['a canton instead of its country, then the map and the cantons', 6, 'cantons-zh'],
    ['a canton instead of its country, then the map and the cantons', 7, 'cantons-zh'],
    ['a country in the corner, the world, and the continent again', 7, 'europe-fr'],
  ])('%s, step %i: no region flies in from the corner, or to it, with its map', (name, count, id) => {
    const { project } = chain(name, count);
    const last = project.story.transitions.at(-1)!.id;
    const { parentId, content } = project.story.elements.find((each) => each.id === id)!;
    const { mapId, box } = { mapId: parentId!, box: getRegion(content.kind === 'region' ? content.region : '')!.box };
    const index = getMap(mapId === 'cantons' ? 'ch/cantons' : 'western-europe')!;
    eachMoment(project, ({ elements, label }) => {
      if (!label.startsWith(`${last} `) || elements[mapId]!.opacity < 0.001) return;
      const [map, region] = [elements[mapId]!, elements[id]!];
      expect((region.x - map.x) / map.width, label).toBeCloseTo(box.x / index.width, 3);
      expect((region.y - map.y) / map.height, label).toBeCloseTo(box.y / index.height, 3);
      expect(region.opacity, label).toBeCloseTo(map.opacity, 2);
    });
  });

  it('is whole when `place` brings it into a picture after its country has faded in the corner', () => {
    const brought: VerbStep = { verb: 'place', picture: { body: { layout: 'row', items: ['world'] } }, reveal: 'together', lines: ['The map again.'] };
    const inCorner: VerbStep = { verb: 'decompose', from: 'world', keep: ['world-eu'], into: 'corner', line: 'In detail.' };
    const placed = story([light(['world-eu', 'world-af']), inCorner, swapped('world-eu', 'europe-fr'), brought]);
    expect(holes(placed, 'world')).toEqual([]);
    expect(placed.visible(-1).filter((id) => id.endsWith('-name'))).toEqual([]);
  });
});

describe('`place` close to a map', () => {
  const picture = numbersOf(['n1', 'n2'], 'europe-ch');
  const { stay: _stay, ...alone } = picture as Extract<VerbStep, { verb: 'place' }>;

  it.each([
    ['a zoom', [into('ch')], 'europe'],
    ['`open`', [into('ch'), open], 'cantons'],
  ] as Array<[string, VerbStep[], string]>)('says after %s how to get a view with room', (_, steps, map) => {
    expect(() => story([...steps, alone])).toThrow(`"place": the camera is close to a part of the map "${map}", and the picture has no room in so small a view; go "back" first, or send the region to a corner ("decompose" with "into": "corner")`);
    expect(() => story([into('ch'), back, alone])).not.toThrow();
    expect(() => story([into('ch'), corner('ch'), picture])).not.toThrow();
  });
});
