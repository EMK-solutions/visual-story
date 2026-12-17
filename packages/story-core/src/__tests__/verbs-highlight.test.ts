import { describe, expect, it } from 'vitest';
import { agentScriptSchema, resolveTimeline, stateAt } from '../index';
import { resolveWorldStates } from '../nesting';
import { mapElements } from '../verbs/map-elements';
import { parseScript, type VerbStep } from '../verbs/script';
import { OFFICES, OFFICE_IDS, europe, light, litOn, mapStory, mark, officeStory } from './map-helpers';
import { compile, midX, midY } from './place-helpers';

type Story = ReturnType<typeof mapStory>;
const opacity = (story: Story, index: number, id: string) => story.snapshots.at(index)?.states[`europe-${id}`]?.opacity;
const namesOn = (story: Story, index: number) => ['fr', 'de', 'es'].map((code) => opacity(story, index, `${code}-name`));
const dimOn = (story: Story, index: number) => story.snapshots.at(index)?.states.europe?.dim;

describe('highlight', () => {
  it('adds up: regions lit before stay lit, with their names', () => {
    const story = mapStory([light('europe-fr'), light('europe-de'), light('europe-es')]);
    expect([0, 1, 2, 3].map((index) => litOn(story, index))).toEqual([
      { fr: 0, de: 0, es: 0 },
      { fr: 1, de: 0, es: 0 },
      { fr: 1, de: 1, es: 0 },
      { fr: 1, de: 1, es: 1 },
    ]);
    expect([0, 1, 2, 3].map((index) => namesOn(story, index))).toEqual([[0, 0, 0], [1, 0, 0], [1, 1, 0], [1, 1, 1]]);
  });

  it('moves neither the map, nor its regions, nor the camera, and needs no timing windows', () => {
    const story = mapStory([light(['europe-fr', 'europe-de']), light('europe-es', { others: 'dim' })]);
    const boxes = (index: number) => {
      const world = resolveWorldStates(story.project.story.elements, story.snapshots.at(index)!.states);
      return ['europe', 'europe-fr', 'europe-de', 'europe-es'].map((id) => [world[id]?.x, world[id]?.y, world[id]?.width, world[id]?.height]);
    };
    expect(boxes(1)).toEqual(boxes(0));
    expect(boxes(2)).toEqual(boxes(0));
    expect(new Set(story.snapshots.map(({ camera }) => JSON.stringify(camera))).size).toBe(1);
    expect(story.transitions.map(({ timing, durationSeconds, ease }) => ({ timing, durationSeconds, ease }))).toEqual([
      { timing: undefined, durationSeconds: 1, ease: 'settle' },
      { timing: undefined, durationSeconds: 1, ease: 'settle' },
    ]);
  });

  it('with `dim`, lets the others step back, dims the map and leaves quiet regions quiet', () => {
    const story = mapStory([light(['europe-fr', 'europe-de']), light('europe-de', { others: 'dim' })]);
    expect(litOn(story, -1)).toEqual({ fr: 0.35, de: 1, es: 0 });
    expect(namesOn(story, -1)).toEqual([0.5, 1, 0]);
    expect(dimOn(story, -1)).toBe(0.55);
  });

  it('passes the focus on: the region that was stepped back is at full strength again', () => {
    const story = mapStory([light(['europe-fr', 'europe-de']), light('europe-de', { others: 'dim' }), light('europe-fr', { others: 'dim', label: 'none' })]);
    expect(litOn(story, -1)).toEqual({ fr: 1, de: 0.35, es: 0 });
    expect(namesOn(story, -1)).toEqual([1, 0.5, 0]);
  });

  it('with `keep` after `dim`, brings everything back', () => {
    const story = mapStory([light(['europe-fr', 'europe-de']), light('europe-de', { others: 'dim' }), light('europe-es')]);
    expect(litOn(story, -1)).toEqual({ fr: 1, de: 1, es: 1 });
    expect(namesOn(story, -1)).toEqual([1, 1, 1]);
    expect(dimOn(story, -1)).toBe(0);
  });

  it('takes the map for all its regions', () => {
    const story = mapStory([light('europe', { label: 'none' })]);
    expect(litOn(story, -1)).toEqual({ fr: 1, de: 1, es: 1 });
    expect(namesOn(story, -1)).toEqual([0, 0, 0]);
    expect(story.snapshots.at(-1)?.title).toBe('Western Europe');
  });

  it('shows no label, the name, or the name and the figure', () => {
    const shown = (label: 'none' | 'name' | 'figure') => {
      const story = mapStory([light('europe-de', { label })]);
      return [opacity(story, -1, 'de-name'), opacity(story, -1, 'de-figure')];
    };
    expect(shown('none')).toEqual([0, 0]);
    expect(shown('name')).toEqual([1, 0]);
    expect(shown('figure')).toEqual([1, 1]);
  });

  it('hides the figure of a region that steps back until a step asks for it again', () => {
    const story = mapStory([light('europe-de', { label: 'figure' }), light('europe-fr', { others: 'dim' }), light('europe-es'), light('europe-de', { label: 'figure' })]);
    expect([1, 2, 3, 4].map((index) => opacity(story, index, 'de-figure'))).toEqual([1, 0, 0, 1]);
  });
});

describe('highlight refuses', () => {
  const failing = (step: VerbStep, regions?: string[]) => () => mapStory([step], regions, [
    { id: 'title', content: { kind: 'text', text: 'Title' } },
    europe(['IT'], 'second'),
  ]);

  it('what is not a region or a map', () => {
    expect(failing(light('title'))).toThrow('"title" is a text, not a region of a map or a map');
    expect(failing(light('nowhere'))).toThrow('Unknown element "nowhere"');
    expect(failing(light(['europe-fr', 'europe-fr']))).toThrow('"highlight" names "europe-fr" twice');
  });

  it('regions of two maps', () => {
    expect(failing(light(['europe-fr', 'second-it']))).toThrow('"highlight" names regions of 2 maps ("europe", "second")');
  });

  it('a map that is not on screen, or has no regions', () => {
    expect(failing(light('second-it'))).toThrow('the map "second" is not on screen');
    expect(failing(light('europe'), [])).toThrow('the map "europe" has no regions');
  });

  it('a figure for a region without one', () => {
    expect(failing(light(['europe-de', 'europe-fr'], { label: 'figure' }))).toThrow('"europe-fr" has no figure to show');
  });

  it('a field it does not know, instead of ignoring it', () => {
    expect(failing({ ...light('europe-fr'), other: 'dim' } as unknown as VerbStep)).toThrow('Unrecognized key: "other"');
  });
});

describe('highlight in a script', () => {
  it('works on a map written as elements, and gives a region without a name no label', () => {
    const [map, region, name] = mapElements({ id: 'm', content: { kind: 'map', map: 'western-europe', regions: ['CH'] } });
    const bare = { ...region!, content: { kind: 'map-region' as const, region: 'western-europe/CH' } };
    expect(name?.id).toBe('m-ch-name');
    const { snapshots } = compile([map!, bare], [light('m-ch')], { show: ['m'], line: 'Here.' });
    expect(snapshots.at(-1)?.states['m-ch']?.highlight).toBe(1);
  });

  it('is not offered to an authoring model', () => {
    const script = { id: 'a', elements: [{ id: 't', content: { kind: 'text', text: 'T' } }], start: { show: ['t'], line: 'T.' }, scenes: [{ title: 'S', steps: [light('t')] }] };
    expect(() => parseScript(script)).not.toThrow();
    expect(agentScriptSchema.safeParse(script).success).toBe(false);
  });
});

describe('highlight for markers', () => {
  const ZURICH = 'europe-zurich';
  const all = mark('europe');
  const stateOf = (story: ReturnType<typeof officeStory>, index: number, id: string) => story.snapshots.at(index)!.states[id]!;

  it('makes the marker 1.6 times as large around its city, and its name does not move when the figure appears', () => {
    const story = officeStory([all, light(ZURICH, { label: 'figure' })]);
    const [before, after] = [story.world(1), story.world(2)];
    expect(after[ZURICH]!.width / before[ZURICH]!.width).toBeCloseTo(1.6);
    expect([midX(after[ZURICH]), midY(after[ZURICH])]).toEqual([expect.closeTo(midX(before[ZURICH]), 6), expect.closeTo(midY(before[ZURICH]), 6)]);
    expect(after[`${ZURICH}-name`]).toEqual(before[`${ZURICH}-name`]);
    expect([before, after].map((world) => world[`${ZURICH}-figure`]!.opacity)).toEqual([0, 1]);
    expect(stateOf(story, 2, ZURICH).highlight).toBe(1);
  });

  it('grows it in place: its middle is on the city at every moment', () => {
    const { project, world } = officeStory([all, light(ZURICH)]);
    const city = { x: midX(world(1)[ZURICH]), y: midY(world(1)[ZURICH]) };
    const move = resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition').at(-1)!;
    for (let part = 0; part <= 20; part += 1) {
      const box = stateAt(project, move.startSeconds + (move.durationSeconds * part) / 20).elements.find(({ elementId }) => elementId === ZURICH)!;
      expect(Math.hypot(box.x + box.width / 2 - city.x, box.y + box.height / 2 - city.y)).toBeLessThan(0.01);
    }
  });

  it('with `keep`, leaves the other markers as they are', () => {
    const story = officeStory([all, light(ZURICH, { label: 'figure' }), light('europe-madrid')]);
    expect(OFFICE_IDS.map((id) => [stateOf(story, 3, id).highlight, stateOf(story, 3, id).opacity])).toEqual([[1, 1], [0, 1], [1, 1], [0, 1], [0, 1]]);
    expect(stateOf(story, 3, `${ZURICH}-figure`).opacity).toBe(1);
  });

  it('with `dim`, lets them step back: normal size, half opacity with their names, no figure', () => {
    const story = officeStory([all, light(ZURICH, { label: 'figure' }), light('europe-madrid', { others: 'dim' })]);
    expect(OFFICE_IDS.map((id) => [stateOf(story, 3, id).highlight, stateOf(story, 3, id).opacity, stateOf(story, 3, `${id}-name`).opacity])).toEqual([[0, 0.5, 0.5], [0, 0.5, 0.5], [1, 1, 1], [0, 0.5, 0.5], [0, 0.5, 0.5]]);
    expect(stateOf(story, 3, `${ZURICH}-figure`).opacity).toBe(0);
    expect(stateOf(story, 3, 'europe').dim).toBe(0.55);
  });

  it('with `keep` after `dim`, brings them back; other steps leave them as they are', () => {
    const lyon = 'europe-lyon';
    const some = mark(OFFICE_IDS);
    const story = officeStory([some, light(ZURICH, { others: 'dim' }), mark(lyon), light(ZURICH)], [], [...OFFICES, { name: 'Lyon', lon: 4.84, lat: 45.76 }]);
    const seen = (index: number) => ['europe-madrid', 'europe-madrid-name', lyon].map((id) => stateOf(story, index, id).opacity);
    expect([2, 3, 4].map(seen)).toEqual([[0.5, 0.5, 0], [0.5, 0.5, 1], [1, 1, 1]]);
  });

  it('refuses a marker that waits, and a figure that a marker does not have', () => {
    expect(() => officeStory([light(ZURICH)])).toThrow('"highlight": the marker "europe-zurich" does not show yet; show it with "mark" first');
    expect(() => officeStory([all, light('europe-madrid', { label: 'figure' })])).toThrow('"highlight": "europe-madrid" has no figure to show');
  });

  it('takes regions and markers in one step; markers alone let lit regions step back, and the map means its regions', () => {
    const story = officeStory([all, light(['europe-ch', ZURICH]), light('europe-madrid', { others: 'dim' }), light('europe')], ['CH', 'ES']);
    expect(['europe-ch', ZURICH].map((id) => stateOf(story, 2, id).highlight)).toEqual([1, 1]);
    expect([stateOf(story, 3, 'europe-ch').highlight, stateOf(story, 3, 'europe-es').highlight]).toEqual([0.35, 0]);
    expect(['europe-ch', 'europe-es', ...OFFICE_IDS].map((id) => stateOf(story, 4, id).highlight)).toEqual([1, 1, 0, 0, 1, 0, 0]);
    expect(OFFICE_IDS.map((id) => stateOf(story, 4, id).opacity)).toEqual([1, 1, 1, 1, 1]);
  });
});
