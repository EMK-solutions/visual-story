import { describe, expect, it } from 'vitest';
import { getMap, projectLonLat, resolveTimeline, resolveWorldStates, stateAt, textFont } from '../index';
import type { Camera, ElementState, Project } from '../types';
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
const corner = (id: string, at: Corner = 'top-right'): VerbStep => ({ verb: 'decompose', from: 'europe', keep: [`europe-${id}`], into: 'corner', at, line: 'In detail.' });
const onMap: VerbStep = { verb: 'recompose', into: 'europe', line: 'On the map again.' };
const next = (out: string, id: string, values: Record<string, number> = {}): VerbStep => ({ verb: 'swap', out: `europe-${out}`, in: `europe-${id}`, values, line: 'The next one.' });
const numbers = (items: string[], stay: string): VerbStep => ({ verb: 'place', picture: { body: { layout: 'row', items } }, stay: [`europe-${stay}`], reveal: 'together', lines: ['Its numbers.'] });
const all = mark('europe');

const MARKERS: InlineMapMarker[] = [
  { name: 'Zurich', lon: 8.5417, lat: 47.3769, country: 'CH', figure: '180 people' },
  { name: 'Geneva', lon: 6.1432, lat: 46.2044, country: 'CH' },
  { name: 'Madrid', lon: -3.7038, lat: 40.4168, country: 'ES' },
  { name: 'Brussels', lon: 4.3517, lat: 50.8503, country: 'BE' },
];
const MARKER_IDS = ['europe-zurich', 'europe-geneva', 'europe-madrid', 'europe-brussels'];
const THREE = ['europe-zurich', 'europe-madrid', 'europe-brussels'];
const stat = (id: string, value: number): ScriptElement => ({ id, content: { kind: 'stat', value, label: 'Margin' } });
const ELEMENTS: ScriptElement[] = [
  { id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [{ code: 'CH', figure: '41', value: 41 }, { code: 'BE', value: 12 }, { code: 'FR', figure: '90', value: 90 }, { code: 'LU', value: 3 }, { code: 'PT', value: 20 }, { code: 'ES', value: 60 }], markers: MARKERS, scale: {} } },
  { id: 'legend', content: { kind: 'legend', mapId: 'europe' } },
  stat('n1', 41),
  stat('n2', 27),
] as ScriptElement[];
const story = (steps: readonly VerbStep[], show: string[] = ['europe']): Compiled => compile(ELEMENTS, steps, { show, line: 'Here we are.' });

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
      const [before, after] = [story(steps.slice(0, count - 1)).project, story(steps.slice(0, count)).project];
      for (const { id, camera } of before.story.snapshots) {
        expect(shownOn(after, id), `step ${count}, still ${id}`).toEqual(shownOn(before, id));
        expect(after.story.snapshots.find((each) => each.id === id)!.camera).toEqual(camera);
      }
      const shown = new Set(before.story.snapshots.flatMap(({ id }) => Object.keys(shownOn(before, id))));
      for (const { id, content } of before.story.elements) if (shown.has(id)) expect(after.story.elements.find((each) => each.id === id)!.content, `step ${count}, ${id}`).toEqual(content);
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

describe('markers in several steps', () => {
  it.each(Object.entries(CHAINS))('are on their city, as large as ever, with their labels beside them, at 61 moments of every move: %s', (_, steps) => {
    const { project } = story(steps);
    eachMoment(project, ({ elements, camera, label, dropping, ends }) => {
      const by = 1920 / camera.width;
      // One size, unless the dot gets larger or smaller in this move.
      const dots = new Map(MARKER_IDS.map((id) => [id, ends.map((states) => 16 * (1 + 0.6 * (states[id]?.highlight ?? 0))).sort((a, b) => a - b)] as const));
      const map = elements.europe!;
      for (const marker of project.story.elements) {
        const { content } = marker;
        const dot = elements[marker.id]!;
        if (content.kind !== 'marker' || dropping.has(marker.id) || dot.opacity < 0.001) continue;
        const at = projectLonLat(INDEX, content.lon, content.lat);
        const city = { x: map.x + (at.x * map.width) / INDEX.width, y: map.y + (at.y * map.height) / INDEX.height };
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
        if (!parentId?.match(/^europe-..$/) || dropping.has(id) || opacity < 0.001) continue;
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
    const shows = (index: number) => (snapshots[index]?.states.europe?.opacity ?? 0) > 0.01;
    const isLeft = new Set(snapshots.filter((_, index) => !shows(index) && shows(index - 1)).map(({ states }) => states));
    eachMoment(project, ({ elements, label, ends }) => {
      for (const { id, parentId, content } of project.story.elements) {
        if (content.kind !== 'region' || ends.some((states) => states[id]?.detached)) continue;
        expect(elements[id]!.opacity, `${id}, ${label}`).toBeCloseTo(elements[parentId!]!.opacity, 2);
      }
      // A map that comes or goes keeps its look meanwhile: no land that flashes, no colour that runs.
      // Not out of the still it left to: that one has the look it left with.
      const seen = ends.filter(({ europe }) => (europe?.opacity ?? 0) > 0.01);
      if (seen.length !== 1 || (seen[0] !== ends[0] && isLeft.has(ends[0]!))) return;
      expect(elements.europe!.dim, label).toBeCloseTo(seen[0]!.europe!.dim!);
      for (const { id, content } of project.story.elements) if (content.kind === 'region' && !ends.some((states) => states[id]?.detached)) expect(elements[id]!.highlight, `${id}, ${label}`).toBeCloseTo(seen[0]![id]!.highlight!);
    });
  });

  it.each(CORNERED)('is never stretched, and never hidden on its way: %s', (_, steps) => {
    const { project } = story(steps);
    eachMoment(project, ({ elements, label, ends }) => {
      for (const { id, content } of project.story.elements) {
        if (content.kind !== 'region' || !ends.some((states) => states[id]?.detached)) continue;
        const { width, height, opacity } = elements[id]!;
        const natural = INDEX.regions.find(({ code }) => content.region.endsWith(code))!.box;
        expect((width * natural.height) / (height * natural.width), `${id}, ${label}`).toBeCloseTo(1, 6);
        if (ends.every((states) => (states[id]?.opacity ?? 0) > 0.99)) expect(opacity, `${id}, ${label}`).toBeCloseTo(1);
      }
    });
  });
});
