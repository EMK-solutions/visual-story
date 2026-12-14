import { describe, expect, it } from 'vitest';
import smallCountry from '../../../../apps/story/scripts/map-small-country.script.json';
import smallCountryCodes from '../../../../apps/story/scripts/map-small-country-codes.script.json';
import tiltedCase from '../../../../apps/story/scripts/uc-map-009.script.json';
import raisedByValue from '../../../../apps/story/scripts/map-raise-value.script.json';
import photoVariants from '../../../../apps/story/scripts/map-photo.script.json';
import statesVariant from '../../../../apps/story/scripts/map-states.script.json';
import tiltedVariants from '../../../../apps/story/scripts/map-tilt.script.json';
import tiltedZoom from '../../../../apps/story/scripts/map-tilt-zoom.script.json';
import raisedCase from '../../../../apps/story/scripts/uc-map-010.script.json';
import { DEMO_FRAME, cameraOrFrame, compileScript, getMap, resolveWorldStates, withMapSizes, type InlineMapMarker, type InlineMapRegion, type VerbStep } from '../index';
import { crowdedSnapshots, pictureIssues } from '../lint';
import { motionIssues } from '../motion-lint';
import { OFFICES, light, mapStory } from './map-helpers';
import { compile } from './place-helpers';

describe('picture rules on a map', () => {
  it('say nothing about neighbours whose boxes overlap, in stills and in moves', () => {
    const { project } = mapStory([light(['europe-fr', 'europe-de']), light('europe-es', { others: 'dim' }), light('europe-fr', { others: 'dim' })]);
    const { width, x } = project.story.snapshots[0]!.states['europe-fr']!;
    expect(x + width).toBeGreaterThan(project.story.snapshots[0]!.states['europe-de']!.x);
    expect(crowdedSnapshots(project)).toEqual([]);
    expect(motionIssues(project)).toEqual([]);
  });

  it('say nothing while names of neighbours overlap in a move', () => {
    expect(motionIssues(mapStory([light(['europe-be', 'europe-lu'])], ['BE', 'LU']).project)).toEqual([]);
  });

  it('find two names on top of each other, once they show', () => {
    const { project, snapshots } = mapStory([light('europe-be'), light('europe-de')], ['BE', { code: 'DE', name: 'The Federal Republic of Germany' }]);
    expect(crowdedSnapshots(project)).toEqual([expect.stringContaining('"Belgium" and "The Federal Republic of Germany" overlap by')]);
    expect(pictureIssues(project.story.elements, snapshots.at(-1)!, project.frame).map(({ ids }) => ids)).toEqual([['europe-be-name', 'europe-de-name']]);
  });

  it.each(['full', 'code'] as const)('find no names on top of each other when all thirteen show (%s)', (names) => {
    const regions = getMap('western-europe')!.regions.map(({ code }) => (code === 'LU' ? { code, names, figure: '41' } : { code, names }));
    expect(crowdedSnapshots(mapStory([light('europe'), light('europe-lu', { label: 'figure' })], regions).project)).toEqual([]);
  });

  it.each([
    ['full names', smallCountry],
    ['two-letter names', smallCountryCodes],
  ])('find the name of Luxembourg clear of the others, under the country: the lab script with %s', (_name, script) => {
    const project = compileScript(script);
    expect(crowdedSnapshots(project)).toEqual([]);
    const { elements, snapshots } = project.story;
    expect(snapshots).toHaveLength(4);
    for (const { states } of snapshots.slice(1)) {
      const world = resolveWorldStates(elements, states);
      const [country, name] = [world['europe-lu']!, world['europe-lu-name']!];
      expect(name.opacity).toBe(1);
      expect(name.x + name.width / 2).toBeCloseTo(country.x + country.width / 2, 3);
      expect(name.y - (country.y + country.height)).toBeCloseTo(2, 3);
    }
  });

  it('find a name under another element', () => {
    const { project } = compile(
      [{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: ['LU'] } }, { id: 'title', content: { kind: 'text', text: 'Our markets' } }],
      [light('europe-lu')],
      { show: ['europe', 'title'], line: 'Our markets.' },
    );
    expect(crowdedSnapshots(project)).toEqual([expect.stringContaining('"Luxembourg" and "Our markets" overlap by')]);
  });

  it('accept the name and the figure of one region, which share a little', () => {
    const { project } = mapStory([light('europe-de', { label: 'figure' })]);
    expect(crowdedSnapshots(project)).toEqual([]);
  });

  it('accept the names of Germany, Austria and Switzerland, which are lit as one market', () => {
    const { project } = mapStory([light(['europe-de', 'europe-at', 'europe-ch'])], ['DE', 'AT', 'CH']);
    expect(crowdedSnapshots(project)).toEqual([]);
  });

  it('accept the names of these three beside France, which is lit before them', () => {
    const { project } = mapStory([light('europe-fr'), light(['europe-de', 'europe-at', 'europe-ch'])], ['FR', 'DE', 'AT', 'CH']);
    expect(crowdedSnapshots(project)).toEqual([]);
  });

  it('still find two elements that overlap without a map', () => {
    const elements = ['a', 'b'].map((id) => ({ id, content: { kind: 'text' as const, text: id } }));
    const box = { x: 100, y: 100, width: 400, height: 100, opacity: 1 };
    expect(pictureIssues(elements, { states: { a: box, b: box } }, { aspectRatio: '16:9', designWidth: 1920, designHeight: 1080 })).toEqual([{ kind: 'overlap', ids: ['a', 'b'], share: 1 }]);
  });
});

describe('picture rules for markers', () => {
  /** A still with every marker and label of the map shown. */
  const issuesOf = (markers: InlineMapMarker[]) => {
    const { elements, snapshots } = compileScript({ id: 'test', elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [], markers } }], start: { show: ['europe'], line: 'Here.' }, scenes: [{ title: 'Only', steps: [] }] }).story;
    const given = Object.fromEntries(Object.entries(snapshots[0]!.states).map(([id, state]) => [id, { ...state, opacity: 1 }]));
    return pictureIssues(elements, { states: withMapSizes(elements, given, new Set(), cameraOrFrame(DEMO_FRAME, undefined), DEMO_FRAME) }, DEMO_FRAME).map(({ ids }) => ids);
  };

  it('find the labels of two close cities that are forced onto each other', () => {
    const forced = OFFICES.filter(({ name }) => name === 'Brussels' || name === 'Antwerp').map((office) => ({ ...office, labelAt: 'right' as const }));
    expect(issuesOf(forced)).toContainEqual(['europe-brussels-name', 'europe-antwerp-name']);
  });

  it('accept the five offices, whose dots in Belgium almost touch, each with its own name and figure', () => {
    expect(issuesOf(OFFICES)).toEqual([]);
    expect(issuesOf(OFFICES.map((office) => ({ ...office, figure: '22 people' })))).toEqual([]);
  });

  it('find a name that is under a title', () => {
    const { project } = compile([{ id: 'title', content: { kind: 'text', text: 'Our offices' } }, { id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [], markers: [{ name: 'Paris', lon: 2.35, lat: 48.86 }] } }], [], { show: ['europe', 'title'], line: 'Here.' });
    const [still] = project.story.snapshots;
    const shown = { ...still!, states: Object.fromEntries(Object.entries(still!.states).map(([id, state]) => [id, { ...state, opacity: 1 }])) };
    expect(pictureIssues(project.story.elements, shown, project.frame).flatMap(({ ids }) => ids)).toContain('europe-paris-name');
  });
});

describe('picture rules on a tilted map', () => {
  const tilted = (to: number): VerbStep[] => (to === 0 ? [] : [{ verb: 'tilt', map: 'europe', to, line: 'A closer look.' }]);
  const issuesAt = (to: number, regions: InlineMapRegion[], steps: VerbStep[]) => {
    const { project, snapshots } = mapStory([light('europe'), ...steps, ...tilted(to)], regions);
    return pictureIssues(project.story.elements, snapshots.at(-1)!, project.frame);
  };

  it.each([['uc-map-009', tiltedCase], ['map-tilt', tiltedVariants], ['map-tilt-zoom', tiltedZoom], ['uc-map-010', raisedCase], ['map-raise-value', raisedByValue], ['map-photo', photoVariants]])('say nothing about the demo %s, in stills and in moves', (_, script) => {
    const project = compileScript(script);
    expect(project.story.snapshots.some(({ states }) => (states.europe?.tilt ?? 0) > 0)).toBe(true);
    expect([crowdedSnapshots(project), motionIssues(project)]).toEqual([[], []]);
  });

  it('say nothing about the states of Germany either, which have no tilt', () => {
    const project = compileScript(statesVariant);
    expect([crowdedSnapshots(project), motionIssues(project)]).toEqual([[], []]);
  });

  it('find two names that only the tilt brings together', () => {
    const names = [{ code: 'BE', name: 'Kingdom of it all' }, { code: 'NL', name: 'Kingdom of it all x' }];
    expect(issuesAt(0, names, [])).toEqual([]);
    expect(issuesAt(55, names, [])).toEqual([{ kind: 'overlap', ids: ['europe-be-name', 'europe-nl-name'], share: expect.closeTo(0.13, 2) }]);
  });

  it('find a name that the tilt pushes out of the view', () => {
    const [regions, close]: [InlineMapRegion[], VerbStep[]] = [[{ code: 'DK' }, { code: 'GB' }], [{ verb: 'zoom', into: 'europe-dk', others: 'keep', fill: 0.3, line: 'Closer.' }]];
    expect(issuesAt(0, regions, close)).toEqual([]);
    expect(issuesAt(45, regions, close)).toEqual([{ kind: 'cut-off', ids: ['europe-gb-name'], share: expect.closeTo(0.38, 2) }]);
  });

  it('find a name that passes a title only while the map tips', () => {
    const passing = (to: number) => {
      const { project } = compile([{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [{ code: 'DK', name: 'Denmark with all its many islands' }] } }, { id: 'title', content: { kind: 'text', text: 'Our markets' } }], [light('europe-dk'), ...tilted(to)], { show: ['europe'], line: 'Here is Europe.' });
      // Beside the country, under the left end of its long name.
      const title = { x: 940, y: 255, width: 100, height: 30, opacity: 1 };
      return motionIssues({ ...project, story: { ...project.story, snapshots: project.story.snapshots.map((still) => ({ ...still, states: { ...still.states, title } })) } });
    };
    expect(passing(0)).toEqual([]);
    expect(passing(45)).toEqual([expect.objectContaining({ kind: 'crossing', elements: ['europe', 'title'] })]);
  });
});
