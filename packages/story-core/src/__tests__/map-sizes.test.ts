import { describe, expect, it } from 'vitest';
import { DEMO_FRAME, getMap, isCloseUp, mapZoom, resolveWorldStates, textFont, withMapSizes } from '../index';
import type { NameSize } from '../types';
import type { InlineMapRegion } from '../verbs/map-elements';
import type { VerbStep } from '../verbs/script';
import { light, mapStory } from './map-helpers';
import { midX, midY, type Compiled } from './place-helpers';

type Zoom = Extract<VerbStep, { verb: 'zoom' }>;
const into = (id: string, rest: Partial<Zoom> = {}): VerbStep => ({ verb: 'zoom', into: `europe-${id}`, line: 'Closer.', ...rest });

/** Type of a label on the frame, as the camera of that still sees it. */
function fontOn(story: Compiled, index: number, id: string): number {
  const content = story.project.story.elements.find((each) => each.id === id)!.content;
  const height = story.world(index)[id]!.height * (1920 / story.snapshots.at(index)!.camera!.width);
  return textFont(height, content.kind === 'text' ? content.lines : undefined);
}
const named = (region: InlineMapRegion, rest: Partial<Zoom> = {}) => {
  const code = region.code.toLowerCase();
  const story = mapStory([light(`europe-${code}`, { label: region.figure ? 'figure' : 'name' }), into(code, rest)], [region]);
  return { story, country: story.world(-1)[`europe-${code}`]!, name: story.world(-1)[`europe-${code}-name`]!, fonts: [-2, -1].map((index) => Math.round(fontOn(story, index, `europe-${code}-name`))) };
};

describe('the names of countries when the camera is close', () => {
  it('have a size that reads, chosen for the land as it is drawn', () => {
    expect(named({ code: 'CH' }).fonts).toEqual([22, 40]);
    expect(named({ code: 'DK' }).fonts).toEqual([18, 40]);
    // Closer than the whole map by 1.3 times only, and still the country that is talked about.
    expect(named({ code: 'FR' }).fonts).toEqual([28, 40]);
    expect(named({ code: 'LU' }).fonts).toEqual([18, 23]);
  });

  it('follow `nameSize`, larger or smaller', () => {
    const close = (nameSize: NameSize): number => named({ code: 'CH', nameSize }).fonts[1]!;
    expect([close('small'), close('normal'), close('large')]).toEqual([28, 40, 52]);
    expect(named({ code: 'LU', nameSize: 'large' }).fonts).toEqual([22, 30]);
  });

  it('have the close size for every country the camera goes into, or what fits on its land', () => {
    const sizes = getMap('western-europe')!.regions.map(({ code }) => [code, named({ code }).fonts[1]]);
    expect(Object.fromEntries(sizes)).toEqual({ PT: 32, ES: 40, FR: 40, IE: 40, GB: 25, BE: 40, NL: 40, LU: 23, DE: 40, CH: 40, AT: 40, IT: 32, DK: 40 });
    expect(named({ code: 'FR' }, { fill: 0.45 }).fonts[1]).toBe(40);
  });

  it('follow the distance alone when only the camera moves, and for the neighbours', () => {
    const { story, fonts } = named({ code: 'FR' }, { others: 'keep' });
    expect(fonts).toEqual([28, 28]);
    expect(isCloseUp(story.world(-1)['europe-fr'], story.world(-1).europe, 1.3)).toBe(false);
    const both = mapStory([into('fr')], ['FR', 'DE']);
    expect(Math.round(fontOn(both, -1, 'europe-de-name'))).toBe(28);
  });

  it('stay centred on the country', () => {
    const { story, country, name } = named({ code: 'CH' });
    const before = story.world(-2);
    expect(midX(name) - country.x).toBeCloseTo(midX(before['europe-ch-name']) - before['europe-ch']!.x);
    expect(midY(name) - country.y).toBeCloseTo(midY(before['europe-ch-name']) - before['europe-ch']!.y);
  });

  it('come onto Luxembourg only at its closest, and stand below it else', () => {
    const { country, name } = named({ code: 'LU' });
    expect(midX(name)).toBeGreaterThan(country.x);
    expect(midX(name)).toBeLessThan(country.x + country.width);
    expect(midY(name)).toBeGreaterThan(country.y);
    expect(midY(name)).toBeLessThan(country.y + country.height);
    const further = named({ code: 'LU' }, { fill: 0.15 });
    expect(further.name.y).toBeGreaterThan(further.country.y + further.country.height);
  });

  it('keep the ratio to their figure', () => {
    const { story } = named({ code: 'CH', figure: '41' });
    const [name, figure] = [story.world(-1)['europe-ch-name']!, story.world(-1)['europe-ch-figure']!];
    expect(figure.height / name.height).toBeCloseTo(70 / 54);
    expect(figure.y).toBeLessThan(name.y + name.height);
    expect(figure.y).toBeGreaterThan(name.y);
  });

  it('wait in that size too, a little below their place', () => {
    const { snapshots, world } = mapStory([into('ch', { label: 'none' }), light('europe-ch')], ['CH']);
    const [waiting, shown] = [world(-2)['europe-ch-name']!, world(-1)['europe-ch-name']!];
    expect([waiting.opacity, shown.opacity]).toEqual([0, 1]);
    expect(waiting.height).toBeCloseTo(shown.height);
    expect(waiting.y - shown.y).toBeCloseTo(shown.height * 0.35);
    expect(snapshots.at(-2)!.camera).toEqual(snapshots.at(-1)!.camera);
  });

  it('say that the camera is close only of a country in its place on a large map', () => {
    const marked = (steps: VerbStep[]): Array<boolean | undefined> => mapStory(steps, ['FR', 'ES']).snapshots.map(({ states }) => states['europe-fr']?.closeUp);
    // Another country is lit while the camera stays: France is still the one that is close.
    expect(marked([into('fr'), light('europe-es')])).toEqual([undefined, undefined, true]);
    const gone = marked([into('fr'), light('europe-es'), light('europe-fr', { others: 'dim' }), { verb: 'decompose', from: 'europe', keep: ['europe-fr'], into: 'header', line: 'France.' }]);
    expect(gone).toEqual([undefined, undefined, true, true, undefined]);
    const small = marked([into('fr'), { verb: 'place', picture: { body: { layout: 'center', items: ['europe'] } }, lines: ['The whole map, smaller.'] } as VerbStep]);
    expect(small.at(-1)).toBeUndefined();
  });

  it('are left alone on a country that has left its map, and a second run changes nothing', () => {
    const story = mapStory([light('europe-de'), { verb: 'focus', on: 'europe-de', as: 'center', line: 'Germany.' }], ['DE', 'CH']);
    const { elements } = story.project.story;
    const { states } = story.snapshots.at(-1)!;
    const closer = { x: 900, y: 500, width: 480, height: 270 };
    const sized = withMapSizes(elements, states, new Set(), closer, DEMO_FRAME);
    expect(sized['europe-de-name']).toEqual(states['europe-de-name']);
    expect(withMapSizes(elements, sized, new Set(), closer, DEMO_FRAME)).toEqual(sized);
    const quiet = mapStory([], ['CH']).snapshots[0]!.states;
    expect(withMapSizes(elements, quiet, new Set(), closer, DEMO_FRAME)['europe-ch-name']).not.toEqual(quiet['europe-ch-name']);
    expect(mapZoom(resolveWorldStates(elements, quiet).europe!, closer)).toBe(4);
  });
});
