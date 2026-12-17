import { describe, expect, it } from 'vitest';
import { MAP_CLOSE, MAX_MAP_ZOOM, getMap, projectLonLat, resolveTimeline, stateAt } from '../index';
import type { ElementState } from '../types';
import { zoomBetween, type Box } from '../verbs/arrange';
import { overlaps } from '../verbs/free-space';
import type { InlineMapRegion } from '../verbs/map-elements';
import type { VerbStep } from '../verbs/script';
import { europe, light, mapStory, mark, OFFICES, officeStory } from './map-helpers';
import { compile, midX, midY, type Compiled } from './place-helpers';

type Zoom = Extract<VerbStep, { verb: 'zoom' }>;
const into = (id: string, rest: Partial<Zoom> = {}): VerbStep => ({ verb: 'zoom', into: `europe-${id}`, line: 'Closer.', ...rest });
const back: VerbStep = { verb: 'back', line: 'Back.' };
const CODES = getMap('western-europe')!.regions.map(({ code }) => code);
const FRAME: Box = { x: 0, y: 0, width: 1920, height: 1080 };

const cameraOf = (story: Compiled, index: number): Box => story.snapshots.at(index)!.camera!;
const shareOf = (story: Compiled, id: string, index: number): number => {
  const [box, camera] = [story.world(index)[id]!, cameraOf(story, index)];
  return Math.max(box.width / camera.width, box.height / camera.height);
};
const onFrame = (box: Box, camera: Box): Box => {
  const by = 1920 / camera.width;
  return { x: (box.x - camera.x) * by, y: (box.y - camera.y) * by, width: box.width * by, height: box.height * by };
};
const contains = (outer: Box, inner: Box): boolean =>
  inner.x >= outer.x - 1e-6 && inner.y >= outer.y - 1e-6 && inner.x + inner.width <= outer.x + outer.width + 1e-6 && inner.y + inner.height <= outer.y + outer.height + 1e-6;
const opacityOf = (story: Compiled, index: number) => (id: string): number | undefined => story.snapshots.at(index)!.states[`europe-${id}`]?.opacity;

describe('the view of a zoom into a region', () => {
  it('is the one the map index measured names for', () => {
    for (const { code, close } of getMap('western-europe')!.regions) expect(1920 / cameraOf(mapStory([into(code.toLowerCase())], CODES), -1).width, code).toBeCloseTo(close!.zoom, 0.5);
  });

  const zoomTo = (code: string, fill?: number): Compiled => mapStory([into(code.toLowerCase(), fill === undefined ? {} : { fill })], CODES);

  it('is half filled by every country but Luxembourg, where the map is 8 times as wide as the frame', () => {
    for (const code of CODES.filter((each) => each !== 'LU')) expect(shareOf(zoomTo(code), `europe-${code.toLowerCase()}`, -1), code).toBeCloseTo(0.5);
    const luxembourg = zoomTo('LU');
    expect(1920 / cameraOf(luxembourg, -1).width).toBeCloseTo(MAX_MAP_ZOOM);
    expect(shareOf(luxembourg, 'europe-lu', -1)).toBeGreaterThan(0.2);
  });

  it('follows `fill`, up to 8 times', () => {
    for (const code of ['DE', 'IE', 'AT']) {
      expect(shareOf(zoomTo(code, 0.3), `europe-${code.toLowerCase()}`, -1), code).toBeCloseTo(0.3);
      expect(shareOf(zoomTo(code, 1), `europe-${code.toLowerCase()}`, -1), code).toBeCloseTo(code === 'AT' ? (0.5 * MAX_MAP_ZOOM) / 4.53 : 1, 2);
    }
  });

  it('shows nothing beside the map, also for a country at its edge', () => {
    for (const code of CODES) expect(contains(FRAME, cameraOf(zoomTo(code), -1)), code).toBe(true);
  });

  it('holds the whole country at every moment of the move', () => {
    for (const code of ['CH', 'PT', 'GB']) {
      const { project } = zoomTo(code);
      const move = resolveTimeline(project).segments.find(({ kind }) => kind === 'transition')!;
      for (let step = 0; step <= 60; step += 1) {
        const { camera, elements } = stateAt(project, move.startSeconds + (move.durationSeconds * step) / 60);
        expect(contains(camera, elements.find(({ elementId }) => elementId === `europe-${code.toLowerCase()}`)!), `${code} ${step}`).toBe(true);
      }
    }
  });

  it('may be wider than the one it leaves: from Switzerland to France and back', () => {
    const story = mapStory([into('ch'), into('fr'), into('ch')], ['CH', 'FR']);
    expect([-3, -2, -1].map((index) => shareOf(story, index === -2 ? 'europe-fr' : 'europe-ch', index))).toEqual([0.5, 0.5, 0.5].map((share) => expect.closeTo(share)));
    expect(cameraOf(story, -2).width).toBeGreaterThan(cameraOf(story, -3).width);
    const lit = (index: number) => ['europe-fr', 'europe-ch'].map((id) => story.snapshots.at(index)!.states[id]!.highlight);
    expect([lit(-2), lit(-1)]).toEqual([[1, 0], [0, 1]]);
  });

  it('comes on the curve of the boxes in 1.8 s, or in the seconds asked for, and is a part of the view it leaves', () => {
    const story = mapStory([into('fr'), back, into('de', { seconds: 3 })]);
    expect(story.transitions[0]).toMatchObject({ durationSeconds: 1.8, ease: 'glide' });
    expect(story.transitions.at(-1)).toMatchObject({ durationSeconds: 3, ease: 'glide' });
    expect(story.snapshots[1]!.parentSnapshotId).toBe(story.snapshots[0]!.id);
  });

  it('works for `drill` too', () => {
    const story = mapStory([{ verb: 'drill', into: 'europe-fr', line: 'Closer.' }]);
    expect(shareOf(story, 'europe-fr', -1)).toBeCloseTo(0.5);
    expect(story.snapshots.at(-1)!.states.europe!.dim).toBe(MAP_CLOSE.dim);
  });
});

describe('the rest of the map in a zoom into a region', () => {
  const REGIONS: Array<string | InlineMapRegion> = ['FR', { code: 'DE', figure: '412' }, 'ES'];
  const TITLE = { id: 'title', content: { kind: 'text', text: 'Our markets' } } as const;
  const lit = [light(['europe-fr', 'europe-de']), light('europe-de', { label: 'figure' })];
  const states = (story: Compiled, index: number): Record<string, ElementState> => story.snapshots.at(index)!.states;

  it('is as faint as `others` says: dim, faint or nearly faded', () => {
    const last = (others?: Zoom['others']) => states(mapStory([...lit, into('es', others ? { others } : {})], REGIONS), -1);
    expect([undefined, 'dim', 'faint', 'fade'].map((others) => last(others as Zoom['others']).europe!.dim)).toEqual([0.7, 0.7, 0.8, 0.92]);
    for (const others of ['dim', 'faint', 'fade'] as const) {
      expect(last(others)['europe-es']).toMatchObject({ highlight: 1, opacity: 1 });
      // Quiet like the land, which the player draws as faint as the map.
      for (const id of ['europe-fr', 'europe-de']) expect(last(others)[id]).toMatchObject({ highlight: 0, opacity: 1 });
    }
  });

  it('fades by default: the country is at full strength with its name', () => {
    const story = mapStory([...lit, into('es')], REGIONS);
    const last = states(story, -1);
    expect(last.europe).toMatchObject({ dim: 0.7, opacity: 1 });
    expect(last['europe-es']).toMatchObject({ highlight: 1, opacity: 1 });
    for (const id of ['europe-fr', 'europe-de']) expect(last[id]).toMatchObject({ highlight: 0, opacity: 1 });
    expect(['es-name', 'fr-name', 'de-name', 'de-figure'].map(opacityOf(story, -1))).toEqual([1, 0, 0, 0]);
    expect(story.transitions.at(-1)!.timing).toEqual({
      ...Object.fromEntries(['europe', 'europe-fr', 'europe-de'].map((id) => [id, { start: 0, end: 0.4 }])),
      ...Object.fromEntries(['europe-fr-name', 'europe-de-name', 'europe-de-figure'].map((id) => [id, { start: 0, end: 0.4, only: 'opacity' }])),
      'europe-es-name': { start: 0.6, end: 1, only: 'opacity' },
    });
    expect(last['europe-es']!.detached).toBeUndefined();
  });

  it('stays with `keep`, where only the camera moves', () => {
    const story = mapStory([...lit, into('es', { others: 'keep' })], REGIONS);
    expect(states(story, -1).europe).toEqual(states(story, -2).europe);
    for (const id of ['europe-fr', 'europe-de', 'europe-es']) expect(states(story, -1)[id]).toEqual(states(story, -2)[id]);
    for (const id of ['fr-name', 'de-name', 'de-figure', 'es-name']) expect(opacityOf(story, -1)(id), id).toBe(opacityOf(story, -2)(id));
  });

  it('shows the label asked for; one that shows already stays, at full strength', () => {
    const labels = (label?: Zoom['label'], before: VerbStep[] = []): Array<number | undefined> => ['de-name', 'de-figure'].map(opacityOf(mapStory([...before, into('de', label ? { label } : {})], REGIONS), -1));
    expect([labels(), labels('figure'), labels('none')]).toEqual([[1, 0], [1, 1], [0, 0]]);
    expect(labels('none', [...lit, light('europe-fr', { others: 'dim' })])).toEqual([1, 0]);
    expect(labels('name', lit)).toEqual([1, 1]);
  });

  it('takes other elements away, and a line with them', () => {
    const story = compile([europe(['FR', 'DE']), TITLE, { id: 'line', content: { kind: 'connector', fromId: 'title', toId: 'europe' } }], [into('fr'), back], { show: ['europe', 'title'], line: 'Our markets.' });
    expect(states(story, 1).title!.opacity).toBe(0);
    expect(story.transitions[0]!.timing!.title).toEqual({ start: 0, end: 0.4 });
    expect(states(story, 1).line?.draw ?? 0).toBe(0);
    expect(states(story, 0).title!.opacity).toBe(1);
  });

  it('keeps what is in `carry` at its place on the frame, clear of the country', () => {
    const story = compile([europe(['FR', 'CH']), TITLE], [into('ch', { carry: ['title'] })], { show: ['title', 'europe'], arrange: 'column', line: 'Our markets.' });
    const [before, after] = [0, 1].map((index) => onFrame(story.world(index).title!, cameraOf(story, index)));
    for (const side of ['x', 'y', 'width', 'height'] as const) expect(after![side]).toBeCloseTo(before![side]);
    expect(states(story, 1).title!.opacity).toBe(1);
    expect(overlaps(story.world(1)['europe-ch']!, story.world(1).title!)).toBe(false);
  });

  it('is normal again after a highlight: full strength, and names only where asked for', () => {
    const story = mapStory([...lit, into('es'), light('europe-fr')], REGIONS);
    expect(states(story, -1).europe!.dim).toBe(0);
    expect(['fr', 'de', 'es'].map(opacityOf(story, -1))).toEqual([1, 1, 1]);
    expect(['fr-name', 'es-name', 'de-name', 'de-figure'].map(opacityOf(story, -1))).toEqual([1, 1, 0, 0]);
  });

  it('is as before after `back` and after `return`, and nothing is faint in the next step', () => {
    const next = light('europe-fr', { label: 'none' });
    const stepped = mapStory([...lit, into('es'), back, next], REGIONS);
    const returned = mapStory([...lit, into('es', { return: { line: 'Back.' } }), next], REGIONS);
    const plain = mapStory([...lit, next], REGIONS);
    for (const story of [stepped, returned]) {
      const held = resolveTimeline(story.project).segments.flatMap((segment) => (segment.kind === 'hold' ? [segment.snapshotId] : []));
      expect(held.at(-2)).toBe(held.at(-4));
      const { elements, camera } = stateAt(story.project, resolveTimeline(story.project).segments.at(-3)!.startSeconds);
      const first = stateAt(plain.project, resolveTimeline(plain.project).segments.at(-3)!.startSeconds);
      expect(elements).toEqual(first.elements);
      expect(camera).toEqual(first.camera);
      expect(states(story, -1)).toEqual(states(plain, -1));
    }
    expect(returned.transitions.at(-2)).toMatchObject({ durationSeconds: 1.8, ease: 'glide' });
  });

  it('is normal on a map that left and came back', () => {
    const picture = (items: string[]): VerbStep => ({ verb: 'place', picture: { body: { layout: 'center', items } }, lines: ['A line.'] });
    const story = compile([europe(REGIONS), TITLE], [into('es'), picture(['title']), picture(['europe'])], { show: ['europe'], line: 'Our markets.' });
    expect(['fr', 'de', 'es'].map(opacityOf(story, -1))).toEqual([1, 1, 1]);
    expect(states(story, -1).europe!.dim).toBe(0);
  });
});

describe('markers in a zoom into a region', () => {
  const REGIONS = ['CH', 'BE', 'FR'];

  it('inside the country stay with their names, the others go', () => {
    const story = officeStory([mark('europe'), into('be')], REGIONS);
    expect(['brussels', 'antwerp', 'zurich', 'madrid', 'brussels-name', 'zurich-name'].map(opacityOf(story, -1))).toEqual([1, 1, 0, 0, 1, 0]);
  });

  it('of other countries go although the box of the country holds them, and all go for a country with none', () => {
    const others = (code: string): Array<number | undefined> => ['zurich', 'frankfurt-am-main', 'madrid', 'brussels', 'antwerp', 'zurich-name', 'brussels-name'].map(opacityOf(officeStory([mark('europe'), into(code)], REGIONS), -1));
    expect(others('fr')).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(others('ch')).toEqual([1, 0, 0, 0, 0, 1, 0]);
    // Its own `country` wins over the smallest box: the point lies in those of France and of Switzerland.
    const basel: typeof OFFICES = [{ name: 'Zurich', lon: 7.5, lat: 47.3, country: 'FR' }];
    expect(opacityOf(officeStory([mark('europe'), into('fr')], REGIONS, basel), -1)('zurich')).toBe(1);
    expect(opacityOf(officeStory([mark('europe'), into('ch')], REGIONS, basel), -1)('zurich')).toBe(0);
  });

  it('come back with the next country that holds them, and with a highlight', () => {
    const story = officeStory([mark('europe'), into('be'), into('ch'), light('europe-fr')], REGIONS);
    expect(['brussels', 'zurich', 'zurich-name'].map(opacityOf(story, -2))).toEqual([0, 1, 1]);
    expect(['brussels', 'zurich', 'madrid', 'madrid-name'].map(opacityOf(story, -1))).toEqual([1, 1, 1, 1]);
  });

  /** The opacity of parts of the map at 61 moments of the move before the last one or the last one itself. */
  const during = (story: Compiled, index: number) => {
    const move = resolveTimeline(story.project).segments.filter(({ kind }) => kind === 'transition').at(index)!;
    const moments = Array.from({ length: 61 }, (_, step) => stateAt(story.project, move.startSeconds + (move.durationSeconds * step) / 60));
    return { moments, opacity: (id: string) => moments.map(({ elements }) => elements.find(({ elementId }) => elementId === `europe-${id}`)?.opacity ?? 0) };
  };

  it('are gone before the map is empty under them, and the name of the country comes when there is room for it', () => {
    const { opacity } = during(officeStory([mark('europe'), into('ch')], REGIONS), -1);
    for (const id of ['brussels', 'brussels-name', 'frankfurt-am-main-name']) expect(opacity(id).findIndex((each) => each < 0.01), id).toBeLessThanOrEqual(24);
    expect(Math.min(...opacity('zurich'), ...opacity('zurich-name'))).toBe(1);
    expect(Math.max(...opacity('ch-name').slice(0, 37))).toBeLessThan(0.01);
    expect(opacity('ch-name').at(-1)).toBe(1);
  });

  it('come back with the land, and the name of the country goes first', () => {
    for (const steps of [[into('ch'), back], [into('ch', { return: { line: 'Back.' } })]]) {
      const { moments, opacity } = during(officeStory([mark('europe'), ...steps], REGIONS), -1);
      expect(opacity('ch-name')[0]).toBe(1);
      expect(Math.max(...opacity('ch-name').slice(24))).toBeLessThan(0.01);
      const land = moments.map(({ elements }) => 1 - (elements.find(({ elementId }) => elementId === 'europe')!.dim ?? 0) / MAP_CLOSE.dim);
      opacity('brussels').forEach((each, moment) => expect(each, `moment ${moment}`).toBeCloseTo(land[moment]!, 5));
    }
  });

  it('and names keep the size of both ends on the curve of the camera', () => {
    const story = officeStory([mark('europe'), into('ch'), back], REGIONS);
    for (const index of [-2, -1]) {
      const heights = during(story, index).moments.map(({ camera, elements }) => (elements.find(({ elementId }) => elementId === 'europe-ch-name')!.height * 1920) / camera.width);
      const [from, to] = [heights[0]!, heights.at(-1)!];
      heights.slice(1).forEach((height, step) => expect(Math.sign(height - heights[step]!) * Math.sign(to - from), `moment ${step + 1}`).toBeGreaterThanOrEqual(0));
    }
  });

  it('come back in the time the zoom took', () => {
    const seconds = (steps: VerbStep[]): number => officeStory(steps, REGIONS).transitions.at(-1)!.durationSeconds;
    expect(seconds([into('ch'), back])).toBe(1.8);
    expect(seconds([into('ch', { seconds: 3 }), back])).toBe(3);
    expect(seconds([into('ch'), { ...back, seconds: 1 } as VerbStep])).toBe(1);
  });

  it('that still wait are not shown', () => {
    expect(opacityOf(officeStory([into('ch')], REGIONS), -1)('zurich')).toBe(0);
  });

  it('lie on their city and have one size at 60 moments of the way in and back', () => {
    for (const others of ['keep', 'dim'] as const) {
      const { project } = officeStory([mark('europe'), into('be', { others }), back], REGIONS);
      const index = getMap('western-europe')!;
      for (const move of resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition').slice(1)) {
        for (let step = 0; step <= 60; step += 1) {
          const { camera, elements } = stateAt(project, move.startSeconds + (move.durationSeconds * step) / 60);
          const by = 1920 / camera.width;
          const map = elements.find(({ elementId }) => elementId === 'europe')!;
          OFFICES.forEach(({ lon, lat }, position) => {
            const dot = elements.find(({ elementId }) => elementId === ['europe-zurich', 'europe-frankfurt-am-main', 'europe-madrid', 'europe-brussels', 'europe-antwerp'][position])!;
            const at = projectLonLat(index, lon, lat);
            expect(Math.abs(midX(dot) - (map.x + (at.x * map.width) / index.width)) * by).toBeLessThan(0.01);
            expect(Math.abs(midY(dot) - (map.y + (at.y * map.height) / index.height)) * by).toBeLessThan(0.01);
            expect(Math.abs((dot.width * by) / 16 - 1)).toBeLessThan(0.001);
          });
        }
      }
    }
  });
});

describe('numbers beside a region', () => {
  const stat = (id: string, value: number) => ({ id, content: { kind: 'stat' as const, value, label: 'Margin' } });
  const NUMBERS = [stat('one', 41), stat('two', 27), stat('three', 5), stat('four', 9)];
  const story = (...steps: VerbStep[]): Compiled => mapStory(steps, ['FR', 'DE', 'ES', 'CH'], NUMBERS);
  const opacity = (compiled: Compiled, index: number, id: string): number => compiled.world(index)[id]?.opacity ?? 0;

  it('come as the camera lands and count from 0 to their value while the line is spoken', () => {
    const { project } = story(into('ch', { reveal: ['one', 'two'], line: 'One of our smaller markets, but the most profitable.' }));
    const [, move, hold] = resolveTimeline(project).segments;
    const at = (seconds: number) => stateAt(project, seconds).elements.find(({ elementId }) => elementId === 'one')!;
    const during = (segment: typeof move, share: number) => at(segment!.startSeconds + segment!.durationSeconds * share);
    expect(during(move, 0.59).opacity).toBe(0);
    expect(during(move, 0.9)).toMatchObject({ counted: 0 });
    expect(during(move, 0.9).opacity).toBeGreaterThan(0);
    const counted = Array.from({ length: 61 }, (_, step) => during(hold, (0.999 * step) / 60).counted ?? 1);
    expect(counted[0]).toBeCloseTo(0);
    counted.slice(1).forEach((share, index) => expect(share).toBeGreaterThanOrEqual(counted[index]!));
    expect(during(hold, 0.61).counted).toBeUndefined();
  });

  it('do not move in the world, and go with every level of the rest of the map but `keep`', () => {
    for (const others of ['dim', 'faint', 'fade'] as const) {
      const compiled = story(into('ch', { reveal: ['one'], others }));
      const [before, after] = [compiled.world(0).one!, compiled.world(-1).one!];
      expect([before.x, before.y, before.width, before.height]).toEqual([after.x, after.y, after.width, after.height]);
      expect([before.opacity, after.opacity]).toEqual([0, 1]);
      expect(compiled.snapshots.at(-1)!.states.europe?.dim).toBe(MAP_CLOSE[others]);
    }
  });

  it('are gone after `back`, and another zoom shows others', () => {
    const compiled = story(into('ch', { reveal: ['one', 'two'] }), back, into('fr', { reveal: ['three'] }));
    expect(resolveTimeline(compiled.project).segments.filter((segment) => segment.kind === 'hold').at(2)?.snapshotId).toBe(compiled.snapshots[0]!.id);
    for (const id of ['one', 'two', 'three']) expect(opacity(compiled, 0, id)).toBe(0);
    expect(['one', 'two', 'three'].map((id) => opacity(compiled, -1, id))).toEqual([0, 0, 1]);
  });

  it('keep a `tone` of their own, and a script with an unknown one is refused', () => {
    const coloured = (tone: string) => mapStory([into('ch', { reveal: ['one', 'two'] })], ['CH'], [{ ...stat('one', 41), tone } as ReturnType<typeof stat>, stat('two', 27)]);
    expect(coloured('warning').project.story.elements.filter(({ content }) => content.kind === 'stat').map(({ tone }) => tone)).toEqual(['warning', undefined]);
    expect(() => coloured('blue')).toThrow(/not valid:\nelements\.1/);
  });

  it('leave when the camera goes on to another region', () => {
    const compiled = story(into('ch', { reveal: ['one'] }), into('fr', { reveal: ['two'] }));
    expect(['one', 'two'].map((id) => opacity(compiled, -1, id))).toEqual([0, 1]);
  });

  it('refuse what cannot stand there', () => {
    const tries: Array<[Partial<Zoom>, RegExp]> = [
      [{ reveal: ['europe-fr'] }, /"europe-fr" is a map-region; only numbers/],
      [{ reveal: ['one', 'two', 'three', 'four'] }, /takes one to 3 numbers beside a region, not 4/],
      [{ reveal: ['one', 'one'] }, /one/],
      [{ reveal: ['one'], others: 'keep' }, /does not go with "others": "keep"/],
      [{ reveal: ['one'], carry: ['two'] }, /does not go with "carry"/],
      [{ revealAt: 'left' }, /"revealAt" says where the numbers of "reveal" stand/],
    ];
    for (const [rest, message] of tries) expect(() => story(into('ch', rest)), JSON.stringify(rest)).toThrow(message);
    expect(() => mapStory([into('at', { reveal: ['one'], fill: 1 })], ['AT'], NUMBERS)).toThrow('"europe-at" leaves too little room for its numbers; use a smaller "fill"');
    expect(() => story(into('ch', { reveal: ['one'] }), into('fr', { reveal: ['one'] }))).toThrow('"one" is already on screen');
  });
});

describe('a zoom into a region refuses', () => {
  it('the fields of other zooms', () => {
    const fields: Array<Partial<Zoom>> = [{ fadeFirst: true }, { arrange: 'row' }, { size: { width: 10, height: 10 } }, { enterFrom: 'left' }, { enterStyle: 'fade' }, { entrance: 'fade' }];
    for (const field of fields) expect(() => mapStory([into('de', field)]), Object.keys(field)[0]).toThrow(`"${Object.keys(field)[0]}" does not go with "europe-de", a region in its place on a map`);
  });

  it('a label that is not asked for properly, and parts of the map in `carry`', () => {
    expect(() => mapStory([into('de', { others: 'keep', label: 'name' })])).toThrow(/"label" does not go with "others": "keep"/);
    expect(() => mapStory([into('fr', { label: 'figure' })])).toThrow('"europe-fr" has no figure to show');
    for (const id of ['europe', 'europe-de', 'europe-fr']) expect(() => mapStory([into('de', { carry: [id] })])).toThrow(`"${id}" cannot be in "carry"`);
  });

  it('and other elements refuse its fields and keep their limit of 4', () => {
    const steps = (rest: Partial<Zoom>): VerbStep[] => [{ verb: 'zoom', into: 'europe', line: 'Closer.', ...rest }];
    expect(() => mapStory(steps({ others: 'keep' }))).toThrow('"others" is only for a region in its place on a map');
    expect(() => mapStory(steps({ label: 'none' }))).toThrow('"label" is only for a region in its place on a map');
    expect(() => mapStory(steps({ revealAt: 'left' }))).toThrow('"revealAt" is only for a region in its place on a map');
    const small = compile([europe(['FR']), { id: 'dot', content: { kind: 'icon', icon: 'lucide:box' } }], [{ verb: 'zoom', into: 'dot', fill: 1, line: 'Closer.' }], { show: ['europe', 'dot'], line: 'Both.' });
    expect(zoomBetween(cameraOf(small, 0), cameraOf(small, 1))).toBeLessThanOrEqual(4 + 1e-9);
  });

  it('a region that has left its map, which takes the way of every element', () => {
    const off: VerbStep = { verb: 'focus', on: 'europe-de', line: 'Germany.' };
    expect(() => mapStory([off, into('de', { others: 'keep' })])).toThrow('"others" is only for a region in its place on a map');
    expect(mapStory([off, into('de')]).transitions.at(-1)).toMatchObject({ durationSeconds: 1.4, ease: 'settle' });
  });
});
