import { describe, expect, it } from 'vitest';
import { agentScriptSchema, getDataSet, withMapSizes } from '../index';
import { resolveWorldStates } from '../nesting';
import { DEMO_FRAME, type Camera, type Element, type ElementState } from '../types';
import { mapElements, mapLabels, type InlineMapContent, type InlineMapMarker } from '../verbs/map-elements';
import { compileScript, type VerbStep } from '../verbs/script';
import { OFFICES } from './map-helpers';
import { midX, midY } from './place-helpers';

const WHOLE: Camera = { x: 0, y: 0, width: 1920, height: 1080 };
const NONE: ReadonlySet<string> = new Set();

const mapOf = (markers: InlineMapMarker[], rest: Partial<InlineMapContent> = {}): Element[] =>
  mapElements({ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [], markers, ...rest } });

const script = (content: Record<string, unknown>, steps: unknown[] = [], more: unknown[] = []) => ({
  id: 'test',
  elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [], ...content } }, ...more],
  start: { show: ['europe'], line: 'Here is Europe.' },
  scenes: [{ title: 'Only', steps }],
});

/** A still with everything in place, as the builder hands it over: the boxes of the parts are not read. */
function sized(elements: readonly Element[], camera: Camera = WHOLE, held: ReadonlySet<string> = NONE, map: Partial<ElementState> = {}, highlight = 0): { states: Record<string, ElementState>; world: Record<string, ElementState> } {
  const box: ElementState = { x: 0, y: 0, width: 0, height: 0, opacity: 1 };
  const given = Object.fromEntries(elements.map(({ id, content }): [string, ElementState] => [id, id === 'europe' ? { ...box, ...WHOLE, ...map } : content.kind === 'marker' ? { ...box, highlight } : box]));
  const states = withMapSizes(elements, given, held, camera, DEMO_FRAME);
  return { states, world: resolveWorldStates(elements, states) };
}

describe('markers on a map', () => {
  const offices = mapOf(OFFICES);

  it('stand on their cities', () => {
    const { world } = sized(offices);
    const places = { zurich: [1078.31, 592.12], 'frankfurt-am-main': [1075.22, 476.44], madrid: [700.14, 877.89], brussels: [957.72, 449.06], antwerp: [958.99, 433.45] };
    for (const [id, [x, y]] of Object.entries(places)) {
      expect(Math.abs(midX(world[`europe-${id}`]) - x!), id).toBeLessThan(0.1);
      expect(Math.abs(midY(world[`europe-${id}`]) - y!), id).toBeLessThan(0.1);
    }
  });

  it('are children of the map, and so are their labels, after their regions', () => {
    const elements = mapElements({ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: ['PT'], markers: [{ name: 'Zurich', lon: 8.5417, lat: 47.3769, figure: '180', tone: 'primary' }] } });
    expect(elements.slice(3)).toEqual([
      { id: 'europe-zurich', parentId: 'europe', tone: 'primary', content: { kind: 'marker', lon: 8.5417, lat: 47.3769, labelAt: 'right', nameId: 'europe-zurich-name', figureId: 'europe-zurich-figure' } },
      { id: 'europe-zurich-name', parentId: 'europe', content: { kind: 'text', text: 'Zurich', tone: 'light', style: 'title', align: 'left' } },
      { id: 'europe-zurich-figure', parentId: 'europe', content: { kind: 'text', text: '180', tone: 'light', style: 'title', align: 'left' } },
    ]);
    expect(mapLabels(elements)).toEqual(['europe-pt-name', 'europe-zurich', 'europe-zurich-name', 'europe-zurich-figure']);
  });

  it('are named after their city, without accents and spaces, unless they have an id', () => {
    const idsOf = (markers: InlineMapMarker[]) => mapOf(markers).flatMap(({ id, content }) => (content.kind === 'marker' ? [id] : []));
    expect(idsOf([{ name: 'Frankfurt am Main', lon: 8.7, lat: 50.1 }, { name: 'Zürich (HQ)', lon: 8.5, lat: 47.4 }, { name: 'Lyon', id: 'plant-2', lon: 4.8, lat: 45.8 }])).toEqual(['europe-frankfurt-am-main', 'europe-zurich-hq', 'europe-plant-2']);
  });

  it('line their labels up with the side they stand on', () => {
    const alignOf = (labelAt: InlineMapMarker['labelAt']) => {
      const content = mapOf([{ name: 'Zurich', lon: 8.5, lat: 47.4, labelAt }])[2]?.content;
      return content?.kind === 'text' ? content.align : undefined;
    };
    expect([undefined, 'right', 'left', 'above', 'below'].map((side) => alignOf(side as InlineMapMarker['labelAt']))).toEqual(['left', 'left', 'right', 'center', 'center']);
  });

  it('wait hidden until a step shows them, 40 px over their place', () => {
    const { states } = compileScript(script({ markers: OFFICES })).story.snapshots[0]!;
    const world = resolveWorldStates(offices, states);
    const place = sized(offices).world['europe-zurich']!;
    expect(['europe-zurich', 'europe-zurich-name', 'europe-zurich-figure'].map((id) => states[id]?.opacity)).toEqual([0, 0, 0]);
    expect(midY(world['europe-zurich'])).toBeCloseTo(midY(place) - 40);
    expect(midX(world['europe-zurich'])).toBeCloseTo(midX(place));
    const name = sized(offices).world['europe-zurich-name']!;
    expect(world['europe-zurich-name']).toMatchObject({ y: expect.closeTo(name.y, 6), height: expect.closeTo(name.height, 6) });
  });
});

describe('the size of a marker on the frame', () => {
  const offices = mapOf(OFFICES);
  const onFrame = (state: ElementState | undefined, camera: Camera): number => ((state?.width ?? Number.NaN) * 1920) / camera.width;

  it.each([
    ['the full view', WHOLE, {}],
    ['a view 4 times closer', { x: 800, y: 400, width: 480, height: 270 }, {}],
    ['a map of half the width', WHOLE, { x: 480, y: 270, width: 960, height: 540 }],
  ])('is 16 px in %s, and that of its labels stays too', (_name, camera, map) => {
    const { world } = sized(offices, camera, NONE, map);
    const full = sized(offices).world;
    for (const id of ['europe-zurich', 'europe-antwerp']) {
      expect(onFrame(world[id], camera)).toBeCloseTo(16);
      expect(world[id]!.height).toBeCloseTo(world[id]!.width);
      expect(onFrame(world[`${id}-name`], camera)).toBeCloseTo(full[`${id}-name`]!.width);
      // The label keeps its distance from the dot on the frame.
      expect(((world[`${id}-name`]!.x - midX(world[id])) * 1920) / camera.width).toBeCloseTo(full[`${id}-name`]!.x - midX(full[id]));
    }
  });

  it('is 1.6 times as large when the marker is emphasised, around the same middle, clear of its name', () => {
    const [normal, large] = [sized(offices).world, sized(offices, WHOLE, NONE, {}, 1).world];
    for (const id of ['europe-zurich', 'europe-madrid']) {
      expect(large[id]!.width).toBeCloseTo(25.6);
      expect([midX(large[id]), midY(large[id])]).toEqual([expect.closeTo(midX(normal[id]), 6), expect.closeTo(midY(normal[id]), 6)]);
      expect(large[`${id}-name`]).toEqual(normal[`${id}-name`]);
      expect(large[`${id}-name`]!.x - (large[id]!.x + large[id]!.width)).toBeCloseTo(6);
    }
  });

  it('follows the value with `markerSize: value`: by area, and never under 14 px', () => {
    const headcounts = getDataSet('offices')!.rows.map(({ headcount }) => Number(headcount));
    const markers = OFFICES.map(({ figure: _figure, ...office }, index) => ({ ...office, value: headcounts[index]! }));
    const sizes = mapOf([...markers, { name: 'Lyon', lon: 4.8, lat: 45.8, value: 1 }], { markerSize: 'value' }).flatMap(({ content }) => (content.kind === 'marker' ? [content.size!] : []));
    expect(sizes[0]).toBe(48);
    expect((sizes[1]! / sizes[0]!) ** 2).toBeCloseTo(120 / 180);
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    expect(new Set(sizes).size).toBe(sizes.length);
    expect(Math.min(...sizes)).toBe(14);
  });

  it('is computed anew each time, so a second run changes nothing', () => {
    const camera = { x: 800, y: 400, width: 480, height: 270 };
    const held = new Set(['europe-zurich', 'europe-zurich-name']);
    const once = sized(offices, camera, held).states;
    expect(withMapSizes(offices, once, held, camera, DEMO_FRAME)).toEqual(once);
  });

  it('is left alone where there is no marker', () => {
    const states = { europe: { ...WHOLE, opacity: 1 } };
    expect(withMapSizes(mapOf([]), states, NONE, WHOLE, DEMO_FRAME)).toBe(states);
    expect(withMapSizes([{ id: 'a', content: { kind: 'text', text: 'A' } }], states, NONE, WHOLE, DEMO_FRAME)).toBe(states);
  });
});

describe('markers refuse', () => {
  const zurich = { name: 'Zurich', lon: 8.5417, lat: 47.3769 };

  it('an id that exists already, also that of a region or a label', () => {
    expect(() => mapOf([zurich, zurich])).toThrow('"europe": the marker "Zurich" would be "europe-zurich", and there is an element with that id already; give it an "id" of its own');
    expect(() => mapOf([{ ...zurich, id: 'fr' }], { regions: ['FR'] })).toThrow('would be "europe-fr"');
    expect(() => mapOf([{ ...zurich, id: 'fr-name' }], { regions: ['FR'] })).toThrow('would be "europe-fr-name"');
    expect(() => mapOf([zurich, { ...zurich, id: 'zurich-name' }])).toThrow('would be "europe-zurich-name"');
  });

  it('a name that gives no id, and a place off the map', () => {
    expect(() => mapOf([{ ...zurich, name: '東京' }])).toThrow('"europe": the marker "東京" needs an "id"');
    expect(() => mapOf([{ name: 'New York', lon: -74, lat: 40.7 }])).toThrow('"europe": the marker "New York" is not on the map "western-europe": -74 degrees east, 40.7 degrees north');
  });

  it('a size by value without values, and a value without it', () => {
    expect(() => mapOf([zurich], { markerSize: 'value' })).toThrow('"europe": the marker "Zurich" needs a "value" of 0 or more');
    expect(() => mapOf([{ ...zurich, value: -1 }], { markerSize: 'value' })).toThrow('needs a "value" of 0 or more');
    expect(() => mapOf([{ ...zurich, value: 0 }], { markerSize: 'value' })).toThrow('needs a "value" above 0');
    expect(() => mapOf([{ ...zurich, value: 180 }])).toThrow('"europe": the marker "Zurich" has a "value", which needs "markerSize": "value"');
  });

  it('a field they do not know', () => {
    expect(() => compileScript(script({ markers: [{ ...zurich, longitude: 8 }] }))).toThrow('elements.0.content.markers.0: Unrecognized key: "longitude"');
  });

  it('every step that would take one, or its label, out of the map', () => {
    const steps: VerbStep[] = [
      { verb: 'focus', on: 'europe-zurich', line: 'Closer.' },
      { verb: 'zoom', into: 'europe-zurich', line: 'Closer.' },
      { verb: 'grow', group: ['europe-zurich'], lines: ['One.'] },
      { verb: 'explain', main: 'title', children: ['europe-zurich'], layout: 'below', lines: ['One.'] },
      { verb: 'decompose', from: 'europe', keep: ['europe-zurich'], line: 'Out.' },
      { verb: 'travel', to: 'right', keep: ['europe-zurich'], line: 'On.' },
      { verb: 'place', picture: { body: { layout: 'center', items: ['europe-zurich'] } }, lines: ['Here.'] },
    ];
    const compileWith = (step: VerbStep) => () => compileScript(script({ markers: OFFICES }, [step], [{ id: 'title', content: { kind: 'text', text: 'Title' } }]));
    for (const step of steps) expect(compileWith(step), step.verb).toThrow(`"${step.verb}": "europe-zurich" is a marker; it stays on its map`);
    expect(compileWith({ verb: 'focus', on: 'europe-zurich-name', line: 'Closer.' })).toThrow('"focus": "europe-zurich-name" is a label of the marker "europe-zurich"; it stays on its map');
    expect(() => compileScript({ ...script({ markers: OFFICES }), start: { show: ['europe', 'europe-zurich'], line: 'Here.' } })).toThrow('"start": "europe-zurich" is a marker');
  });

  it('an authoring model: it may not write maps, with or without markers', () => {
    const inline = script({ markers: [zurich] });
    expect(() => compileScript(inline)).not.toThrow();
    expect(agentScriptSchema.safeParse(inline).success).toBe(false);
  });
});
