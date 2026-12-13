import { compileScript, regionInk, resolveTimeline, resolveWorldStates, stateAt, type Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { labelsFitNow, type RegionStill } from '../map-view';

/** A country that leaves its map on a light stage, and comes back. Its name is white on the country and dark beside it. */
const story = (code: string, steps: object[]): Project =>
  compileScript({
    id: 'ink',
    theme: { palette: {}, background: '#ffffff' },
    elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [code] } }],
    start: { show: ['europe'], line: 'Europe.' },
    scenes: [{ title: 'One', steps }],
  });
const zoomTo = (id: string) => ({ verb: 'zoom', into: id, line: 'Closer.' });
const takeOut = (id: string, into = 'header') => ({ verb: 'decompose', from: 'europe', keep: [id], into, line: 'On its own.' });
const putBack = { verb: 'recompose', into: 'europe', line: 'Back.' };

/** How much of the ink is white at every sixtieth of a second of a move, with the way the region has come. */
function whiteIn(project: Project, regionId: string, move: number): Array<{ way: number; fits: number; isWhite: boolean }> {
  const segment = resolveTimeline(project).segments.filter((each) => each.kind === 'transition')[move]!;
  const { fromSnapshotId, toSnapshotId, startSeconds, durationSeconds } = segment as Extract<typeof segment, { kind: 'transition' }>;
  const stills = [fromSnapshotId, toSnapshotId].map((id): RegionStill => {
    const snapshot = project.story.snapshots.find((each) => each.id === id)!;
    return { snapshot, states: snapshot.states, world: resolveWorldStates(project.story.elements, snapshot.states) };
  });
  const [from, to] = [stills[0]!.world[regionId]!, stills[1]!.world[regionId]!];
  const steps = Math.round(durationSeconds * 60);
  return Array.from({ length: steps + 1 }, (_, step) => {
    const { elements, camera } = stateAt(project, startSeconds + Math.min(step / 60, durationSeconds - 1e-6));
    const now = Object.fromEntries(elements.map((each) => [each.elementId, each]));
    const fits = labelsFitNow(project, stills, { regionId, mapId: 'europe', zoom: now.europe!.width / camera.width, box: now[regionId] })!;
    return { way: (now[regionId]!.x - from.x) / (to.x - from.x), fits, isWhite: regionInk(project, regionId, 1, fits)!.color === '#ffffff' };
  });
}

const largestStep = (moments: Array<{ fits: number }>): number => Math.max(...moments.slice(1).map(({ fits }, index) => Math.abs(fits - moments[index]!.fits)));

describe('the ink of a name on a light stage when its country leaves the map', () => {
  const away = story('LU', [zoomTo('europe-lu'), takeOut('europe-lu'), putBack]);

  it('goes from white to dark in the first quarter of the way, without a jump', () => {
    const moments = whiteIn(away, 'europe-lu', 1);
    expect(moments[0]).toMatchObject({ fits: 1, isWhite: true });
    for (const { way, fits } of moments) if (way > 0.26) expect(fits).toBe(0);
    expect(largestStep(moments)).toBeLessThan(0.15);
  });

  it('goes back to white in the last quarter', () => {
    const moments = whiteIn(away, 'europe-lu', 2);
    for (const { way, fits } of moments) if (way < 0.74) expect(fits).toBe(0);
    expect(moments.at(-1)!.fits).toBeCloseTo(1);
    expect(largestStep(moments)).toBeLessThan(0.15);
  });

  it('stays white when the name stays on the country', () => {
    const header = story('DE', [{ verb: 'highlight', on: ['europe-de'], line: 'Germany.' }, takeOut('europe-de')]);
    expect(whiteIn(header, 'europe-de', 1).every(({ fits }) => fits === 1)).toBe(true);
  });
});
