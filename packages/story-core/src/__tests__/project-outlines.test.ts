import { describe, expect, it, vi } from 'vitest';
import cards from '../../../../apps/story/scripts/card-styles.script.json';
import closeDemo from '../../../../apps/story/scripts/map-zoom.script.json';
import { compileScript, projectOutlines, type Project } from '../index';
import { demo } from './acceptance/demo-scripts';
import { europe, mapStory } from './map-helpers';

// Flat: a tilt brings the near side closer, which has a test of its own.
const zoomed = (code: string, fill?: number): Project => mapStory([{ verb: 'zoom', into: `europe-${code.toLowerCase()}`, raise: 'none', line: 'Closer.', ...(fill ? { fill } : {}) }], [code]).project;
const COARSE = [{ mapId: 'western-europe', detail: 'coarse' }];
const FINE = [{ mapId: 'western-europe', detail: 'fine' }];

describe('projectOutlines', () => {
  it.each(['uc-map-001', 'uc-map-002', 'uc-map-011', 'uc-map-012'] as const)('is coarse for %s, which stays far away', (name) => {
    expect(projectOutlines(demo(name))).toEqual(COARSE);
  });

  it('is fine for a story that goes more than twice as close somewhere', () => {
    expect(projectOutlines(zoomed('FR'))).toEqual(COARSE);
    expect(projectOutlines(zoomed('CH'))).toEqual(FINE);
    expect(projectOutlines(zoomed('CH', 0.14))).toEqual(COARSE);
    expect(projectOutlines(compileScript(closeDemo))).toEqual(FINE);
  });

  it('names each map once, and none for a story without one', () => {
    const two = mapStory([{ verb: 'zoom', into: 'europe-ch', line: 'Closer.' }], ['CH'], [europe(['FR'], 'other')]);
    expect(projectOutlines(two.project)).toEqual(FINE);
    expect(projectOutlines(compileScript(cards))).toEqual([]);
  });

  it('counts the near side of a tilted map, which is drawn larger', () => {
    const at = (zoom: number, tilt: number) => {
      const { story, ...rest } = mapStory([]).project;
      const camera = { x: 0, y: 0, width: 1920 / zoom, height: 1080 / zoom };
      const snapshots = story.snapshots.map((still) => ({ ...still, camera, states: { ...still.states, europe: { ...still.states.europe!, ...(tilt > 0 ? { tilt } : {}) } } }));
      return projectOutlines({ ...rest, story: { ...story, snapshots } });
    };
    expect([at(1.8, 0), at(1.8, 45), at(1, 55)]).toEqual([COARSE, FINE, COARSE]);
  });

  it('does not count a view in which the map is hidden', () => {
    const { story, ...rest } = zoomed('CH');
    const snapshots = story.snapshots.map((still) => ({ ...still, states: { ...still.states, europe: { ...still.states.europe!, opacity: 0 } } }));
    expect(projectOutlines({ ...rest, story: { ...story, snapshots } })).toEqual(COARSE);
  });

  it('is coarse for a map without fine outlines', async () => {
    const project = zoomed('CH');
    vi.resetModules();
    vi.doMock('../maps/generated/western-europe.index.json', async (original) => {
      const { default: index } = await original<{ default: object }>();
      return { default: { ...index, fineHash: undefined } };
    });
    const { projectOutlines: without } = await import('../maps/project-maps');
    expect(without(project)).toEqual(COARSE);
    vi.doUnmock('../maps/generated/western-europe.index.json');
  });
});
