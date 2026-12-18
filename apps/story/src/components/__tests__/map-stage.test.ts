import { MAP_COLORS, compileScript, legendModel, mapColors, projectDuration, regionFill, resolveTimeline, stateAt, type Element, type Project } from '@visual-flow/story-core';
import { bordersOf, loadOutlines, outlinesOf } from '@visual-flow/story-maps';
import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import lightUp from '../../../scripts/uc-map-001.script.json';
import inFocus from '../../../scripts/uc-map-002.script.json';
import mapZoomScript from '../../../scripts/map-zoom.script.json';
import byValue from '../../../scripts/uc-map-011.script.json';
import offices from '../../../scripts/uc-map-012.script.json';
import { borderWidth } from '../map-border';
import { MapRegionFace } from '../MapRegionFace';
import { Stage } from '../Stage';

/** The demo with flat maps. What a tilted one draws is in `tilted-stage.test.ts`. */
const mapZoom = {
  ...mapZoomScript,
  scenes: mapZoomScript.scenes.map((scene) => ({ ...scene, steps: scene.steps.map((step) => (step.verb === 'zoom' && !('others' in step && step.others === 'keep') ? { ...step, raise: 'none' } : step)) })),
};

const LIGHT_UP = compileScript(lightUp);
const IN_FOCUS = compileScript(inFocus);
const BY_VALUE = compileScript(byValue);
const PRIMARY = '#2563eb';
const { land: LAND, noData: NO_DATA } = MAP_COLORS.dark;

const stage = (project: Project, timeSeconds: number): string => renderToStaticMarkup(createElement(Stage, { project, timeSeconds }));
/** The markup of one element, its style first. */
const partOf = (html: string, id: string): string => html.split('<article ').find((part) => part.includes(`data-element-id="${id}"`)) ?? expect.fail(`no "${id}"`);
const numberIn = (text: string, pattern: RegExp): number => Number(pattern.exec(text)?.[1] ?? expect.fail(`no ${pattern}`));
const layerOf = (html: string, id: string): number => numberIn(partOf(html, id), /z-index:(-?\d+)/);
const fillOf = (html: string, id: string) => ({ color: /<path[^>]* fill="(#[0-9a-f]{6})"/.exec(partOf(html, id))?.[1], opacity: numberIn(partOf(html, id), /<path[^>]* opacity="([\d.]+)"/) });
const articleOpacity = (html: string, id: string): number => numberIn(partOf(html, id), /;opacity:([\d.]+)/);

/** The middle of the move into a still, by its place in the story, and the end of the still itself. */
function timesOf(project: Project, index: number): { middle: number; end: number } {
  const { segments } = resolveTimeline(project);
  const holds = segments.filter(({ kind }) => kind === 'hold');
  const moves = segments.filter(({ kind }) => kind !== 'hold');
  const [move, hold] = [moves[index - 1], holds[index]];
  if (!move || !hold) throw new Error(`no still ${index}`);
  return { middle: move.startSeconds + move.durationSeconds / 2, end: hold.startSeconds + hold.durationSeconds - 0.001 };
}

beforeAll(async () => {
  await Promise.all([loadOutlines('western-europe'), loadOutlines('western-europe', 'fine')]);
});

describe('a map on the stage', () => {
  it('draws the land and the regions the story does not act on, and leaves out those with an element', () => {
    const map = partOf(stage(LIGHT_UP, 0), 'europe');
    const { regions, land } = outlinesOf('western-europe')!;
    expect(map).toContain(land);
    expect([...map.matchAll(/data-region="(\w+)"/g)].map(([, code]) => code)).toEqual(Object.keys(regions).filter((code) => !['FR', 'DE', 'ES'].includes(code)));
    expect(map).not.toContain(regions.FR);
    expect(partOf(stage(LIGHT_UP, 0), 'europe-fr')).toContain(regions.FR);
    expect(map).not.toContain('#f8fafc');
  });

  it('fills a region as its highlight says: land, a mix half-way, its colour', () => {
    const { middle, end } = timesOf(LIGHT_UP, 1);
    expect(fillOf(stage(LIGHT_UP, 0), 'europe-fr')).toEqual({ color: LAND, opacity: 1 });
    expect(fillOf(stage(LIGHT_UP, middle), 'europe-fr')).toEqual(regionFill(PRIMARY, 0.5, 0, LAND));
    expect(fillOf(stage(LIGHT_UP, end), 'europe-fr')).toEqual({ color: PRIMARY, opacity: 1 });
    expect(fillOf(stage(LIGHT_UP, end), 'europe-de')).toEqual({ color: LAND, opacity: 1 });
  });

  it('dims the backdrop, not the region in focus or its label', () => {
    const html = stage(IN_FOCUS, timesOf(IN_FOCUS, 2).end);
    expect(numberIn(partOf(html, 'europe'), /<g [^>]*opacity="([\d.]+)"/)).toBeCloseTo(0.45);
    expect(articleOpacity(html, 'europe')).toBe(1);
    expect(fillOf(html, 'europe-de')).toEqual({ color: PRIMARY, opacity: 1 });
    expect([articleOpacity(html, 'europe-de'), articleOpacity(html, 'europe-de-name')]).toEqual([1, 1]);
    expect(fillOf(html, 'europe-fr')).toEqual(regionFill(PRIMARY, 0.35, 0.55, LAND));
    expect(articleOpacity(html, 'europe-fr-name')).toBe(0.5);
  });

  it('writes the names light, with a halo that nothing cuts off, also in the middle of a move', () => {
    const { middle, end } = timesOf(LIGHT_UP, 1);
    for (const time of [middle, end]) {
      const name = partOf(stage(LIGHT_UP, time), 'europe-fr-name');
      expect(name).toMatch(/color:#f8fafc[^"]*text-shadow:[^"]*#0b1220[^"]*overflow:visible|color:#f8fafc[^"]*overflow:visible[^"]*text-shadow:/);
      expect(name).not.toContain('overflow:hidden');
    }
  });

  it('lies under everything else: map, quiet region, lit region, label, box, line, title', () => {
    const project = compileScript({
      id: 'layers',
      elements: [
        ...lightUp.elements,
        { id: 'title', content: { kind: 'text', text: 'Our markets' } },
        { id: 'box', content: { kind: 'group' } },
        { id: 'line', content: { kind: 'connector', fromId: 'title', toId: 'box' } },
      ],
      start: { show: ['europe', 'title', 'box'], line: 'Our markets.' },
      scenes: [{ title: 'Markets', steps: [{ verb: 'highlight', on: ['europe-fr'], line: 'France.' }] }],
    });
    const html = stage(project, projectDuration(project));
    const strokes = numberIn(html, /<svg[^>]*z-index:(\d+)/);
    const layers = [...['europe', 'europe-de', 'europe-fr', 'europe-fr-name', 'box'].map((id) => layerOf(html, id)), strokes, layerOf(html, 'title')];
    expect(layers).toEqual([...layers].sort((a, b) => a - b));
    expect(new Set(layers).size).toBe(layers.length);
  });

  it('fades its edges only when it does not fill the frame', () => {
    const inset: Project = {
      ...LIGHT_UP,
      story: { ...LIGHT_UP.story, snapshots: LIGHT_UP.story.snapshots.map((still) => ({ ...still, states: { ...still.states, europe: { ...still.states.europe!, x: 480, y: 270, width: 960, height: 540 } } })) },
    };
    expect(partOf(stage(inset, 0), 'europe')).toMatch(/mask-image:linear-gradient\(to right, transparent, #000 6%, #000 94%, transparent\)/);
    expect(partOf(stage(LIGHT_UP, 0), 'europe')).not.toContain('mask-image');
  });
});

describe('a country a verb acts on', () => {
  type Step = Record<string, unknown>;
  const story = (steps: Step[]): Project =>
    compileScript({
      id: 'lifted',
      elements: [
        { id: 'europe', content: { kind: 'map', map: 'western-europe', regions: ['FR', { code: 'DE', figure: '412' }, 'ES'] } },
        { id: 'title', content: { kind: 'text', text: 'Our markets' } },
        { id: 'box', content: { kind: 'group' } },
      ],
      start: { show: ['europe', 'title'], line: 'Our markets.' },
      scenes: [{ title: 'Markets', steps: [{ verb: 'highlight', on: ['europe-fr', 'europe-de'], label: 'name', line: 'Two.' }, { verb: 'highlight', on: ['europe-de'], label: 'figure', line: 'Germany.' }, ...steps] }],
    });
  /** The quiet map, the two lights, then the step under test. */
  const STEP = 3;
  const layersAt = (project: Project, time: number) => (id: string) => layerOf(stage(project, time), id);

  it('stays in its place on the map when the camera zooms into it: under its name, the neighbours\' names and the title', () => {
    const project = story([{ verb: 'zoom', into: 'europe-de', others: 'keep', line: 'A closer look.' }]);
    const { middle, end } = timesOf(project, STEP);
    const before = layersAt(project, timesOf(project, STEP - 1).end);
    for (const time of [middle, end]) {
      const layer = layersAt(project, time);
      const [region, title] = [layer('europe-de'), layer('title')];
      for (const label of ['europe-de-name', 'europe-de-figure', 'europe-fr-name']) {
        expect(layer(label)).toBeGreaterThan(region);
        expect(layer(label)).toBeLessThan(title);
      }
      // Nothing changes places as the move starts.
      for (const id of ['europe', 'europe-fr', 'europe-de', 'europe-de-name', 'europe-fr-name', 'title']) expect([id, layer(id)]).toEqual([id, before(id)]);
    }
  });

  it('takes its name along when it leaves the map: over the map and its other names, under the title', () => {
    const project = story([{ verb: 'focus', on: 'europe-de', keep: ['title'], line: 'Germany.' }]);
    const { middle, end } = timesOf(project, STEP);
    for (const time of [middle, end]) {
      const layer = layersAt(project, time);
      const region = layer('europe-de');
      expect(region).toBeGreaterThan(Math.max(...['europe', 'europe-fr', 'europe-fr-name'].map(layer)));
      for (const label of ['europe-de-name', 'europe-de-figure']) expect(layer(label)).toBeGreaterThan(region);
      expect(layer('title')).toBeGreaterThan(Math.max(...['europe-de-name', 'europe-de-figure'].map(layer)));
    }
    const html = stage(project, middle);
    expect(articleOpacity(html, 'europe-de-name')).toBe(1);
    // It is on its way: no longer at home, not yet at the top.
    const places = [timesOf(project, STEP - 1).end, middle, end].map((time) => stateAt(project, time).elements.find(({ elementId }) => elementId === 'europe-de')!.y);
    expect(places[1]).toBeLessThan(places[0]!);
    expect(places[1]).toBeGreaterThan(places[2]!);
  });

  it('covers no name of a neighbour that leaves the map with it, nor when they come back', () => {
    const ids = ['FR', 'DE', 'LU', 'BE'].map((code) => `europe-${code.toLowerCase()}`);
    const project = compileScript({
      id: 'apart',
      elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: ['FR', 'DE', 'LU', 'BE'] } }, { id: 'title', content: { kind: 'text', text: 'Our markets' } }],
      start: { show: ['europe', 'title'], line: 'Our markets.' },
      scenes: [{ title: 'Markets', steps: [
        { verb: 'highlight', on: ids, line: 'Four.' },
        { verb: 'decompose', from: 'europe', keep: ids, into: 'center', line: 'One by one.' },
        { verb: 'recompose', into: 'europe', line: 'And together.' },
      ] }],
    });
    const { segments } = resolveTimeline(project);
    const highlightEnd = timesOf(project, 1).end;
    const times = segments.flatMap(({ startSeconds, durationSeconds }) => [startSeconds + durationSeconds / 2, startSeconds + durationSeconds - 0.001]).filter((time) => time > highlightEnd);
    expect(times.length).toBeGreaterThanOrEqual(8);
    for (const time of times) {
      const html = stage(project, time);
      const shown = (id: string) => html.includes(`data-element-id="${id}"`);
      const regions = ids.filter(shown).map((id) => layerOf(html, id));
      const names = ids.map((id) => `${id}-name`).filter(shown).map((id) => layerOf(html, id));
      expect(names).toHaveLength(4);
      expect(Math.min(...names)).toBeGreaterThan(Math.max(...regions));
      if (shown('title')) expect(layerOf(html, 'title')).toBeGreaterThan(Math.max(...names));
    }
  });

  it('lies on a box it is put over, with its name', () => {
    const project = story([{ verb: 'focus', on: 'europe-de', as: 'center', line: 'Germany.' }, { verb: 'explain', main: 'europe-de', children: ['box'], layout: 'below', lines: ['The plan.'] }]);
    const layer = layersAt(project, projectDuration(project));
    expect(layer('europe-de')).toBeGreaterThan(layer('box'));
    expect(layer('europe-de-name')).toBeGreaterThan(layer('europe-de'));
  });
});

describe('countries coloured by value', () => {
  const codes = byValue.elements[0]!.content.regions!.map(({ code }) => code.toLowerCase());
  const stepOf: Record<string, number> = { pt: 1, es: 3, fr: 4, gb: 3, be: 2, nl: 2, lu: 1, de: 4, ch: 1, at: 2, it: 3, dk: 1 };
  const last = timesOf(BY_VALUE, 2).end;

  it('have a legend with a cell per step, the limits under the edges and "No data"', () => {
    const legend = partOf(stage(BY_VALUE, timesOf(BY_VALUE, 1).end), 'legend');
    expect([...legend.matchAll(/data-step="(\w+)"/g)].map(([, step]) => step)).toEqual(['1', '2', '3', '4', 'none']);
    expect([...legend.matchAll(/data-limit="\d"[^>]*>([^<]+)</g)].map(([, label]) => label)).toEqual(['6', '60', '150', '300', '412']);
    expect(legend).toContain('Revenue, M EUR');
    expect(legend).toContain('>No data<');
  });

  it('have the colours of the legend', () => {
    const html = stage(BY_VALUE, last);
    const cells = Object.fromEntries([...partOf(html, 'legend').matchAll(/data-step="(\w+)"[^>]* fill="(#[0-9a-f]{6})"/g)].map(([, step, color]) => [step, color]));
    expect(Object.values(cells)).toEqual([...legendModel(BY_VALUE, 'legend').steps.map(({ color }) => color), NO_DATA]);
    for (const code of codes) expect([code, fillOf(html, `europe-${code}`)]).toEqual([code, { color: cells[stepOf[code] ?? 'none'], opacity: 1 }]);
  });

  it('are hatched only without data', () => {
    const html = stage(BY_VALUE, last);
    expect(codes.filter((code) => partOf(html, `europe-${code}`).includes('<pattern'))).toEqual(['ie']);
    expect(partOf(html, 'legend')).toContain('<pattern');
    expect(partOf(stage(BY_VALUE, 0), 'europe-ie')).not.toContain('<pattern');
  });

  it('lie under the legend, which fades in with them', () => {
    const { middle, end } = timesOf(BY_VALUE, 1);
    const html = stage(BY_VALUE, end);
    expect(layerOf(html, 'legend')).toBeGreaterThan(Math.max(...codes.map((code) => layerOf(html, `europe-${code}`))));
    expect(articleOpacity(stage(BY_VALUE, middle), 'legend')).toBeCloseTo(0.5);
    expect(fillOf(stage(BY_VALUE, middle), 'europe-pt')).toEqual(regionFill(legendModel(BY_VALUE, 'legend').steps[0]!.color, 0.5, 0, LAND));
  });

  it('show the same picture at a time, also after a seek back', () => {
    const before = stage(BY_VALUE, 2.1);
    stage(BY_VALUE, last);
    expect(stage(BY_VALUE, 2.1)).toBe(before);
  });
});

describe('the theme of a map', () => {
  const BACKGROUND = '#f8fafc';
  const onLight = (project: Project): Project => ({ ...project, theme: { palette: {}, background: BACKGROUND } });
  const last = timesOf(BY_VALUE, 2).end;

  it('without a background leaves the stage to the stylesheet', () => {
    expect(/<div [^>]*data-testid="stage"[^>]*>/.exec(stage(BY_VALUE, last))?.[0]).not.toContain('background');
  });

  it('puts the map on its background, with light land and borders like the stage', () => {
    const html = stage(onLight(BY_VALUE), last);
    expect(html).toMatch(/data-testid="stage"[^>]*style="[^"]*background:#f8fafc"/);
    expect(partOf(html, 'europe')).toMatch(new RegExp(`fill="${MAP_COLORS.light.land}"[^>]* stroke="${BACKGROUND}"`));
    expect(partOf(html, 'europe-ie')).toMatch(new RegExp(`<pattern.*fill="${BACKGROUND}"`));
    for (const color of ['#0b1220', LAND, NO_DATA, '#e2e8f0']) expect([color, html.includes(color)]).toEqual([color, false]);
  });

  it('steps a country back towards light land', () => {
    expect(fillOf(stage(onLight(IN_FOCUS), timesOf(IN_FOCUS, 2).end), 'europe-fr')).toEqual(regionFill(PRIMARY, 0.35, 0.55, MAP_COLORS.light.land));
  });

  it('writes title and legend dark, and a name and its figure white on a strong country', () => {
    const titled: Project = onLight(compileScript({ ...byValue, elements: [...byValue.elements, { id: 'heading', content: { kind: 'text', text: 'Revenue' } }], start: { ...byValue.start, show: ['europe', 'heading'] } }));
    const html = stage(titled, projectDuration(titled));
    for (const id of ['europe-de-name', 'europe-de-figure']) {
      expect(partOf(html, id)).toContain('color:#ffffff');
      expect(partOf(html, id)).not.toContain('text-shadow');
      expect(partOf(html, id)).not.toContain('overflow:hidden');
    }
    expect(partOf(html, 'heading')).toContain('color:#0f172a');
    expect(partOf(html, 'legend')).toMatch(/fill="#0f172a"[^>]*>Revenue, M EUR/);
    expect(partOf(html, 'legend')).toContain('fill="#334155"');
  });

  it('writes a name dark with a light edge where its country has stepped back', () => {
    const html = stage(onLight(IN_FOCUS), timesOf(IN_FOCUS, 2).end);
    expect(partOf(html, 'europe-fr-name')).toMatch(/color:#0f172a.*text-shadow:0 0 2px rgba\(248, 250, 252, 1\)/);
    expect(partOf(html, 'europe-de-name')).toContain('color:#ffffff');
  });
});

describe('offices as markers', () => {
  const OFFICES = compileScript(offices);
  const IDS = ['zurich', 'frankfurt-am-main', 'madrid', 'brussels', 'antwerp'].map((city) => `europe-${city}`);
  const AMBER = '#f59e0b';
  const circleOf = (html: string, id: string) => {
    const part = partOf(html, id);
    expect(part.match(/<circle/g)).toHaveLength(1);
    const value = (name: string) => numberIn(part, new RegExp(`<circle[^>]* ${name}="([\\d.]+)"`));
    return { view: numberIn(part, /viewBox="0 0 ([\d.]+)/), r: value('r'), ring: value('stroke-width'), fill: /fill="([^"]+)"/.exec(part)?.[1], stroke: /stroke="([^"]+)"/.exec(part)?.[1] };
  };
  /** The story with every still seen through one camera. The markers keep the boxes they have. */
  const seenBy = (width: number): Project => ({ ...OFFICES, story: { ...OFFICES.story, snapshots: OFFICES.story.snapshots.map((still) => ({ ...still, camera: { x: 900, y: 400, width, height: (width * 9) / 16 } })) } });

  it('are one amber circle each that fills its box, with the stage as ring', () => {
    const html = stage(OFFICES, timesOf(OFFICES, 1).end);
    for (const id of IDS) {
      const { view, r, ring, fill, stroke } = circleOf(html, id);
      expect(view).toBeCloseTo(16);
      expect(r + ring / 2).toBeCloseTo(view / 2);
      expect([fill, stroke]).toEqual([AMBER, '#0b1220']);
      expect(partOf(html, id)).toContain('background:transparent');
    }
  });

  it('have a ring of 2 px on the frame at zoom 1 and 4', () => {
    for (const zoom of [1, 4]) {
      const { view, ring } = circleOf(stage(seenBy(1920 / zoom), timesOf(OFFICES, 1).end), 'europe-zurich');
      // The svg is as wide as its box, and one of its units is a pixel of the frame.
      expect(view).toBeCloseTo(16 * zoom);
      expect(ring).toBe(2);
    }
  });

  it('have labels in the ink of the stage with a halo, on both backgrounds', () => {
    const time = timesOf(OFFICES, 2).end;
    const light: Project = { ...OFFICES, theme: { palette: {}, background: '#f8fafc' } };
    for (const [project, ink, halo] of [[OFFICES, '#f8fafc', '#0b1220'], [light, '#0f172a', 'rgba(248, 250, 252, 1)']] as const) {
      for (const id of ['europe-zurich-name', 'europe-zurich-figure', 'europe-madrid-name']) {
        const label = partOf(stage(project, time), id);
        expect(label).toContain(`color:${ink}`);
        expect(label).toMatch(new RegExp(`text-shadow:[^"]*${halo.replace(/[()]/g, '\\$&')}`));
        expect(label).not.toContain('overflow:hidden');
      }
    }
    expect(circleOf(stage(light, time), 'europe-zurich').stroke).toBe('#0f172a');
  });

  it('lie over the names of countries and under a title, with their labels on top, and the small one of two above the large', () => {
    const [map] = offices.elements;
    const project = compileScript({
      ...offices,
      elements: [{ ...map, content: { ...map!.content, regions: ['CH'] } }, { id: 'title', content: { kind: 'text', text: 'Our offices' } }],
      start: { ...offices.start, show: ['europe', 'title'] },
      scenes: [{ title: 'Offices', steps: [{ verb: 'highlight', on: ['europe-ch'], line: 'Switzerland.' }, ...offices.scenes[0]!.steps] }],
    });
    const html = stage(project, projectDuration(project));
    const layers = ['europe', 'europe-ch', 'europe-ch-name', 'europe-zurich', 'europe-antwerp', 'europe-zurich-name', 'title'].map((id) => layerOf(html, id));
    expect(layers).toEqual([...layers].sort((a, b) => a - b));
    expect(new Set(layers).size).toBe(layers.length);
  });
});

describe('close to a country', () => {
  const CLOSE = compileScript(mapZoom);
  /** The zoom into Switzerland: 61 moments from the whole map to the close view. */
  const { segments } = resolveTimeline(CLOSE);
  const move = segments.filter(({ kind }) => kind === 'transition')[1]!;
  const moments = Array.from({ length: 61 }, (_, step) => move.startSeconds + (move.durationSeconds * step) / 60);
  const mapWidth = (project: Project, time: number): number => {
    const { camera, elements } = stateAt(project, time);
    return (elements.find(({ elementId }) => elementId === 'europe')!.width * 1920) / camera.width;
  };

  it('keeps every border 1.5 px thick at both ends and half-way', () => {
    for (const time of [moments[0]!, moments[30]!, moments[60]!]) {
      const html = stage(CLOSE, time);
      for (const id of ['europe', 'europe-ch', 'europe-fr']) expect((numberIn(partOf(html, id), /stroke-width="([\d.]+)"/) * mapWidth(CLOSE, time)) / 1920, `${id} ${time}`).toBeCloseTo(1.5);
    }
    expect(mapWidth(CLOSE, moments[60]!) / 1920).toBeGreaterThan(6);
  });

  it('draws the fine outlines from the first picture on, also of the land and the borders', () => {
    const [fine, coarse] = [outlinesOf('western-europe', 'fine')!, outlinesOf('western-europe')!];
    for (const time of [0, moments[0]!, moments[30]!, moments[60]!]) {
      const html = stage(CLOSE, time);
      expect(partOf(html, 'europe-ch')).toContain(`d="${fine.regions.CH}"`);
      expect(partOf(html, 'europe-ch')).toContain(`d="${bordersOf(fine, 'CH')}"`);
      expect(partOf(html, 'europe')).toContain(fine.land);
      expect(html).not.toContain(coarse.land);
    }
  });

  it('gives the map, its countries and its offices their place by the transform alone', () => {
    const html = stage(CLOSE, moments[60]!);
    for (const id of ['europe', 'europe-ch', 'europe-zurich', 'europe-ch-name']) expect(partOf(html, id)).toMatch(/left:0;top:0;.*transform:translate\(/);
  });

  it('changes the ink of a name on a light stage without a jump', () => {
    const light: Project = { ...CLOSE, theme: { palette: {}, background: '#f8fafc' } };
    const inks = moments.map((time) => {
      const hex = /[;"]color:#([0-9a-f]{6})/.exec(partOf(stage(light, time), 'europe-ch-name'))?.[1] ?? expect.fail(`no ink at ${time}`);
      return [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16));
    });
    expect([inks[0], inks[60]]).toEqual([[15, 23, 42], [255, 255, 255]]);
    // A curve: from one moment to the next it goes on by an eighth of the way at most, and never much faster than just before.
    const steps = inks.slice(1).map((ink, index) => ink[0]! - inks[index]![0]!);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...steps)).toBeLessThan(240 / 8);
    steps.slice(1).forEach((step, index) => expect(Math.abs(step - steps[index]!), `moment ${index + 2}`).toBeLessThan(12));
  });

  /** The colour of the land on the map, and of a country that is an element of its own. */
  const landFill = (html: string): string => /<g fill="(#[0-9a-f]{6})"/.exec(partOf(html, 'europe'))?.[1] ?? expect.fail('no land');
  const LIGHT_STAGE: Project = { ...CLOSE, theme: { palette: {}, background: '#f8fafc' } };

  it('draws a quiet country just like the land around it, in the way in, close up and in the way back', () => {
    const way = segments.filter(({ kind }) => kind === 'transition')[2]!;
    const times = [0, 0.1, 0.25, 0.4, 0.7, 1].flatMap((share) => [move, way].map((each) => each.startSeconds + each.durationSeconds * share));
    for (const project of [CLOSE, LIGHT_STAGE]) {
      const seen = times.map((time) => {
        const html = stage(project, time);
        for (const id of ['europe-fr', 'europe-be']) {
          expect(/<path[^>]* fill="(#[0-9a-f]{6})"/.exec(partOf(html, id))?.[1], `${id} ${time}`).toBe(landFill(html));
          expect(articleOpacity(html, id), `${id} ${time}`).toBe(1);
        }
        return landFill(html);
      });
      expect(new Set(seen).size).toBeGreaterThan(3);
    }
  });

  it('draws the other countries just like the land at every level of `others`', () => {
    const script = (others: string) => ({ ...mapZoom, scenes: [{ title: 'One', steps: [{ verb: 'zoom', into: 'europe-ch', others, raise: 'none', line: 'Here.' }] }] });
    const lands = (['dim', 'faint', 'fade'] as const).flatMap((others) =>
      [compileScript(script(others)).theme, LIGHT_STAGE.theme].map((theme) => {
        const story: Project = { ...compileScript(script(others)), theme };
        const html = stage(story, timesOf(story, 1).end);
        for (const id of ['europe-fr', 'europe-be']) expect(/<path[^>]* fill="(#[0-9a-f]{6})"/.exec(partOf(html, id))?.[1], `${others} ${id}`).toBe(landFill(html));
        expect(partOf(html, 'europe-ch')).toContain(`fill="${PRIMARY}"`);
        return landFill(html);
      }),
    );
    expect(new Set(lands).size).toBe(6);
  });

  it('draws the land in one colour and every border once, with no coasts', () => {
    const map = partOf(stage(CLOSE, moments[30]!), 'europe');
    expect(map.match(/data-borders=""/g)).toHaveLength(1);
    expect(map.match(/stroke-width=/g)).toHaveLength(1);
    expect(map).not.toMatch(/<g[^>]* opacity=/);
  });

  it('writes the name of an office white on its strong country on a light stage, and dark before that and beside it', () => {
    const inkAt = (time: number, id: string): string | undefined => /[;"]color:(#[0-9a-f]{6})/.exec(partOf(stage(LIGHT_STAGE, time), id))?.[1];
    expect([moments[0]!, moments[60]!].map((time) => inkAt(time, 'europe-zurich-name'))).toEqual(['#0f172a', '#ffffff']);
    const belgium = timesOf(LIGHT_STAGE, 5).end;
    expect(inkAt(belgium, 'europe-brussels-name')).toBe('#0f172a');
    const steps = moments.map((time) => parseInt(inkAt(time, 'europe-zurich-name')!.slice(1, 3), 16));
    steps.slice(1).forEach((red, index) => expect(red - steps[index]!, `moment ${index + 1}`).toBeGreaterThanOrEqual(0));
  });

  it('shows a title and a number that first appear there at their usual type size', () => {
    const [map] = mapZoom.elements;
    const project = compileScript({
      id: 'first-close',
      elements: [map, { id: 'title', content: { kind: 'text', text: 'Switzerland' } }, { id: 'stat', content: { kind: 'stat', value: 41, label: 'Revenue' } }],
      start: { show: ['europe', 'title', 'stat'], line: 'Two of them.' },
      scenes: [{ title: 'One', steps: [{ verb: 'highlight', on: ['europe-ch'], line: 'Here.' }] }],
    });
    const sizes = (story: Project): number[][] => ['title', 'stat'].map((id) => [...partOf(stage(story, 0), id).matchAll(/font-size:([\d.]+)/g)].map(([, size]) => Number(size)));
    /** The same picture through a camera 6.5 times as close, with both elements as large on the frame. */
    const by = 6.5;
    const close: Project = {
      ...project,
      story: {
        ...project.story,
        snapshots: project.story.snapshots.map((still) => ({
          ...still,
          camera: { x: 800, y: 400, width: 1920 / by, height: 1080 / by },
          states: Object.fromEntries(Object.entries(still.states).map(([id, state]) => [id, id === 'title' || id === 'stat' ? { ...state, x: 800 + state.x / by, y: 400 + state.y / by, width: state.width / by, height: state.height / by } : state])),
        })),
      },
    };
    const [usual, seenClose] = [sizes(project).flat(), sizes(close).flat()];
    expect(usual.length).toBeGreaterThan(1);
    expect(seenClose).toHaveLength(usual.length);
    seenClose.forEach((size, index) => expect(size).toBeCloseTo(usual[index]!, 3));
  });
});

describe('borderWidth', () => {
  const MAP = { width: 1920 };

  it('keeps a border equally thick on the frame', () => {
    expect(borderWidth(MAP, 1920, 1)).toBe(1.5);
    expect(borderWidth(MAP, 1920, 2)).toBe(0.75);
    expect(borderWidth(MAP, 960, 1)).toBe(3);
    expect(borderWidth(MAP, 0, 1)).toBe(0);
  });

  it('is the same for the backdrop and the regions', () => {
    const html = stage(LIGHT_UP, 0);
    const widths = ['europe', 'europe-fr', 'europe-de', 'europe-es'].map((id) => numberIn(partOf(html, id), /stroke-width="([\d.]+)"/));
    for (const width of widths) expect(width).toBeCloseTo(1.5);
  });
});

describe('a region without data', () => {
  const region = (key: string, highlight: number) =>
    createElement(MapRegionFace, { key, content: { kind: 'map-region', region: 'western-europe/IE' } satisfies Element['content'], paint: { color: NO_DATA, isNoData: true }, colors: mapColors({}), detail: 'coarse', highlight, dim: 0, drawnWidth: 122.6, cameraScale: 1 });

  it('has lines over it once it is lit, with a pattern of its own in every stage', () => {
    const html = renderToStaticMarkup(createElement(Fragment, null, region('one', 1), region('two', 1)));
    const ids = [...html.matchAll(/<pattern id="([^"]+)"/g)].map(([, id]) => id);
    expect(new Set(ids).size).toBe(2);
    for (const id of ids) expect(html).toContain(`fill="url(#${id})"`);
    expect(renderToStaticMarkup(region('one', 0))).not.toContain('<pattern');
  });
});
