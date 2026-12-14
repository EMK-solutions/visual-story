import { describe, expect, it } from 'vitest';
import { getMap, motionIssues, resolveTimeline, seenFrame, stateAt, type Project } from '../index';
import type { ScriptElement } from '../verbs/cards';
import type { StoryScript } from '../verbs/script';
import { compile } from './place-helpers';

type Steps = StoryScript['scenes'][number]['steps'];
const map = (id = 'western-europe', regions = ['FR', 'DE']): ScriptElement => ({ id: 'm', content: { kind: 'map', map: id, regions } }) as ScriptElement;
const stat = (id: string, value: number): ScriptElement => ({ id, content: { kind: 'stat', value, label: id, sizedBy: 'box', width: 660 } }) as ScriptElement;
const NUMBERS = [stat('revenue', 368), stat('margin', 20), stat('growth', 3)];
const whole = { show: ['m'], line: 'Here.' };
const beside = (extra: object = {}) => ({ verb: 'place', mapAt: 'left', picture: { body: { layout: 'column', items: ['revenue', 'margin'] } }, reveal: 'together', lines: ['The numbers.'], ...extra });
const run = (steps: object[], start: object = whole, elements: ScriptElement[] = [map(), ...NUMBERS]): Project => compile(elements, steps as Steps, start as StoryScript['start']).project;
const endOf = (project: Project): number => resolveTimeline(project).durationSeconds;
const last = ({ story }: Project) => story.snapshots.at(-1)!;

describe('a map in one half of the view', () => {
  it.each(['left', 'right'] as const)('shows all its regions in the %s half, and the numbers stand in the other one', (mapAt) => {
    for (const project of [run([beside({ mapAt })]), run([], { show: ['m', 'revenue', 'margin'], arrange: 'column', mapAt, line: 'Here.' })]) {
      const { states } = last(project);
      const box = states.m!;
      const scale = box.width / 1920;
      const [from, to] = mapAt === 'left' ? [0, 960] : [960, 1920];
      for (const region of getMap('western-europe')!.regions) {
        const x = box.x + region.box.x * scale;
        expect(x).toBeGreaterThanOrEqual(from);
        expect(x + region.box.width * scale).toBeLessThanOrEqual(to);
      }
      for (const id of ['revenue', 'margin']) {
        const { x, width } = states[id]!;
        expect(mapAt === 'left' ? x : 1920 - x - width).toBeGreaterThanOrEqual(960);
      }
      expect(box.half).toBe(mapAt === 'left' ? 1 : -1);
    }
  });

  it.each([['world', ['EU']], ['ch/cantons', ['ZH']], ['de/laender', ['BY']]] as const)('makes %s as small as the half asks for', (id, regions) => {
    const { states } = last(run([beside()], whole, [map(id, [...regions]), ...NUMBERS]));
    const scale = states.m!.width / getMap(id)!.width;
    for (const { box } of getMap(id)!.regions) {
      expect(states.m!.x + box.x * scale).toBeGreaterThanOrEqual(0);
      expect(states.m!.x + (box.x + box.width) * scale).toBeLessThanOrEqual(960);
    }
  });

  it('gets there in one movement, with its cut', () => {
    const project = run([beside()]);
    const cuts = Array.from({ length: 200 }, (_, step) => stateAt(project, step / 20).elements.find(({ elementId }) => elementId === 'm')!.half ?? 0);
    expect([cuts[0], cuts.at(-1)]).toEqual([0, 1]);
    cuts.slice(1).forEach((cut, index) => expect(cut).toBeGreaterThanOrEqual(cuts[index]!));
  });

  it('keeps its half for the next picture', () => {
    const { states } = last(run([beside({ picture: { body: { layout: 'column', items: ['revenue'] } } }), { verb: 'place', stay: ['m'], picture: { body: { layout: 'center', items: ['margin'] } }, lines: ['And the margin.'] }]));
    expect(states.m!.half).toBe(1);
    expect(states.margin!.x).toBeGreaterThanOrEqual(960);
  });

  it('counts the numbers to new values while the next country lights up', () => {
    const project = run([beside(), { verb: 'highlight', on: ['m-de'], others: 'dim', values: { revenue: 412 }, line: 'Germany.' }]);
    const { states } = last(project);
    expect([states.revenue!.value, states.margin!.value ?? 20, states['m-de']!.highlight]).toEqual([412, 20, 1]);
    expect(states.m).toMatchObject({ half: 1 });
  });

  it.each([
    ['numbers beside a country in the same half', [beside(), { verb: 'zoom', into: 'm-fr', reveal: ['growth'], line: 'Closer.' }], 'has only one half of the view'],
    ['"carry" in a zoom', [beside(), { verb: 'zoom', into: 'm-fr', carry: ['revenue'], line: 'Closer.' }], '"carry" is not needed'],
    ['"values" in a zoom of a whole map', [{ verb: 'zoom', into: 'm-fr', values: { revenue: 3 }, line: 'Closer.' }], 'has the whole view'],
    ['"replace" of what is not there', [beside(), { verb: 'zoom', into: 'm-fr', replace: { m: 'margin' }, line: 'Closer.' }], 'cannot be in "replace"'],
    ['"replace" by what is there already', [beside(), { verb: 'zoom', into: 'm-fr', replace: { revenue: 'margin' }, line: 'Closer.' }], '"margin" in "replace" is on screen already'],
    ['a close camera', [{ verb: 'zoom', into: 'm-fr', line: 'Closer.' }, beside()], 'the camera is close'],
    ['the map in the picture', [beside({ picture: { body: { layout: 'row', items: ['m', 'revenue'] } } })], 'lists the map "m"'],
    ['a number that is not on screen', [{ verb: 'highlight', on: ['m-fr'], values: { revenue: 3 }, line: 'France.' }], '"revenue" is not on screen'],
  ])('is refused for %s', (_, steps, reason) => {
    expect(() => run(steps)).toThrow(reason);
  });

  it('is refused in a start without a map, or with an area', () => {
    expect(() => run([], { show: ['revenue'], mapAt: 'left', line: 'Here.' })).toThrow('needs a map');
    expect(() => run([], { ...whole, mapAt: 'left', area: 'right' })).toThrow('does not go with "area"');
  });
});

describe('moves of a map in one half of the view', () => {
  const start = { show: ['m', 'revenue'], mapAt: 'left', line: 'Here.' };
  const into = (code: string, extra: object = {}) => ({ verb: 'zoom', into: `m-${code}`, line: 'Closer.', ...extra });
  const half = { left: { x: 0, width: 960 }, right: { x: 960, width: 960 } };
  const middleOf = (project: Project, id: string, seconds?: number) => {
    const frame = stateAt(project, seconds ?? endOf(project));
    const { x, y, width, height } = frame.elements.find(({ elementId }) => elementId === id)!;
    return { x: x + width / 2, y: y + height / 2, width, height };
  };

  it.each(['left', 'right'] as const)('a zoom brings the country into the middle of the %s half, and the camera and the number stay', (mapAt) => {
    const project = run([into('fr')], { ...start, mapAt });
    const [before, after] = project.story.snapshots;
    const france = middleOf(project, 'm-fr');
    expect(france.x).toBeCloseTo(half[mapAt].x + 480, 4);
    // As near to the middle as the map allows, which reaches down to the edge of the view.
    const { y, height } = after!.states.m!;
    expect(Math.abs(france.y - 540) < 0.001 || Math.abs(y + height - 1080) < 0.001).toBe(true);
    expect(Math.max(france.width / 960, france.height / 1080)).toBeCloseTo(0.5, 4);
    expect([after!.camera, after!.states.revenue]).toEqual([before!.camera, before!.states.revenue]);
    expect(after!.states.m!.half).toBe(before!.states.m!.half);
  });

  it('goes straight from country to country, and keeps names at one size on the way', () => {
    const project = run([into('fr'), into('de')], start);
    const move = resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition')[1]!;
    const at = [0, 0.25, 0.5, 0.75, 1].map((share) => middleOf(project, 'm-fr', move.startSeconds + share * move.durationSeconds));
    at.slice(1).forEach(({ x }, index) => expect(x).toBeLessThan(at[index]!.x));
    const name = [0.2, 0.5].map((share) => middleOf(project, 'm-de-name', move.startSeconds + share * move.durationSeconds).height);
    expect(name[0]! / name[1]!).toBeGreaterThan(0.6);
  });

  it('counts the number in the same move, and puts one card in the place of the other', () => {
    const counted = last(run([into('fr', { values: { revenue: 412 } })], start));
    expect(counted.states.revenue!.value).toBe(412);
    const project = run([into('fr', { replace: { revenue: 'margin' } }), into('de', { replace: { margin: 'revenue' } })], start);
    const [first, second, third] = project.story.snapshots.map(({ states }) => [states.revenue!.opacity, states.margin?.opacity ?? 0]);
    expect([first, second, third]).toEqual([[1, 0], [0, 1], [1, 0]]);
    const box = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }) => [x, y, width, height].map(Math.round);
    expect(box(last(project).states.margin!)).toEqual(box(last(project).states.revenue!));
    expect(motionIssues(project)).toEqual([]);
  });

  it('tips back around the middle of its half, and a country rises there', () => {
    const project = run([into('de', { tilt: 40 }), { verb: 'highlight', on: ['m-de'], raise: 'even', line: 'Up.' }], start);
    expect(last(project).states.m!.tilt).toBe(40);
    expect(last(project).states['m-de']!.raise).toBeGreaterThan(0);
    const seen = seenFrame(project, stateAt(project, endOf(project))).elements.find(({ elementId }) => elementId === 'm-de')!;
    expect(seen.x + seen.width / 2).toBeGreaterThan(440);
    expect(seen.x + seen.width / 2).toBeLessThan(520);
  });

  it('keeps its tilt on the way into a half', () => {
    expect(last(run([{ verb: 'tilt', map: 'm', line: 'Tip.' }, beside()])).states.m).toMatchObject({ tilt: 45, half: 1 });
  });

  it('opens a country into its parts, which fill the half and lie on the country all the way, and goes back', () => {
    const cantons = { id: 'cantons', content: { kind: 'map', map: 'ch/cantons', regions: ['ZH'] } } as ScriptElement;
    const steps = [into('ch'), { verb: 'open', region: 'm-ch', into: 'cantons', line: 'Open.' }, { verb: 'back', line: 'Back.' }];
    const project = run(steps, start, [map('western-europe', ['CH']), cantons, ...NUMBERS]);
    const moves = resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition').slice(1);
    for (const { startSeconds, durationSeconds } of moves) {
      for (const share of [0.1, 0.5, 0.9]) {
        const at = startSeconds + share * durationSeconds;
        const [inner, country] = [middleOf(project, 'cantons', at), middleOf(project, 'm-ch', at)];
        const { box } = getMap('ch/cantons')!.place!;
        const onEurope = getMap('western-europe')!.regions.find(({ code }) => code === 'CH')!.box;
        expect(inner.width / country.width).toBeCloseTo(box.width / onEurope.width, 4);
        expect(middleOf(project, 'revenue', at).x).toBeGreaterThan(960);
      }
    }
    const open = project.story.snapshots[2]!.states.cantons!;
    for (const { box } of getMap('ch/cantons')!.regions) expect(open.x + ((box.x + box.width) * open.width) / 1920).toBeLessThanOrEqual(960);
    expect(middleOf(project, 'm-ch').width).toBeCloseTo(480, 3);
  });

  it('shows the whole map again when a picture asks for it in its half', () => {
    const project = run([into('fr'), beside({ picture: { body: { layout: 'center', items: ['margin'] } } })], start);
    const states = project.story.snapshots.map((still) => still.states.m!);
    expect(states[1]!.width).toBeGreaterThan(states[0]!.width);
    expect(last(project).states.m).toMatchObject({ x: states[0]!.x, width: states[0]!.width, half: 1 });
  });
});

describe('a close view in one half', () => {
  const start = { show: ['m', 'revenue'], mapAt: 'left', line: 'Here.' };
  const into = (code: string, extra: object = {}) => ({ verb: 'zoom', into: `m-${code}`, line: 'Closer.', ...extra });

  it('leaves the neighbours as clear as on the whole map, unless the step says otherwise', () => {
    expect(last(run([into('fr')], start)).states.m!.dim).toBe(0);
    expect(last(run([into('fr', { others: 'fade' })], start)).states.m!.dim).toBe(0.92);
    expect(last(run([into('fr')])).states.m!.dim).toBe(0.7);
  });

  it('has the name as large as with fainter neighbours', () => {
    const nameOf = (others?: string) => last(run([into('fr', others ? { others } : {})], start)).states['m-fr-name']!;
    expect(nameOf().width).toBeCloseTo(nameOf('dim').width, 6);
  });

  it('raises the country, and lies flat when the whole map shows again', () => {
    const states = run([into('fr'), beside({ picture: { body: { layout: 'center', items: ['margin'] } } })], start).story.snapshots.map((still) => still.states);
    expect([states[1]!.m!.tilt, states[1]!['m-fr']!.raise]).toEqual([40, 18]);
    expect([states.at(-1)!.m!.tilt, states.at(-1)!['m-fr']!.raise]).toEqual([undefined, undefined]);
  });
});
