import { describe, expect, it } from 'vitest';
import { interpolateElementState } from '../interpolate';
import { projectDuration, resolveTimeline, stateAt } from '../timeline';
import type { ElementFrameState, ElementState, Project } from '../types';
import type { ScriptElement } from '../verbs/cards';
import { compileScript, type VerbStep } from '../verbs/script';
import { light, litOn, mapStory } from './map-helpers';

const BOX: ElementState = { x: 0, y: 0, width: 10, height: 10, opacity: 1 };
const OTHER: ScriptElement = { id: 'other', content: { kind: 'text', text: 'Another topic' } };

describe('highlight and dim between two stills', () => {
  it('are tweened like an opacity, and 0 is kept', () => {
    const middle = interpolateElementState({ ...BOX, highlight: 0, dim: 1 }, { ...BOX, highlight: 1, dim: 0 }, 0.5, { ease: 'linear' });
    expect([middle.highlight, middle.dim]).toEqual([0.5, 0.5]);
    const still = interpolateElementState({ ...BOX, highlight: 0, dim: 0 }, { ...BOX, highlight: 0, dim: 0 }, 0.5);
    expect([still.highlight, still.dim]).toEqual([0, 0]);
  });

  it('count as 0 where one end has none, and stay away where neither has', () => {
    expect(interpolateElementState(BOX, { ...BOX, highlight: 1 }, 0.5, { ease: 'linear' }).highlight).toBe(0.5);
    expect(interpolateElementState({ ...BOX, dim: 1 }, BOX, 1).dim).toBe(0);
    const plain = interpolateElementState(BOX, BOX, 0.5);
    expect('highlight' in plain || 'dim' in plain).toBe(false);
  });

  it('leave a child at full opacity when its map is invisible', () => {
    const { project } = mapStory([light('europe-fr')]);
    const [first, last] = project.story.snapshots;
    const faded: Project = { ...project, story: { ...project.story, snapshots: [first!, { ...last!, states: { ...last!.states, europe: { ...last!.states.europe!, dim: 1 } } }] } };
    const states = frameOf(faded, projectDuration(faded));
    expect(states.europe?.dim).toBe(1);
    expect([states['europe-fr']?.opacity, states['europe-fr-name']?.opacity]).toEqual([1, 1]);
  });
});

const frameOf = (project: Project, seconds: number): Record<string, ElementFrameState> => Object.fromEntries(stateAt(project, seconds).elements.map((state) => [state.elementId, state]));

describe('the look of a map in other steps', () => {
  const focus = [light('europe-fr'), light('europe-de', { others: 'dim', label: 'figure' })];
  const inFocus = { fr: 0.35, de: 1, es: 0 };
  const looksOn = (story: ReturnType<typeof mapStory>, index: number) => {
    const states = story.snapshots.at(index)!.states;
    return { ...litOn(story, index), dim: states.europe?.dim, names: ['fr', 'de', 'es'].map((code) => states[`europe-${code}-name`]?.opacity), figure: states['europe-de-figure']?.opacity };
  };
  const carried = { ...inFocus, dim: 0.55, names: [0.5, 1, 0], figure: 1 };

  it('is written on every still, 0 at first', () => {
    expect(looksOn(mapStory([]), 0)).toEqual({ fr: 0, de: 0, es: 0, dim: 0, names: [0, 0, 0], figure: 0 });
  });

  it('is kept by a zoom, also into a region, and by the landing still it crosses', () => {
    expect(looksOn(mapStory([...focus, { verb: 'zoom', into: 'europe-de', line: 'Closer.' }]), -1)).toEqual(carried);
    const revealed = mapStory([...focus, { verb: 'zoom', into: 'europe-de', reveal: ['other'], line: 'Closer.' }], undefined, [OTHER]);
    expect(revealed.snapshots.at(-2)?.title).toContain('landing');
    expect(litOn(revealed, -2)).toEqual(inFocus);
  });

  it('goes on from the still a zoom returns to', () => {
    const story = mapStory([...focus, { verb: 'zoom', into: 'europe', line: 'Closer.', return: { line: 'And back.' } }, light('europe-es')]);
    const held = resolveTimeline(story.project).segments.flatMap((segment) => (segment.kind === 'hold' ? [segment.snapshotId] : []));
    // The focus, the zoom, the focus again, then Spain.
    expect(held.at(-2)).toBe(held.at(-4));
    expect(looksOn(story, -1)).toEqual({ fr: 1, de: 1, es: 1, dim: 0, names: [1, 1, 1], figure: 1 });
  });

  it('goes on from the still `back` shows again, not from the one it leaves', () => {
    const story = mapStory([light('europe-fr'), { verb: 'zoom', into: 'europe', line: 'Closer.' }, light('europe-de'), { verb: 'back', line: 'Back.' }, light('europe-es')]);
    expect(looksOn(story, -1)).toEqual({ fr: 1, de: 0, es: 1, dim: 0, names: [1, 0, 1], figure: 0 });
  });

  it('is quiet on a map that left the picture and comes back: no names and no figures', () => {
    const picture = (items: string[]): VerbStep => ({ verb: 'place', picture: { body: { layout: 'center', items } }, lines: ['A line.'] });
    const story = mapStory([...focus, picture(['other']), picture(['europe'])], undefined, [OTHER]);
    const gone = story.snapshots.findIndex(({ states }) => !states.europe);
    expect(gone).toBeGreaterThan(0);
    const quiet = { fr: 0, de: 0, es: 0, dim: 0, names: [0, 0, 0], figure: 0 };
    // Also on the still it enters from, so that no name shows for a moment.
    for (let index = gone + 1; index < story.snapshots.length; index += 1) expect(looksOn(story, index)).toEqual(quiet);

    const after = mapStory([...focus, picture(['other']), picture(['europe']), light('europe-de', { label: 'none' }), light('europe-fr')], undefined, [OTHER]);
    expect(looksOn(after, -2)).toEqual({ ...quiet, de: 1 });
    expect(looksOn(after, -1)).toEqual({ ...quiet, fr: 1, de: 1, names: [1, 0, 0] });
  });

  it('is quiet on a map that comes in with the group it is a part of', () => {
    const { story } = compileScript({
      id: 'test',
      elements: [
        { id: 'box', content: { kind: 'group' } },
        { id: 'europe', parentId: 'box', content: { kind: 'map', map: 'western-europe' } },
        { id: 'europe-fr', parentId: 'europe', content: { kind: 'region', region: 'western-europe/FR', nameId: 'europe-fr-name' } },
        { id: 'europe-fr-name', parentId: 'europe-fr', content: { kind: 'text', text: 'France', style: 'title' } },
      ],
      start: { show: ['box'], line: 'Here is Europe.' },
      scenes: [{ title: 'Only', steps: [{ verb: 'focus', on: 'box', line: 'Closer.' }] }],
    });
    expect(story.snapshots.map(({ states }) => states['europe-fr-name']?.opacity)).toEqual([0, 0]);
  });

  it('keeps a hidden figure hidden', () => {
    const story = mapStory([light('europe-de', { label: 'figure' }), light('europe-fr', { others: 'dim' }), { verb: 'travel', to: 'right', enter: ['other'], line: 'On.' }], undefined, [OTHER]);
    expect(looksOn(story, -1)).toEqual({ fr: 1, de: 0.35, es: 0, dim: 0.55, names: [1, 0.5, 0], figure: 0 });
  });
});
