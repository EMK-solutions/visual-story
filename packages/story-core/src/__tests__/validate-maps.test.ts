import { describe, expect, it } from 'vitest';
import type { ColorScale, Element, ElementState, Project } from '../types';
import { validateProject } from '../validate';
import { compileScript } from '../verbs/script';

const SCALE: ColorScale = { min: 6, max: 412, breaks: [60, 150, 300] };

/** A valid project: a map with a scale, France with both labels, Germany, and a legend. */
function project(): Project {
  const base = compileScript({
    id: 'test',
    elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [{ code: 'FR', figure: '368' }, 'DE'] } }],
    start: { show: ['europe'], line: 'Here is Europe.' },
    scenes: [{ title: 'Only', steps: [] }],
  });
  const legend: Element = { id: 'legend', content: { kind: 'legend', mapId: 'europe', title: 'Revenue' } };
  return changed({ ...base, story: { ...base.story, elements: [...base.story.elements, legend] } }, 'europe', { kind: 'map', map: 'western-europe', scale: SCALE });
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

const region = (code: string, extra = {}): Element['content'] => ({ kind: 'region', region: `western-europe/${code}`, ...extra });
const scaled = (scale: Partial<ColorScale>): Project => changed(project(), 'europe', { kind: 'map', map: 'western-europe', scale: { ...SCALE, ...scale } });

describe('validation of maps', () => {
  it('accepts a map with a scale, values, labels and a legend', () => {
    expect(issuesOf(project())).toEqual([]);
    expect(issuesOf(changed(project(), 'europe-de', region('DE', { value: 412, nameId: 'europe-de-name' })))).toEqual([]);
    expect(issuesOf(changed(project(), 'europe-de', region('DE', { value: null })))).toEqual([]);
  });

  it('knows its maps and regions', () => {
    expect(issuesOf(changed(project(), 'europe', { kind: 'map', map: 'atlantis', scale: SCALE }))).toContain('element "europe": unknown map "atlantis"');
    expect(issuesOf(changed(project(), 'europe-de', region('XX')))).toEqual(['element "europe-de": unknown region "western-europe/XX"']);
  });

  it('wants a region on its own map, once', () => {
    const loose = project();
    expect(issuesOf(withElements(loose, [...loose.story.elements, { id: 'ch', content: region('CH') }]))).toEqual(['element "ch": a region must be the child of a map']);
    expect(issuesOf(changed(project(), 'europe-de', { kind: 'region', region: 'ch/cantons/ZH' }))).toContain(
      'element "europe-de": region "ch/cantons/ZH" is not on the map "western-europe" it is a child of',
    );
    expect(issuesOf(changed(project(), 'europe-de', region('FR')))).toEqual(['element "europe-de": region "western-europe/FR" is on this map already']);
  });

  it('wants labels that are text children of their region', () => {
    expect(issuesOf(changed(project(), 'europe-de', region('DE', { nameId: 'europe-fr-name' })))).toEqual(['element "europe-de": name "europe-fr-name" is not a text child of this region']);
    expect(issuesOf(changed(project(), 'europe-fr-figure', { kind: 'chip', text: '368' }))).toEqual(['element "europe-fr": figure "europe-fr-figure" is not a text child of this region']);
  });

  it('wants a legend for a map with a scale', () => {
    expect(issuesOf(changed(project(), 'legend', { kind: 'legend', mapId: 'europe-fr' }))).toEqual(['element "legend": "mapId" names "europe-fr", which is not a map']);
    expect(issuesOf(changed(project(), 'europe', { kind: 'map', map: 'western-europe' }))).toEqual(['element "legend": the map "europe" has no colour scale to explain']);
  });

  it('wants two to four limits, going up, between the ends of the scale', () => {
    expect(issuesOf(scaled({ breaks: [60] }))).toHaveLength(1);
    expect(issuesOf(scaled({ breaks: [10, 20, 30, 40, 50] }))).toHaveLength(1);
    expect(issuesOf(scaled({ breaks: [60, 60] }))).toEqual(['element "europe": the "breaks" of its scale must go up']);
    expect(issuesOf(scaled({ breaks: [6, 60] }))).toEqual(['element "europe": the "breaks" of its scale must be above 6 and at most 412']);
    expect(issuesOf(scaled({ breaks: [60, 413] }))).toHaveLength(1);
    expect(issuesOf(scaled({ breaks: [60, 412] }))).toEqual([]);
  });

  it('wants highlight on regions and dim on maps, from 0 to 1', () => {
    expect(issuesOf(withState('europe-fr', { highlight: 1 }))).toEqual([]);
    expect(issuesOf(withState('europe', { dim: 0.55 }))).toEqual([]);
    expect(issuesOf(withState('europe-fr', { highlight: 1.2 }))[0]).toContain('highlight must be between 0 and 1');
    expect(issuesOf(withState('europe', { dim: -0.1 }))[0]).toContain('dim must be between 0 and 1');
    expect(issuesOf(withState('europe', { highlight: 1 }))[0]).toContain('"europe" has a "highlight" but is not a region');
    expect(issuesOf(withState('europe-fr', { dim: 1 }))[0]).toContain('"europe-fr" has a "dim" but is not a map');
  });
});
