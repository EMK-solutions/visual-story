import { describe, expect, it } from 'vitest';
import { CORNERS, CORNER_REGION, agentScriptSchema, boxWithLabels, crowdedSnapshots, getMap, isInCorner, projectOutlines, resolveTimeline, stateAt, textFont } from '../index';
import type { ElementState } from '../types';
import type { Box } from '../verbs/arrange';
import type { ScriptElement } from '../verbs/cards';
import type { InlineMapRegion } from '../verbs/map-elements';
import type { Corner } from '../verbs/map-layout';
import type { VerbStep } from '../verbs/script';
import { light, mapStory } from './map-helpers';
import { midX, midY, noOverlap, type Compiled } from './place-helpers';

type Decompose = Extract<VerbStep, { verb: 'decompose' }>;
const toCorner = (code: string, rest: Partial<Decompose> = {}): VerbStep => ({ verb: 'decompose', from: 'europe', keep: [`europe-${code}`], into: 'corner', line: 'In detail.', ...rest });
const zoomTo = (code: string): VerbStep => ({ verb: 'zoom', into: `europe-${code}`, others: 'fade', line: 'Closer.' });
const onMap: VerbStep = { verb: 'recompose', into: 'europe', line: 'On the map again.' };
const FIGURES: ScriptElement[] = [
  { id: 'revenue', content: { kind: 'stat', value: 368, label: 'Revenue, M EUR' } },
  { id: 'margin', content: { kind: 'stat', value: 19.6, label: 'Margin', suffix: ' %', decimals: 1 } },
  { id: 'growth', content: { kind: 'stat', value: 3.2, label: 'Growth', suffix: ' %', decimals: 1 } },
  { id: 'title', content: { kind: 'text', text: 'The year in numbers' } },
];
const STATS = ['revenue', 'margin', 'growth'];
const story = (code: string, steps: VerbStep[], region: Partial<InlineMapRegion> = {}): Compiled => mapStory(steps, [{ code: code.toUpperCase(), ...region }, ...['DE', 'CH'].filter((each) => each !== code.toUpperCase())], FIGURES);

const FRAME = { x: 0, y: 0, width: 1920, height: 1080 };
/** From the edges of the frame to the box: left, right, top, bottom. */
const margins = ({ x, y, width, height }: Box) => ({ left: x, right: 1920 - x - width, top: y, bottom: 1080 - y - height });

function expectInCorner(boxes: Array<ElementState | undefined>, corner: Corner): void {
  for (const box of boxes) {
    const { left, right, top, bottom } = margins(box!);
    expect(Math.min(left, right, top, bottom)).toBeGreaterThanOrEqual(40);
    expect(corner.endsWith('right') ? left : right).toBeGreaterThanOrEqual(960);
    expect(corner.startsWith('top') ? bottom : top).toBeGreaterThanOrEqual(810);
  }
}

describe('a country in a corner', () => {
  it.each(CORNERS.flatMap((corner) => ['fr', 'lu', 'gb', 'it'].map((code) => [corner, code] as const)))('%s: %s stands there with its name beside it', (at, code) => {
    const { world, snapshots, project, visible } = story(code, [light(`europe-${code}`), toCorner(code, { at })]);
    const [country, name] = [world(-1)[`europe-${code}`]!, world(-1)[`europe-${code}-name`]!];
    expectInCorner([country, name], at);
    expect(Math.max(country.width - CORNER_REGION.width, country.height - CORNER_REGION.height)).toBeCloseTo(0);
    expect(at.endsWith('right') ? country.x - name.x - name.width : name.x - country.x - country.width).toBeCloseTo(CORNER_REGION.nameGap);
    expect(midY(name)).toBeCloseTo(midY(country));
    const { content } = project.story.elements.find(({ id }) => id === `europe-${code}-name`)!;
    expect(textFont(name.height, content.kind === 'text' ? content.lines : undefined)).toBeCloseTo(40, 0);
    expect(snapshots.at(-1)!.camera).toEqual(FRAME);
    expect(visible(-1)).toEqual([`europe-${code}`, `europe-${code}-name`]);
    expect(snapshots.at(-1)!.states[`europe-${code}`]).toMatchObject({ highlight: 1, opacity: 1, detached: true });
    expect(isInCorner(project.story.elements, snapshots.at(-1)!.states, `europe-${code}`)).toBe(true);
  });

  it('is the top-left one when no other is named, and follows `nameSize`', () => {
    const fonts = (['small', 'normal', 'large'] as const).map((nameSize) => {
      const { world } = story('fr', [toCorner('fr')], { nameSize });
      expectInCorner([world(-1)['europe-fr'], world(-1)['europe-fr-name']], 'top-left');
      return textFont(world(-1)['europe-fr-name']!.height);
    });
    expect(fonts).toEqual([28, 40, 52].map((font) => expect.closeTo(font, 0)));
  });

  it('shows its name also when the map did not, and no figure', () => {
    const { world, snapshots } = story('fr', [light('europe-fr', { label: 'figure' }), toCorner('fr'), { verb: 'place', picture: { body: { layout: 'row', items: ['margin'] } }, stay: ['europe-fr'], lines: ['The margin.'] }], { figure: '368' });
    expect([-2, -1].map((index) => [world(index)['europe-fr-name']!.opacity, world(index)['europe-fr-figure']!.opacity])).toEqual([[1, 0], [1, 0]]);
    expect(story('fr', [light('europe-fr', { label: 'none' }), toCorner('fr')]).world(-1)['europe-fr-name']!.opacity).toBe(1);
    expect(snapshots.at(-1)!.states['europe-fr-name']).toEqual(snapshots.at(-2)!.states['europe-fr-name']);
  });
});

/** The elements at 61 moments of the move into a still, on the frame. */
function moments({ project }: Compiled, move: number): Array<Record<string, ElementState>> {
  const { startSeconds, durationSeconds } = resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition').at(move)!;
  return Array.from({ length: 61 }, (_, step) => {
    const { elements, camera } = stateAt(project, startSeconds + durationSeconds * Math.min(step / 60, 0.9999));
    const by = 1920 / camera.width;
    return Object.fromEntries(elements.map((each) => [each.elementId, { ...each, x: (each.x - camera.x) * by, y: (each.y - camera.y) * by, width: each.width * by, height: each.height * by }]));
  });
}

describe('the way to the corner', () => {
  it.each([
    ['from the whole map', 'fr', [light('europe-fr')]],
    ['from a zoom', 'ch', [zoomTo('ch')]],
    ['of a small country from a zoom', 'lu', [zoomTo('lu')]],
  ] as Array<[string, string, VerbStep[]]>)('is one even move inside the frame, %s', (_, code, steps) => {
    const compiled = story(code, [...steps, toCorner(code)]);
    const { box } = getMap('western-europe')!.regions.find((region) => region.code === code.toUpperCase())!;
    const way = moments(compiled, -1);
    for (const elements of way) {
      const country = elements[`europe-${code}`]!;
      expect((country.width * box.height) / (country.height * box.width)).toBeCloseTo(1, 6);
      expect(Math.min(...Object.values(margins(country)))).toBeGreaterThan(0);
      expect([country.opacity, country.highlight]).toEqual([expect.closeTo(1), expect.closeTo(1)]);
    }
    // Never back on its way: across, down and in size, the country and its name.
    for (const id of [`europe-${code}`, `europe-${code}-name`]) {
      for (const of of [midX, midY, (each: ElementState) => each.width]) {
        const values = way.map((elements) => of(elements[id]!));
        const direction = Math.sign(values.at(-1)! - values[0]!);
        values.slice(1).forEach((value, index) => expect((value - values[index]!) * direction, `${id} at ${index}`).toBeGreaterThan(-0.01));
      }
    }
    const half = way[30]!;
    for (const id of ['europe', 'europe-de', 'europe-ch'].filter((each) => each !== `europe-${code}`)) expect(half[id]!.opacity, id).toBeCloseTo(0);
  });

  it('leads to another corner and back to the map', () => {
    const compiled = story('fr', [light('europe-fr'), toCorner('fr'), toCorner('fr', { at: 'bottom-left' }), onMap]);
    expectInCorner([compiled.world(-2)['europe-fr'], compiled.world(-2)['europe-fr-name']], 'bottom-left');
    const shown = (index: number) => Object.fromEntries(Object.entries(compiled.world(index)).filter(([, { opacity }]) => opacity > 0.01));
    expect(shown(-1)).toEqual(shown(1));
  });
});

describe('a canton from inside its opened country', () => {
  const steps: VerbStep[] = [zoomTo('ch'), { verb: 'open', region: 'europe-ch', into: 'cantons', line: 'Its cantons.' }, light('cantons-be')];
  const inCorner = (at: Corner): VerbStep => ({ verb: 'decompose', from: 'cantons', keep: ['cantons-be'], into: 'corner', at, line: 'Bern.' });
  const inside = (more: VerbStep[]): Compiled => mapStory([...steps, ...more], ['CH', 'DE'], [{ id: 'cantons', content: { kind: 'map', map: 'ch/cantons', regions: ['BE', 'ZH', 'AI'] } }, ...FIGURES]);

  it.each(CORNERS)('stands in the corner of the whole frame, with no map left: %s', (at) => {
    const { world, visible, snapshots } = inside([inCorner(at)]);
    expectInCorner([world(-1)['cantons-be'], world(-1)['cantons-be-name']], at);
    expect(snapshots.at(-1)!.camera).toEqual(FRAME);
    expect(visible(-1)).toEqual(['cantons-be', 'cantons-be-name']);
  });

  it('keeps its proportions on the way, and goes back to its place', () => {
    const compiled = inside([inCorner('top-right'), { verb: 'recompose', into: 'cantons', line: 'Back.' }]);
    const { box } = getMap('ch/cantons')!.regions.find(({ code }) => code === 'BE')!;
    for (const move of [-2, -1]) {
      for (const { 'cantons-be': canton } of moments(compiled, move)) {
        expect((canton!.width * box.height) / (canton!.height * box.width)).toBeCloseTo(1, 5);
        expect(canton!.opacity).toBeCloseTo(1);
      }
    }
    const shown = (index: number) => Object.fromEntries(Object.entries(compiled.world(index)).filter(([, { opacity }]) => opacity > 0.01));
    expect(shown(-1)).toEqual(shown(3));
    expect(compiled.snapshots.at(-1)!.camera).toEqual(compiled.snapshots[3]!.camera);
  });
});

describe('numbers beside a country in a corner', () => {
  const place = (hasTitle: boolean): VerbStep => ({ verb: 'place', picture: { ...(hasTitle ? { title: { items: ['title'] } } : {}), body: { layout: 'row', items: STATS } }, stay: ['europe-fr'], counting: true, lines: ['Revenue.', 'Margin.', 'Growth.'] });
  const grow: VerbStep = { verb: 'grow', group: STATS, lines: ['Revenue.', 'Margin.', 'Growth.'] };
  const CASES: Array<[string, Corner, VerbStep]> = CORNERS.flatMap((corner): Array<[string, Corner, VerbStep]> => [['place', corner, place(false)], ['place with a title', corner, place(true)], ['grow', corner, grow]]);

  it.each(CASES)('keep clear of country and name with %s, %s', (_, at, step) => {
    const { world, snapshots, project } = story('fr', [light('europe-fr'), toCorner('fr', { at }), step]);
    const shown = Object.fromEntries(Object.entries(world(-1)).filter(([, { opacity }]) => opacity > 0.01));
    expect(Object.keys(shown)).toEqual(expect.arrayContaining([...STATS, 'europe-fr', 'europe-fr-name']));
    noOverlap(shown);
    for (const box of Object.values(shown)) expect(Math.min(...Object.values(margins(box)))).toBeGreaterThan(0);
    expect(crowdedSnapshots(project)).toEqual([]);
    const landed = world(2);
    for (let index = 3; index < snapshots.length; index += 1) for (const id of ['europe-fr', 'europe-fr-name']) expect(world(index)[id]).toEqual(landed[id]);
  });

  it('take room from the name too, not only from the country', () => {
    const { project, snapshots } = story('fr', [toCorner('fr')]);
    const { states } = snapshots.at(-1)!;
    const block = boxWithLabels(project.story.elements, states, 'europe-fr')!;
    expect(block.x).toBeCloseTo(states['europe-fr']!.x);
    expect(block.x + block.width).toBeGreaterThan(states['europe-fr']!.x + states['europe-fr']!.width + 100);
  });
});

describe('the country back on its map', () => {
  it.each([
    ['one country lit', [light('europe-fr')]],
    ['others lit too', [light('europe-de'), light('europe-fr', { others: 'dim' })]],
    ['close to it', [zoomTo('fr')]],
    ['close to it, with a changed look', [zoomTo('fr'), light('europe-de')]],
  ] as Array<[string, VerbStep[]]>)('shows the picture it left, after numbers without the map too: %s', (_, steps) => {
    for (const between of [[], [{ verb: 'place', picture: { body: { layout: 'row', items: STATS } }, stay: ['europe-fr'], reveal: 'together', lines: ['The numbers.'] } as VerbStep]]) {
      const { world, snapshots } = story('fr', [...steps, toCorner('fr'), ...between, onMap, light('europe-ch')]);
      const [left, back] = [steps.length, -2];
      const shown = (index: number) => Object.fromEntries(Object.entries(world(index)).filter(([, { opacity }]) => opacity > 0.01));
      expect(shown(back)).toEqual(shown(left));
      expect(snapshots.at(back)!.camera).toEqual(snapshots[left]!.camera);
    }
  });
});

describe('what a corner refuses', () => {
  it.each([
    ['two regions', toCorner('fr', { keep: ['europe-fr', 'europe-de'] }), '"into": "corner" takes one region of a map, and "keep" names 2'],
    ['a corner without `into`', toCorner('fr', { into: 'header', at: 'top-left' }), '"at" names the corner for "into": "corner"'],
  ])('%s', (_, step, message) => {
    expect(() => story('fr', [light('europe-fr'), step])).toThrow(message);
  });

  it('a part of something else than a map, and a region that does not show', () => {
    const card: ScriptElement = { id: 'card', content: { kind: 'card', title: 'A card', icon: 'lucide:box' } };
    expect(() => mapStory([{ verb: 'grow', group: ['card'], lines: ['A card.'] }, { verb: 'decompose', from: 'card', keep: ['title'], into: 'corner', line: 'Its title.' }], ['FR'], [card])).toThrow('is a text; only a region of a map can stand in a corner');
    expect(() => story('fr', [toCorner('fr'), toCorner('de')])).toThrow('"europe-de" is not showing');
  });

  it('an authoring model, whose schema does not know it', () => {
    const script = { id: 's', elements: [{ id: 'a', content: { kind: 'text', text: 'A' } }], start: { show: ['a'], line: 'A.' }, scenes: [{ title: 'S', steps: [toCorner('fr')] }] };
    expect(agentScriptSchema.safeParse(script).success).toBe(false);
  });
});

describe('the outlines of a country in a corner', () => {
  it('are the fine ones when it is drawn much larger than on the map', () => {
    expect(projectOutlines(story('lu', [toCorner('lu')]).project)).toEqual([{ mapId: 'western-europe', detail: 'fine' }]);
    expect(projectOutlines(story('fr', [toCorner('fr')]).project)).toEqual([{ mapId: 'western-europe', detail: 'coarse' }]);
  });
});
