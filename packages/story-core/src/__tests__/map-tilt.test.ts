import { describe, expect, it } from 'vitest';
import { cameraView } from '../camera';
import { offFrameConnectors } from '../lint';
import { getMap, getRegion } from '../maps';
import { projectLonLat } from '../maps/projection';
import { TILT, pictureTilt, seenBoxes, seenFrame, tiltPlane } from '../maps/tilt';
import { resolveWorldStates } from '../nesting';
import { stateAt } from '../timeline';
import { DEMO_FRAME, type Camera, type ElementState, type Project } from '../types';
import { europe, light, mark } from './map-helpers';
import { compile, type Compiled } from './place-helpers';
import type { VerbStep } from '../verbs/script';

const WHOLE: Camera = { x: 0, y: 0, width: 1920, height: 1080 };
/** Over the Alps, 4× closer. */
const CLOSE: Camera = { x: 900, y: 500, width: 480, height: 270 };
const ANGLES = [0, 10, 20, 30, 45, 55];

describe('a tilted plane', () => {
  it.each([[WHOLE], [CLOSE]])('keeps the middle of the frame where it is', (camera) => {
    for (const tilt of ANGLES) {
      const seen = tiltPlane(camera, DEMO_FRAME, tilt).toFrame({ x: camera.x + camera.width / 2, y: camera.y + camera.height / 2 });
      expect(seen).toEqual({ x: expect.closeTo(960, 9), y: expect.closeTo(540, 9), scale: expect.closeTo(1, 9) });
    }
  });

  it('is the flat picture at 0 degrees', () => {
    const { scale } = cameraView(CLOSE, DEMO_FRAME);
    const plane = tiltPlane(CLOSE, DEMO_FRAME, 0);
    for (const point of [{ x: 0, y: 0 }, { x: 1000, y: 600 }, { x: 1920, y: 1080 }]) {
      const seen = plane.toFrame(point);
      expect(Math.abs(seen.x - (point.x - CLOSE.x) * scale)).toBeLessThan(1e-9);
      expect(Math.abs(seen.y - (point.y - CLOSE.y) * scale)).toBeLessThan(1e-9);
    }
    expect(plane.nearEdge).toBe(Infinity);
  });

  it('has the corners of the whole map at 45 degrees where the formulas put them', () => {
    const { toFrame } = tiltPlane(WHOLE, DEMO_FRAME, 45);
    // 2200 / (2200 + 540 · sin 45°) = 0.85211 and 2200 / (2200 − 540 · sin 45°) = 1.21001
    expect(toFrame({ x: 0, y: 0 })).toEqual({ x: expect.closeTo(141.98, 1), y: expect.closeTo(214.63, 1), scale: expect.closeTo(0.8521, 4) });
    expect(toFrame({ x: 1920, y: 0 })).toEqual({ x: expect.closeTo(1778.02, 1), y: expect.closeTo(214.63, 1), scale: expect.closeTo(0.8521, 4) });
    expect(toFrame({ x: 0, y: 1080 })).toEqual({ x: expect.closeTo(-201.61, 1), y: expect.closeTo(1002.03, 1), scale: expect.closeTo(1.21, 4) });
    // The same place under a camera that is not at the origin.
    expect(tiltPlane({ ...WHOLE, x: 300, y: -70 }, DEMO_FRAME, 45).toFrame({ x: 300, y: -70 }).y).toBeCloseTo(214.63, 1);
  });

  it('is the same on the left as on the right', () => {
    const { toFrame } = tiltPlane(CLOSE, DEMO_FRAME, 50);
    for (const away of [10, 100, 240]) {
      const [left, right] = [toFrame({ x: 1140 - away, y: 700 }), toFrame({ x: 1140 + away, y: 700 })];
      expect(960 - left.x).toBeCloseTo(right.x - 960, 9);
      expect(left.y).toBeCloseTo(right.y, 9);
    }
  });

  it('has its near edge a little below the frame and in front of the eye, at every angle and zoom', () => {
    for (const tilt of ANGLES.slice(1)) {
      for (const zoom of [1, 2, 6.5, 11.6]) {
        const camera = { x: 800, y: 450, width: 1920 / zoom, height: 1080 / zoom };
        const { nearEdge, toFrame } = tiltPlane(camera, DEMO_FRAME, tilt);
        const seen = toFrame({ x: 800, y: nearEdge });
        expect(seen.y).toBeGreaterThan(1080);
        expect(seen.y).toBeLessThan(1300);
        expect(seen.scale).toBeGreaterThan(1);
        expect(seen.scale).toBeLessThan(2);
      }
    }
  });

  it('keeps what lies far to the south below the frame, also behind the eye', () => {
    const { toFrame } = tiltPlane({ x: 900, y: 500, width: 160, height: 90 }, DEMO_FRAME, 55);
    for (const y of [700, 800, 1000]) expect(toFrame({ x: 950, y }).y).toBeGreaterThan(1080);
  });

  it('lifts a point by the same share of its height everywhere in the frame', () => {
    for (const camera of [WHOLE, CLOSE]) {
      for (const tilt of [20, 45, 55]) {
        const { heightFor, toFrame } = tiltPlane(camera, DEMO_FRAME, tilt);
        for (const share of [0.1, 0.5, 0.9]) {
          const point = { x: camera.x + camera.width * 0.3, y: camera.y + camera.height * share };
          const height = heightFor(point, 36);
          expect(toFrame(point).y - toFrame(point, height).y).toBeCloseTo(36 * Math.sin((tilt * Math.PI) / 180), 6);
        }
      }
    }
    expect(tiltPlane(WHOLE, DEMO_FRAME, 0).heightFor({ x: 500, y: 500 }, 72)).toBe(0);
  });

  it('lifts neighbours equally where they meet, also when the anchor of one is far out of view', () => {
    for (const tilt of [20, 45, 55]) {
      const { heightFor, toFrame } = tiltPlane(CLOSE, DEMO_FRAME, tilt);
      const at = (share: number) => ({ x: CLOSE.x + CLOSE.width / 2, y: CLOSE.y + CLOSE.height * share });
      const rise = (height: number): number => toFrame(at(0.5)).y - toFrame(at(0.5), height).y;
      for (const away of [1.6, 3, -2]) expect(Math.abs(rise(heightFor(at(away), 36)) - rise(heightFor(at(0.5), 36))), `${away} at ${tilt}`).toBeLessThan(6);
      for (const away of [3, -3]) expect(heightFor(at(away), 36)).toBeCloseTo(heightFor(at(0.5), 36), 6);
    }
  });

  it('has no height that shoots up, at any angle and also for a country far below the frame', () => {
    for (const camera of [WHOLE, CLOSE]) {
      for (const share of [0.1, 0.5, 0.75, 0.9, 1.5, 4]) {
        const point = { x: camera.x + camera.width / 2, y: camera.y + camera.height * share };
        const heights = Array.from({ length: 550 }, (_, step) => tiltPlane(camera, DEMO_FRAME, step / 10).heightFor(point, 36));
        expect(Math.min(...heights), `at ${share}`).toBe(0);
        expect(Math.max(...heights), `at ${share}`).toBeLessThanOrEqual(4 * 36);
        expect(Math.max(...heights.slice(1).map((height, step) => Math.abs(height - heights[step]!))), `at ${share}`).toBeLessThan(3);
      }
    }
  });
});

/** A quiet map with a name below its country (Luxembourg), a name of two lines (the UK), an office, a title and a legend. */
const pictured = (steps: readonly VerbStep[]): Compiled =>
  compile(
    [
      {
        id: 'europe',
        content: {
          kind: 'map',
          map: 'western-europe',
          regions: [{ code: 'LU', figure: '3', value: 3 }, { code: 'GB', value: 40 }, { code: 'ES', value: 60 }, { code: 'DE', figure: '412', value: 412 }],
          markers: [{ name: 'Zurich', figure: '180 people', lon: 8.5417, lat: 47.3769 }],
          scale: {},
        },
      },
      { id: 'legend', content: { kind: 'legend', mapId: 'europe' } },
      { id: 'title', content: { kind: 'text', text: 'Our markets' } },
    ],
    steps,
    { show: ['europe'], line: 'Here is Europe.' },
  );
const STEPS = [light(['europe-lu', 'europe-gb', 'europe-de'], { label: 'name', legend: 'legend' }), light('europe-lu', { label: 'figure' }), mark('europe')];

/** The story with its maps tilted on these stills. */
const tipped = (project: Project, tilts: readonly number[]): Project => ({
  ...project,
  story: {
    ...project.story,
    snapshots: project.story.snapshots.map((still, index) => ({ ...still, states: { ...still.states, ...(tilts[index] ? { europe: { ...still.states.europe!, tilt: tilts[index] } } : {}) } })),
  },
});

const sizeOf = ({ width, height }: ElementState) => ({ width, height });
const LABELS = ['europe-lu-name', 'europe-lu-figure', 'europe-gb-name', 'europe-de-name', 'europe-zurich', 'europe-zurich-name', 'europe-zurich-figure'];

describe('seen boxes', () => {
  const { project } = pictured(STEPS);
  const { elements } = project.story;
  const last = project.story.snapshots.at(-1)!;
  const flat = resolveWorldStates(elements, last.states);

  it('are the same object when nothing is tilted', () => {
    expect(seenBoxes(elements, flat, WHOLE, DEMO_FRAME)).toBe(flat);
    const frame = stateAt(project, 1);
    expect(seenFrame(project, frame)).toBe(frame);
  });

  const tilted: Record<string, ElementState> = { ...flat, europe: { ...flat.europe!, tilt: 45 } };
  const seen = seenBoxes(elements, tilted, WHOLE, DEMO_FRAME);

  it.each(LABELS)('keep the size of %s, and its distance from its place on the map', (id) => {
    const { toFrame } = tiltPlane(WHOLE, DEMO_FRAME, 45);
    const place = id.startsWith('europe-zurich') ? projectLonLat(getMap('western-europe')!, 8.5417, 47.3769) : getRegion(`western-europe/${id.slice(7, 9).toUpperCase()}`)!.anchor;
    const on = toFrame(place);
    expect(sizeOf(seen[id]!)).toEqual(sizeOf(flat[id]!));
    expect(seen[id]!.x - on.x).toBeCloseTo(flat[id]!.x - place.x, 6);
    expect(seen[id]!.y - on.y).toBeCloseTo(flat[id]!.y - place.y, 6);
  });

  it('keep the figure under its name, and the labels of a small country below it', () => {
    const [name, figure] = [seen['europe-lu-name']!, seen['europe-lu-figure']!];
    expect(figure.y - name.y).toBeCloseTo(flat['europe-lu-figure']!.y - flat['europe-lu-name']!.y, 6);
    expect(name.y).toBeGreaterThan(tiltPlane(WHOLE, DEMO_FRAME, 45).toFrame(getRegion('western-europe/LU')!.anchor).y);
  });

  it('give a country the box around it as it is seen, so a line ends at it', () => {
    const { toFrame } = tiltPlane(WHOLE, DEMO_FRAME, 45);
    for (const id of ['europe-de', 'europe-es']) {
      const [box, on] = [flat[id]!, seen[id]!];
      const corners = [box.x, box.x + box.width].flatMap((x) => [box.y, box.y + box.height].map((y) => toFrame({ x, y })));
      expect(on.y).toBeCloseTo(Math.min(...corners.map(({ y }) => y)), 6);
      expect(on.x + on.width).toBeCloseTo(Math.max(...corners.map(({ x }) => x)), 6);
      expect(on.height).toBeLessThan(box.height);
    }
  });

  it('stand on top of a raised country, with its offices, and leave the others on the map', () => {
    const { toFrame } = tiltPlane(WHOLE, DEMO_FRAME, 45);
    const up = 36 * Math.sin(Math.PI / 4);
    const high = seenBoxes(elements, { ...tilted, 'europe-de': { ...tilted['europe-de']!, raise: 36 } }, WHOLE, DEMO_FRAME);
    for (const id of ['europe-de-name', 'europe-de-figure']) {
      expect(sizeOf(high[id]!)).toEqual(sizeOf(seen[id]!));
      expect(seen[id]!.y - high[id]!.y).toBeCloseTo(up, 6);
      expect(high[id]!.x).not.toBe(seen[id]!.x);
    }
    for (const id of ['europe-gb-name', 'europe-zurich-name']) expect(high[id]).toEqual(seen[id]);
    expect(high['europe-de']!.y).toBeLessThan(seen['europe-de']!.y);
    expect(high['europe-de']!.y + high['europe-de']!.height).toBeCloseTo(seen['europe-de']!.y + seen['europe-de']!.height, 6);
    // Frankfurt stands on Germany, at the height of Germany's anchor.
    const office = compile([{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: ['DE'], markers: [{ name: 'Frankfurt', lon: 8.6821, lat: 50.1109 }] } }], [mark('europe')], { show: ['europe'], line: 'Here.' }).project.story;
    const world = resolveWorldStates(office.elements, office.snapshots.at(-1)!.states);
    const at = (raise: number): Record<string, ElementState> => ({ ...world, europe: { ...world.europe!, tilt: 45 }, 'europe-de': { ...world['europe-de']!, raise } });
    const [low, top] = [0, 36].map((raise) => seenBoxes(office.elements, at(raise), WHOLE, DEMO_FRAME)) as [Record<string, ElementState>, Record<string, ElementState>];
    const plane = tiltPlane(WHOLE, DEMO_FRAME, 45);
    const city = projectLonLat(getMap('western-europe')!, 8.6821, 50.1109);
    const rise = toFrame(city).y - plane.toFrame(city, plane.heightFor(getRegion('western-europe/DE')!.anchor, 36)).y;
    expect(rise).toBeGreaterThan(up * 0.9);
    for (const id of ['europe-frankfurt', 'europe-frankfurt-name']) expect(low[id]!.y - top[id]!.y).toBeCloseTo(rise, 6);
  });

  it('leave a title, the legend and the map alone', () => {
    for (const id of ['legend', 'europe']) expect(seen[id]).toBe(tilted[id]);
    const title: ElementState = { x: 100, y: 40, width: 600, height: 80, opacity: 1 };
    expect(seenBoxes(elements, { ...tilted, title }, WHOLE, DEMO_FRAME).title).toBe(title);
  });

  it('leave a country that stands in a corner alone, with its name, also beside its tilted map', () => {
    const corner: VerbStep = { verb: 'decompose', from: 'europe', keep: ['europe-de'], into: 'corner', line: 'On its own.' };
    const cornered = pictured([corner]).project.story.snapshots.at(-1)!;
    const states = { ...cornered.states, europe: { x: 0, y: 0, width: 1920, height: 1080, opacity: 1, dim: 0, tilt: 45 } };
    const world = resolveWorldStates(elements, states);
    expect(world['europe-de']!.tilt).toBe(0);
    const boxes = seenBoxes(elements, world, WHOLE, DEMO_FRAME);
    expect(boxes['europe-de-name']).toBe(world['europe-de-name']);
  });

  it('come for a moment of the story from the tilt of that moment', () => {
    const tilting = tipped(pictured([...STEPS, light('europe-es')]).project, [0, 0, 0, 0, 45]);
    const frame = stateAt(tilting, 1e9);
    expect(seenFrame(tilting, frame).elements.find(({ elementId }) => elementId === 'europe-de-name')!.y).toBeCloseTo(seen['europe-de-name']!.y, 6);
  });
});

describe('a line to a country', () => {
  // The south of Spain lies in the frame on the flat map, and higher up on the tilted one.
  const { project } = compile([europe(['ES']), { id: 'note', content: { kind: 'text', text: 'Our home' } }, { id: 'link', content: { kind: 'connector', fromId: 'note', toId: 'europe-es' } }], [light('europe-es')], { show: ['europe', 'note'], line: 'Europe.' });

  it('is judged by where the country is seen: off the frame only when it is seen there', () => {
    const { elements, snapshots } = project.story;
    const still = snapshots.at(-1)!;
    // A view in which the country lies just above the frame on the flat map, and in the picture on the tilted one.
    const spain = resolveWorldStates(elements, still.states)['europe-es']!;
    const camera: Camera = { x: 400, y: spain.y + spain.height + 4, width: 960, height: 540 };
    const at = (tilt: number): string[] => offFrameConnectors({ ...project, story: { ...project.story, snapshots: [{ ...still, camera, states: { ...still.states, link: { ...still.states.link!, opacity: 1, draw: 1 }, note: { x: 600, y: camera.y + 200, width: 200, height: 60, opacity: 1 }, europe: { ...still.states.europe!, ...(tilt ? { tilt } : {}) } } }] } });
    expect(at(0)).toHaveLength(1);
    expect(at(45)).toEqual([]);
  });
});

describe('the tilt of a picture', () => {
  const { project } = pictured([]);
  const { elements } = project.story;
  const { states } = project.story.snapshots[0]!;

  it('is that of its maps', () => {
    expect(pictureTilt(elements, states)).toBe(0);
    expect(pictureTilt(elements, { ...states, europe: { ...states.europe!, tilt: 30 } })).toBe(30);
    expect(pictureTilt(elements, { ...states, europe: { ...states.europe!, opacity: 0, tilt: 30 } })).toBeUndefined();
    expect(pictureTilt(elements, {})).toBeUndefined();
    expect(TILT.most).toBe(55);
  });
});
