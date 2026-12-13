import { describe, expect, it } from 'vitest';
import { crowdedSnapshots, getMap, projectDuration, regionLabelsFit, resolveTimeline, stateAt, textFont } from '../index';
import type { InlineMapMarker } from '../verbs/map-elements';
import type { VerbStep } from '../verbs/script';
import { freePlace } from '../verbs/name-place';
import { mark, officeStory } from './map-helpers';
import { midX, midY } from './place-helpers';

const CAPITALS: Record<string, [name: string, lon: number, lat: number]> = {
  PT: ['Lisbon', -9.1393, 38.7223],
  ES: ['Madrid', -3.7038, 40.4168],
  FR: ['Paris', 2.3522, 48.8566],
  IE: ['Dublin', -6.2603, 53.3498],
  GB: ['London', -0.1276, 51.5072],
  BE: ['Brussels', 4.3517, 50.8503],
  NL: ['Amsterdam', 4.9041, 52.3676],
  LU: ['Luxembourg', 6.1319, 49.6116],
  DE: ['Berlin', 13.405, 52.52],
  CH: ['Bern', 7.4474, 46.948],
  AT: ['Vienna', 16.3738, 48.2082],
  IT: ['Rome', 12.4964, 41.9028],
  DK: ['Copenhagen', 12.5683, 55.6761],
};
const capitalOf = (code: string): InlineMapMarker => {
  const [name, lon, lat] = CAPITALS[code]!;
  return { name, lon, lat, country: code };
};

/** The still after a zoom into a country, with its capital on the map or without. */
function close(code: string, markers: InlineMapMarker[], region: object = {}) {
  const id = `europe-${code.toLowerCase()}`;
  const steps: VerbStep[] = [...(markers.length > 0 ? [mark('europe')] : []), { verb: 'zoom', into: id, line: 'Closer.' }];
  const story = officeStory(steps, [{ code, ...region }], markers);
  const { camera } = story.snapshots.at(-1)!;
  const world = story.world(-1);
  const name = world[`${id}-name`]!;
  return { story, world, name, country: world[id]!, scale: 1920 / camera!.width, isFree: crowdedSnapshots(story.project).length === 0 };
}

describe('the name of a country the camera goes into', () => {
  it.each(Object.keys(CAPITALS))('stands clear of the capital of %s, on the land', (code) => {
    const { isFree, name, country, scale } = close(code, [capitalOf(code)]);
    expect(isFree).toBe(true);
    const region = getMap('western-europe')!.regions.find((each) => each.code === code)!;
    const strip = Math.floor(((midY(name) - country.y) / country.height) * region.land!.length);
    const [left, right] = region.land![strip]!;
    const along = ((midX(name) - country.x) / country.width) * 1000;
    expect(along).toBeGreaterThan(left);
    expect(along).toBeLessThan(right);
    expect(name.height * scale).toBeGreaterThan(18 / 0.52 - 0.5);
  });

  it('keeps its place exactly where nothing is in the way', () => {
    const moved = Object.keys(CAPITALS).filter((code) => {
      const [alone, beside] = [close(code, []).name, close(code, [capitalOf(code)]).name];
      return JSON.stringify(alone) !== JSON.stringify(beside);
    });
    expect(moved).toEqual(['ES', 'NL']);
  });

  it('goes down below Madrid and keeps its size', () => {
    const [alone, beside] = [close('ES', []), close('ES', [capitalOf('ES')])];
    expect(midX(beside.name)).toBeCloseTo(midX(alone.name));
    expect(beside.name.height).toBeCloseTo(alone.name.height);
    expect((midY(beside.name) - midY(alone.name)) * beside.scale).toBeGreaterThan(30);
    expect((midY(beside.name) - midY(alone.name)) * beside.scale).toBeLessThan(60);
  });

  it('does not touch the name or the dot of the marker while it appears on the way in', () => {
    const { project } = close('ES', [capitalOf('ES')]).story;
    const move = resolveTimeline(project).segments.filter(({ kind }) => kind !== 'hold').at(-1)!;
    expect(move.startSeconds + move.durationSeconds).toBeLessThan(projectDuration(project));
    for (let step = 0; step <= 20; step += 1) {
      const { elements, camera } = stateAt(project, move.startSeconds + (move.durationSeconds * step) / 20);
      const box = (id: string) => elements.find(({ elementId }) => elementId === id)!;
      const [name, city] = [box('europe-es-name'), box('europe-madrid-name')];
      if (name.opacity < 0.5) continue;
      const letters = (each: typeof name) => ({ top: each.y + 0.2 * each.height, bottom: each.y + 0.8 * each.height });
      expect(letters(name).top, `step ${step} of 20, zoom ${1920 / camera.width}`).toBeGreaterThan(letters(city).bottom);
    }
  });

  it('is smaller when no free place is large enough', () => {
    const { isFree, name, scale } = close('NL', [capitalOf('NL')], { nameSize: 'large' });
    expect(isFree).toBe(true);
    const font = textFont(name.height * scale);
    expect(font).toBeLessThan(52);
    expect(font).toBeGreaterThan(28);
  });

  it('takes its figure along', () => {
    const { isFree, world, name } = close('ES', [capitalOf('ES')], { figure: '214' });
    const figure = world['europe-es-figure']!;
    expect(isFree).toBe(true);
    expect(midX(figure)).toBeCloseTo(midX(name));
    expect(figure.y).toBeGreaterThan(name.y);
  });

  it('makes room for a marker that waits, so it does not move when that appears', () => {
    const zoomed: VerbStep = { verb: 'zoom', into: 'europe-es', line: 'Closer.' };
    const { world } = officeStory([zoomed, mark('europe-madrid')], ['ES'], [capitalOf('ES')]);
    expect(world(-1)['europe-es-name']).toEqual(world(-2)['europe-es-name']);
  });

  it('is not moved by markers of other countries', () => {
    const [alone, beside] = [close('ES', []), close('ES', [{ ...capitalOf('ES'), country: 'AD' }])];
    expect(beside.name).toEqual(alone.name);
  });

  it('stays where it is when nothing is free, and the lint says so', () => {
    const crowd = Array.from({ length: 9 }, (_, index) => ({ name: `Office number ${index}`, lon: 5.85 + (index % 3) * 0.2, lat: 49.55 + Math.floor(index / 3) * 0.2, country: 'LU' }));
    const [alone, beside] = [close('LU', []), close('LU', crowd)];
    expect(beside.name).toEqual(alone.name);
    expect(crowdedSnapshots(beside.story.project).some((issue) => issue.includes('"Luxembourg" and'))).toBe(true);
  });

  it('counts as on its land, so it is white on a light stage', () => {
    const { project } = close('NL', [capitalOf('NL')], { nameSize: 'large' }).story;
    expect(regionLabelsFit(project, 'europe-nl', 4.7, true)).toBe(true);
  });
});

describe('freePlace', () => {
  const box = { x: 100, y: 200, width: 200, height: 100 };
  const line = { top: -5, bottom: 5, words: 40, box: 50 };
  const query = { from: { x: 200, y: 250 }, lines: [line], taken: [], gap: 5, box, land: Array.from({ length: 10 }, (): [number, number] => [0, 1000]) };

  it('is the usual place when that is free, and else the nearest one', () => {
    expect(freePlace(query)).toEqual({ x: 200, y: 250 });
    const { x, y } = freePlace({ ...query, taken: [{ x: 150, y: 245, width: 100, height: 4 }] })!;
    expect(x).toBe(200);
    expect(y - 250).toBeGreaterThanOrEqual(9);
    expect(y - 250).toBeLessThan(11);
  });

  it('is beside what reaches from top to bottom', () => {
    const { x, y } = freePlace({ ...query, taken: [{ x: 190, y: 200, width: 30, height: 100 }] })!;
    expect([x, y]).toEqual([160, 250]);
  });

  it('keeps the words on the land, also where it is narrow', () => {
    const land = query.land.map((strip, index): [number, number] => (index < 5 ? strip : [0, 100]));
    const { x, y } = freePlace({ ...query, land })!;
    expect(y + 5).toBeLessThanOrEqual(250);
    expect(x).toBe(200);
    expect(freePlace({ ...query, land: query.land.map(() => [0, 100]) })).toBeUndefined();
  });

  it('is none when everything is taken', () => {
    expect(freePlace({ ...query, taken: [box] })).toBeUndefined();
  });
});
