import { describe, expect, it } from 'vitest';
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
    const { project, snapshots } = mapStory([light('europe-be'), light('europe-lu')], ['BE', 'LU']);
    expect(crowdedSnapshots(project)).toEqual([expect.stringContaining('"Belgium" and "Luxembourg" overlap by')]);
    expect(pictureIssues(project.story.elements, snapshots.at(-1)!, project.frame).map(({ ids }) => ids)).toEqual([['europe-be-name', 'europe-lu-name']]);
  });

  it('find a name under another element', () => {
    const { project } = compile(
      [{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: ['FR'] } }, { id: 'title', content: { kind: 'text', text: 'Our markets' } }],
      [light('europe-fr')],
      { show: ['europe', 'title'], line: 'Our markets.' },
    );
    expect(crowdedSnapshots(project)).toEqual([expect.stringContaining('"France" and "Our markets" overlap by')]);
  });

  it('accept the name and the figure of one region, which share a little', () => {
    const { project } = mapStory([light('europe-de', { label: 'figure' })]);
    expect(crowdedSnapshots(project)).toEqual([]);
  });

  it('accept the names of Germany, Austria and Switzerland, which are lit as one market', () => {
    const { project } = mapStory([light(['europe-de', 'europe-at', 'europe-ch'])], ['DE', 'AT', 'CH']);
    expect(crowdedSnapshots(project)).toEqual([]);
  });

  it('still find two elements that overlap without a map', () => {
    const elements = ['a', 'b'].map((id) => ({ id, content: { kind: 'text' as const, text: id } }));
    const box = { x: 100, y: 100, width: 400, height: 100, opacity: 1 };
    expect(pictureIssues(elements, { states: { a: box, b: box } }, { aspectRatio: '16:9', designWidth: 1920, designHeight: 1080 })).toEqual([{ kind: 'overlap', ids: ['a', 'b'], share: 1 }]);
  });
});
