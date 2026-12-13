import { describe, expect, it } from 'vitest';
import smallCountry from '../../../../apps/story/scripts/map-small-country.script.json';
import smallCountryCodes from '../../../../apps/story/scripts/map-small-country-codes.script.json';
import { compileScript, getMap, resolveWorldStates } from '../index';
import { crowdedSnapshots, pictureIssues } from '../lint';
import { motionIssues } from '../motion-lint';
import { light, mapStory } from './map-helpers';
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
