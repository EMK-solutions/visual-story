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
const zoomTo = (id: string) => ({ verb: 'zoom', into: id, raise: 'none', line: 'Closer.' });
const takeOut = (id: string, into = 'header') => ({ verb: 'decompose', from: 'europe', keep: [id], into, line: 'On its own.' });
const putBack = { verb: 'recompose', into: 'europe', line: 'Back.' };

/** How much of the ink is white at every sixtieth of a second of a move, with how far the middle of the name is from that of the region, in halves of the region. */
function whiteIn(project: Project, regionId: string, move: number): Array<{ out: number; fits: number; isWhite: boolean }> {
  const segment = resolveTimeline(project).segments.filter((each) => each.kind === 'transition')[move]!;
  const { fromSnapshotId, toSnapshotId, startSeconds, durationSeconds } = segment as Extract<typeof segment, { kind: 'transition' }>;
  const stills = [fromSnapshotId, toSnapshotId].map((id): RegionStill => {
    const snapshot = project.story.snapshots.find((each) => each.id === id)!;
    return { snapshot, states: snapshot.states, world: resolveWorldStates(project.story.elements, snapshot.states) };
  });
  const steps = Math.round(durationSeconds * 60);
  return Array.from({ length: steps + 1 }, (_, step) => {
    const { elements, camera } = stateAt(project, startSeconds + Math.min(step / 60, durationSeconds - 1e-6));
    const now = Object.fromEntries(elements.map((each) => [each.elementId, each]));
    const fits = labelsFitNow(project, stills, { regionId, mapId: 'europe', zoom: now.europe!.width / camera.width, box: now[regionId], labelId: `${regionId}-name`, label: now[`${regionId}-name`] })!;
    const [region, name] = [now[regionId]!, now[`${regionId}-name`]!];
    const out = Math.max(Math.abs(2 * (name.x - region.x) + name.width - region.width) / region.width, Math.abs(2 * (name.y - region.y) + name.height - region.height) / region.height);
    return { out, fits, isWhite: regionInk(project, regionId, 1, fits)!.color === '#ffffff' };
  });
}

const largestStep = (moments: Array<{ fits: number }>): number => Math.max(...moments.slice(1).map(({ fits }, index) => Math.abs(fits - moments[index]!.fits)));

const light = (id: string) => ({ verb: 'highlight', on: [id], line: 'Lit.' });

describe('the ink of a name on a light stage when its country leaves the map', () => {
  it.each([
    ['France into a corner', 'FR', light('europe-fr'), 'corner'],
    ['Switzerland into a corner after a zoom', 'CH', zoomTo('europe-ch'), 'corner'],
    ['Luxembourg into a corner after a zoom', 'LU', zoomTo('europe-lu'), 'corner'],
    ['Luxembourg into the header after a zoom', 'LU', zoomTo('europe-lu'), 'header'],
  ])('is white on the land, dark off it, and changes without a jump on both ways: %s', (_, code, first, into) => {
    const id = `europe-${code.toLowerCase()}`;
    const away = story(code, [first, takeOut(id, into), putBack]);
    const [there, back] = [whiteIn(away, id, 1), whiteIn(away, id, 2)];
    expect(there[0]).toMatchObject({ fits: 1, isWhite: true });
    expect(there.at(-1)).toMatchObject({ fits: 0, isWhite: false });
    expect(back[0]!.fits).toBe(0);
    expect(back.at(-1)!.fits).toBeCloseTo(1);
    for (const { out, fits } of [...there, ...back]) if (out > 1) expect(fits).toBe(0);
    expect(Math.max(largestStep(there), largestStep(back))).toBeLessThan(0.2);
  });

  it('stays white as long as the name lies on the country', () => {
    const there = whiteIn(story('FR', [light('europe-fr'), takeOut('europe-fr', 'corner')]), 'europe-fr', 1);
    for (const { out, fits } of there) if (out < 0.3) expect(fits).toBe(1);
  });

  it('stays white when the name stays on the country', () => {
    const header = story('DE', [light('europe-de'), takeOut('europe-de')]);
    expect(whiteIn(header, 'europe-de', 1).every(({ fits }) => fits === 1)).toBe(true);
  });
});
