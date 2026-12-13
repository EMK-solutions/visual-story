import { describe, expect, it } from 'vitest';
import { DEMO_FRAME, mapZoom, resolveWorldStates, textFont, withMapSizes } from '../index';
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
    // Closer than the whole map by 1.3 times only: as before.
    expect(named({ code: 'FR' }).fonts).toEqual([28, 28]);
    expect(named({ code: 'LU' }).fonts).toEqual([18, 18]);
  });

  it('follow `nameSize`, one step up or down', () => {
    const close = (nameSize: NameSize): number => named({ code: 'CH', nameSize }).fonts[1]!;
    expect([close('small'), close('normal'), close('large')]).toEqual([28, 40, 52]);
    expect(named({ code: 'LU', nameSize: 'large' }).fonts).toEqual([22, 22]);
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
