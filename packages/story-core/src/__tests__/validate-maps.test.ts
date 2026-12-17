import { describe, expect, it } from 'vitest';
import type { ColorScale, Element, ElementState, Project } from '../types';
import { validateProject } from '../validate';
import { compileScript } from '../verbs/script';

const SCALE: ColorScale = { min: 6, max: 412, breaks: [60, 150, 300] };

const FRANCE = { kind: 'map-region', region: 'western-europe/FR', nameId: 'europe-fr-name', figureId: 'europe-fr-figure' } as const;

/** A valid project: a map with a scale, France with a value and both labels, Germany with a tone, and a legend. */
function project(): Project {
  const base = compileScript({
    id: 'test',
    elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [{ code: 'FR', figure: '368' }, { code: 'DE', tone: 'accent' }] } }],
    start: { show: ['europe'], line: 'Here is Europe.' },
    scenes: [{ title: 'Only', steps: [] }],
  });
  const legend: Element = { id: 'legend', content: { kind: 'legend', mapId: 'europe', title: 'Revenue' } };
  const scaled = changed({ ...base, story: { ...base.story, elements: [...base.story.elements, legend] } }, 'europe', { kind: 'map', map: 'western-europe', scale: SCALE });
  return changed(scaled, 'europe-fr', { ...FRANCE, value: 368 });
}

const withElements = (base: Project, elements: Element[]): Project => ({ ...base, story: { ...base.story, elements } });
const changed = (base: Project, id: string, content: Element['content'], rest: Partial<Element> = {}): Project =>
  withElements(base, base.story.elements.map((element) => (element.id === id ? { ...element, ...rest, content } : element)));
const withState = (id: string, state: Partial<ElementState>): Project => {
  const base = project();
  const [still] = base.story.snapshots;
  return { ...base, story: { ...base.story, snapshots: [{ ...still!, states: { ...still!.states, [id]: { ...still!.states[id]!, ...state } } }] } };
};

function issuesOf(value: Project): string[] {
  const result = validateProject(value);
  return result.ok ? [] : result.issues;
}

/** The same project with a marker on the map, and its labels. */
const withOffice = (extra: Partial<Extract<Element['content'], { kind: 'marker' }>> = {}): Project => {
  const base = project();
  const label = (id: string, text: string): Element => ({ id, parentId: 'europe', content: { kind: 'text', text, style: 'title' } });
  const office: Element = { id: 'zurich', parentId: 'europe', content: { kind: 'marker', lon: 8.5417, lat: 47.3769, nameId: 'zurich-name', figureId: 'zurich-figure', ...extra } };
  return withElements(base, [...base.story.elements, office, label('zurich-name', 'Zurich'), label('zurich-figure', '180 people')]);
};

/** Content for the region `europe-de`, which holds its name. */
const region = (code: string, extra = {}): Element['content'] => ({ kind: 'map-region', region: `western-europe/${code}`, nameId: 'europe-de-name', ...extra });
const scaled = (scale: Partial<ColorScale>): Project => changed(project(), 'europe', { kind: 'map', map: 'western-europe', scale: { ...SCALE, ...scale } });

describe('validation of maps', () => {
  it('accepts a map with a scale, values, labels and a legend', () => {
    expect(issuesOf(project())).toEqual([]);
    expect(issuesOf(changed(project(), 'europe-de', region('DE', { value: 412 })))).toEqual([]);
    expect(issuesOf(changed(project(), 'europe-de', region('DE', { value: null })))).toEqual([]);
  });

  it('knows its maps and regions', () => {
    expect(issuesOf(changed(project(), 'europe', { kind: 'map', map: 'atlantis', scale: SCALE }))).toContain('element "europe": unknown map "atlantis"');
    expect(issuesOf(changed(project(), 'europe-de', region('XX')))).toEqual(['element "europe-de": unknown region "western-europe/XX"']);
  });

  it('wants a region on its own map, once', () => {
    const loose = project();
    expect(issuesOf(withElements(loose, [...loose.story.elements, { id: 'ch', content: region('CH', { nameId: undefined }) }]))).toEqual(['element "ch": a region must be the child of a map']);
    expect(issuesOf(changed(project(), 'europe-de', { kind: 'map-region', region: 'ch/cantons/ZH' }))).toContain(
      'element "europe-de": region "ch/cantons/ZH" is not on the map "western-europe" it is a child of',
    );
    expect(issuesOf(changed(project(), 'europe-de', region('FR')))).toEqual(['element "europe-de": region "western-europe/FR" is on this map already']);
  });

  it('wants labels that are text children of their region', () => {
    expect(issuesOf(changed(project(), 'europe-de', region('DE', { nameId: 'europe-fr-name' })))).toContain('element "europe-de": name "europe-fr-name" is not a text child of this region');
    expect(issuesOf(changed(project(), 'europe-fr-figure', { kind: 'chip', text: '368' }))).toEqual(['element "europe-fr": figure "europe-fr-figure" is not a text child of this region']);
  });

  it('wants a legend for a map with a scale', () => {
    expect(issuesOf(changed(project(), 'legend', { kind: 'legend', mapId: 'europe-fr' }))).toEqual(['element "legend": "mapId" names "europe-fr", which is not a map']);
    expect(issuesOf(changed(changed(project(), 'europe', { kind: 'map', map: 'western-europe' }), 'europe-fr', FRANCE))).toEqual(['element "legend": the map "europe" has no colour scale to explain']);
  });

  it('wants two to four limits, going up, between the ends of the scale', () => {
    expect(issuesOf(scaled({ breaks: [60] }))).toHaveLength(1);
    expect(issuesOf(scaled({ breaks: [10, 20, 30, 40, 50] }))).toHaveLength(1);
    expect(issuesOf(scaled({ breaks: [60, 60] }))).toEqual(['element "europe": the "breaks" of its scale must go up']);
    expect(issuesOf(scaled({ breaks: [6, 60] }))).toEqual(['element "europe": the "breaks" of its scale must be above 6 and at most 412']);
    expect(issuesOf(scaled({ breaks: [60, 413] }))).toHaveLength(1);
    expect(issuesOf(scaled({ breaks: [60, 412] }))).toEqual([]);
  });

  it('wants a value on every region of a map with a scale that has no tone, so that none looks like the highest step by mistake', () => {
    expect(issuesOf(changed(project(), 'europe-fr', FRANCE))).toEqual([
      'element "europe-fr": it has no "value" on a map that is coloured by value, so it would look like the highest step; give it a value, "value": null for no data, or a "tone" of its own',
    ]);
    expect(issuesOf(changed(project(), 'europe-fr', FRANCE, { tone: 'accent' }))).toEqual([]);
    expect(issuesOf(changed(project(), 'europe-fr', { ...FRANCE, value: null }))).toEqual([]);
  });

  it('wants no value on a region with a photo, also not "no data", and a tone for it on a map with a scale', () => {
    const photo = 'alps.jpg';
    const refused = ['element "europe-de": it has a "photo" and a "value", but the photo would hide the colour that stands for the value; leave one of them out'];
    expect(issuesOf(changed(project(), 'europe-de', region('DE', { photo, value: 60 })))).toEqual(refused);
    expect(issuesOf(changed(project(), 'europe-de', region('DE', { photo, value: null })))).toEqual(refused);
    expect(issuesOf(changed(project(), 'europe-de', region('DE', { photo })))).toEqual([]);
    expect(issuesOf(changed(project(), 'europe-de', region('DE', { photo }), { tone: undefined }))).toEqual(['element "europe-de": it has a "photo" and no "tone" on a map that is coloured by value, so without its photo it would look like the highest step; give it a "tone" of its own']);
  });

  it('wants values inside the scale, and none on a map without a scale', () => {
    for (const value of [6, 412]) expect(issuesOf(changed(project(), 'europe-fr', { ...FRANCE, value }))).toEqual([]);
    for (const value of [5, 413]) {
      expect(issuesOf(changed(project(), 'europe-fr', { ...FRANCE, value }))).toEqual([`element "europe-fr": its "value" ${value} is outside the colour scale of its map, which goes from 6 to 412`]);
    }
    const plain = project();
    const noScale = changed(withElements(plain, plain.story.elements.filter(({ id }) => id !== 'legend')), 'europe', { kind: 'map', map: 'western-europe' });
    for (const value of [368, null]) {
      expect(issuesOf(changed(noScale, 'europe-fr', { ...FRANCE, value }))).toEqual(['element "europe-fr": it has a "value", but its map has no colour scale; give the map a "scale", or leave the value out']);
    }
    expect(issuesOf(changed(noScale, 'europe-fr', FRANCE))).toEqual([]);
  });

  it('reports a child that a map or a region gives no place to', () => {
    const base = project();
    const note = (parentId: string): Element => ({ id: 'note', parentId, content: { kind: 'text', text: 'Our oldest market' } });
    expect(issuesOf(withElements(base, [...base.story.elements, note('europe')]))).toEqual(['element "note": a map holds only regions and markers with their labels, and this is a text; leave out "parentId" to place it over the map']);
    expect(issuesOf(withElements(base, [...base.story.elements, note('europe-fr')]))).toEqual(['element "note": a region holds only its name ("nameId") and its figure ("figureId"); leave out "parentId" to place it over the map']);
  });

  it('accepts a marker with a name and a figure on the map', () => {
    expect(issuesOf(withOffice())).toEqual([]);
    expect(issuesOf(withOffice({ size: 24, labelAt: 'above' }))).toEqual([]);
    const onState = withOffice();
    const [still] = onState.story.snapshots;
    const box: ElementState = { x: 0.5, y: 0.5, width: 0.01, height: 0.015, opacity: 1, highlight: 1 };
    expect(issuesOf({ ...onState, story: { ...onState.story, snapshots: [{ ...still!, states: { ...still!.states, zurich: box } }] } })).toEqual([]);
  });

  it('wants a marker on a map, inside its edges, with a size above 0', () => {
    const loose = project();
    const { parentId: _parentId, ...alone } = withOffice().story.elements.find(({ id }) => id === 'zurich')!;
    expect(issuesOf(withElements(loose, [...loose.story.elements, { ...alone, content: { kind: 'marker', lon: 8.5, lat: 47.4 } }]))).toEqual(['element "zurich": a marker must be the child of a map']);
    expect(issuesOf(withOffice({ lon: -74, lat: 40.7 }))).toEqual(['element "zurich": its place (-74 degrees east, 40.7 degrees north) is not on the map "western-europe"']);
    expect(issuesOf(withOffice({ size: 0 }))[0]).toContain('content.size');
  });

  it('wants labels of a marker that are text children of its map', () => {
    expect(issuesOf(withOffice({ nameId: 'europe-fr-name' }))).toContain('element "zurich": name "europe-fr-name" is not a text child of the map of this marker');
    expect(issuesOf(withOffice({ figureId: 'europe-fr' }))).toContain('element "zurich": figure "europe-fr" is not a text child of the map of this marker');
  });

  it('reports decimals of a legend that write a limit as another number', () => {
    const legend = (decimals?: number): Element['content'] => ({ kind: 'legend', mapId: 'europe', ...(decimals === undefined ? {} : { decimals }) });
    const uneven = scaled({ breaks: [17.5, 300] });
    for (const decimals of [undefined, 1, 2]) expect(issuesOf(changed(uneven, 'legend', legend(decimals)))).toEqual([]);
    expect(issuesOf(changed(uneven, 'legend', legend(0)))).toEqual(['element "legend": "decimals": 0 writes the limit 17.5 as 18; use 1, or leave "decimals" out']);
  });

  it('wants highlight on regions and dim on maps, from 0 to 1', () => {
    expect(issuesOf(withState('europe-fr', { highlight: 1 }))).toEqual([]);
    expect(issuesOf(withState('europe', { dim: 0.55 }))).toEqual([]);
    expect(issuesOf(withState('europe-fr', { highlight: 1.2 }))[0]).toContain('highlight must be between 0 and 1');
    expect(issuesOf(withState('europe', { dim: -0.1 }))[0]).toContain('dim must be between 0 and 1');
    expect(issuesOf(withState('europe', { highlight: 1 }))[0]).toContain('"europe" has a "highlight" but is not a region');
    expect(issuesOf(withState('europe-fr', { dim: 1 }))[0]).toContain('"europe-fr" has a "dim" but is not a map');
    expect(issuesOf(withState('europe', { closeUp: true }))[0]).toContain('"europe" has a "closeUp" but is not a region');
    expect(issuesOf(withState('europe-fr', { closeUp: true }))).toEqual([]);
  });
});

describe('validation of tilts', () => {
  it('accepts a map that is tipped back', () => {
    for (const tilt of [0, 45, 55]) expect(issuesOf(withState('europe', { tilt }))).toEqual([]);
  });

  it('refuses an angle out of range', () => {
    for (const tilt of [-1, 56]) expect(issuesOf(withState('europe', { tilt })).join()).toContain('tilt must be between 0 and 55');
  });

  it('refuses a tilt of anything but a map on its own', () => {
    expect(issuesOf(withState('europe-fr', { tilt: 45 }))).toEqual([expect.stringContaining('"europe-fr" has a "tilt" but is not a map on its own')]);
  });

  it('refuses two maps of one picture with different tilts', () => {
    const base = withState('europe', { tilt: 45 });
    const world: Element = { id: 'world', content: { kind: 'map', map: 'world' } };
    const beside = (state: Partial<ElementState>): Project => {
      const [still] = base.story.snapshots;
      return { ...base, story: { ...base.story, elements: [...base.story.elements, world], snapshots: [{ ...still!, states: { ...still!.states, world: { ...still!.states.europe!, ...state } } }] } };
    };
    expect(issuesOf(beside({ tilt: 30 }))).toEqual([expect.stringContaining('"europe" and "world" have different tilts')]);
    expect(issuesOf(beside({}))).toEqual([]);
    expect(issuesOf(beside({ tilt: 30, opacity: 0 }))).toEqual([]);
  });
});

describe('validation of heights', () => {
  /** The first still with a tilt of the map and other states of France. */
  const raised = (tilt: number, france: Partial<ElementState>): Project => {
    const base = withState('europe-fr', { highlight: 1, raise: 18, ...france });
    return { ...base, story: { ...base.story, snapshots: base.story.snapshots.map((still) => ({ ...still, states: { ...still.states, europe: { ...still.states.europe!, tilt } } })) } };
  };

  it('accepts a lit country on a map tipped back by 20 degrees or more', () => {
    for (const tilt of [20, 55]) expect(issuesOf(raised(tilt, {}))).toEqual([]);
    expect(issuesOf(raised(45, { highlight: 0.35 }))).toEqual([]);
  });

  it.each([
    [45, { raise: 50 }, 'the raised countries on "europe" must all be 18 px high'],
    [45, { raise: 73 }, 'raise must be between 0 and 72'],
    [45, { raise: -1 }, 'raise must be between 0 and 72'],
    [45, { highlight: 0 }, '"europe-fr" has a "raise", but is not highlighted'],
    [45, { detached: true }, '"europe-fr" has a "raise", but is not a region in its place on a map'],
    [19, {}, '"europe-fr" has a "raise", but its map is tipped back by 19 degrees, less than 20'],
  ])('refuses on a tilt of %s: %o', (tilt, france, issue) => {
    expect(issuesOf(raised(tilt, france)).join()).toContain(issue);
  });

  it('refuses the height of a map, and a sixth country', () => {
    expect(issuesOf(withState('europe', { raise: 36, tilt: 45 }))).toEqual([expect.stringContaining('"europe" has a "raise", but is not a region')]);
    const base = raised(45, {});
    const [still] = base.story.snapshots;
    const more = ['DE', 'ES', 'IT', 'AT', 'PT'].map((code): Element => ({ id: code, parentId: 'europe', content: { kind: 'map-region', region: `western-europe/${code}` }, tone: 'primary' }));
    const states = { ...still!.states, ...Object.fromEntries(more.map(({ id }) => [id, still!.states['europe-fr']!])) };
    const six = withElements({ ...base, story: { ...base.story, snapshots: [{ ...still!, states }] } }, [...base.story.elements.filter(({ content }) => content.kind !== 'map-region' || !more.some((each) => each.content.kind === 'map-region' && each.content.region === content.region)), ...more]);
    expect(issuesOf(six).join()).toContain('6 countries are raised; at most 5 can be');
  });
});
