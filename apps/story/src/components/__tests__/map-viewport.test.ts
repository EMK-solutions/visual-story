import { compileScript, resolveWorldStates, resolveTimeline, viewOf, type Project, type Snapshot, type Staging } from '@visual-flow/story-core';
import { loadOutlines, outlinesOf } from '@visual-flow/story-maps';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import lightUp from '../../../scripts/uc-map-001.script.json';
import { flagNow, goesClose, labelsFitNow, stillZoom, type RegionStill } from '../map-view';
import { Stage } from '../Stage';
import { PATH_UNITS } from '../tilt/tilted-path';

const BESIDE: Staging = { kind: 'beside', side: 'left' };
const FLAT = compileScript(lightUp);
const TILTED = compileScript({
  id: 'tilted',
  elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [{ code: 'FR', flag: 'close' }, 'DE'] } }],
  start: { show: ['europe'], line: 'Europe.' },
  scenes: [{ title: 'One', steps: [{ verb: 'highlight', on: ['europe-fr'], line: 'Lit.' }, { verb: 'tilt', map: 'europe', to: 45, line: 'Closer.' }] }],
});

/** The story with a speaker beside its last picture, whose camera is the one the viewport asks for. */
function withSpeaker(project: Project): Project {
  const { snapshots } = project.story;
  const beside = ({ camera: _camera, ...still }: Snapshot): Snapshot => ({ ...still, staging: BESIDE });
  return { ...project, story: { ...project.story, snapshots: snapshots.map((still, index) => (index === snapshots.length - 1 ? beside(still) : still)) } };
}

const lastStill = (project: Project): Snapshot => project.story.snapshots.at(-1) ?? expect.fail('no picture');
const seen = (project: Project, snapshot: Snapshot): RegionStill => ({ snapshot, states: snapshot.states, world: resolveWorldStates(project.story.elements, snapshot.states) });

function atTheEnd(project: Project): string {
  const hold = resolveTimeline(project).segments.filter(({ kind }) => kind === 'hold').at(-1) ?? expect.fail('no hold');
  return renderToStaticMarkup(createElement(Stage, { project, timeSeconds: hold.startSeconds + hold.durationSeconds / 2 }));
}

beforeAll(async () => {
  await Promise.all([loadOutlines('western-europe'), loadOutlines('western-europe', 'fine')]);
});

describe('a map beside a speaker', () => {
  it('draws its land and its countries', () => {
    const html = atTheEnd(withSpeaker(FLAT));
    const { land, regions } = outlinesOf('western-europe')!;
    expect(html).toContain('width:1152px');
    expect(html).toContain(land);
    expect(html).toContain(regions.FR);
  });

  it('fills the viewport when it is tipped back, not the whole output', () => {
    const viewBox = (width: number): string => `viewBox="0 0 ${width * PATH_UNITS} ${1080 * PATH_UNITS}"`;
    const html = atTheEnd(withSpeaker(TILTED));
    expect(html).toContain(viewBox(1152));
    expect(html).not.toContain(viewBox(1920));
    expect(atTheEnd(TILTED)).toContain(viewBox(1920));
  });

  it.each([['flat', FLAT], ['tipped back', TILTED]])('is as close as without the speaker, so no name and no flag changes: %s', (_name, whole) => {
    const narrow = withSpeaker(whole);
    const [before, after] = [seen(whole, lastStill(whole)), seen(narrow, lastStill(narrow))];
    expect(viewOf(narrow, after.snapshot).camera.width).toBe(1152);
    expect(stillZoom(narrow, after, 'europe')).toBeCloseTo(stillZoom(whole, before, 'europe')!, 9);
    expect(goesClose(narrow, [after])).toBe(goesClose(whole, [before]));

    const region = whole.story.elements.find(({ id }) => id === 'europe-fr')!;
    const zoom = stillZoom(whole, before, 'europe')!;
    const fits = (project: Project, still: RegionStill) => labelsFitNow(project, [still], { regionId: region.id, mapId: 'europe', zoom, box: still.world[region.id], labelId: 'europe-fr-name', label: still.world['europe-fr-name'] });
    expect(fits(narrow, after)).toBe(fits(whole, before));
    const flag = (project: Project, still: RegionStill) => flagNow(project, [still], region, { box: still.world[region.id], camera: viewOf(project, still.snapshot).camera });
    expect(flag(narrow, after)).toEqual(flag(whole, before));
  });
});
