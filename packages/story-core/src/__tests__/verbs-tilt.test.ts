import { describe, expect, it } from 'vitest';
import { agentScriptSchema, compileScript, getMap, nameAdvice, pictureTilt, projectLonLat, resolveTimeline, resolveWorldStates, seenFrame, stateAt, tiltPlane } from '../index';
import type { ElementFrameState, Project } from '../types';
import type { ScriptElement } from '../verbs/cards';
import type { VerbStep } from '../verbs/script';
import { CAPITALS, light, mark } from './map-helpers';
import { compile, type Compiled } from './place-helpers';

type Zoom = Extract<VerbStep, { verb: 'zoom' }>;
const tilt = (to?: number, map = 'europe'): VerbStep => ({ verb: 'tilt', map, line: 'A closer look.', ...(to === undefined ? {} : { to }) });
const into = (id: string, rest: Partial<Zoom> = {}): VerbStep => ({ verb: 'zoom', into: id, line: 'Closer.', ...rest });
const back: VerbStep = { verb: 'back', line: 'Back.' };
const corner = (id: string): VerbStep => ({ verb: 'decompose', from: 'europe', keep: [id], into: 'corner', line: 'In detail.' });
const onMap: VerbStep = { verb: 'recompose', into: 'europe', line: 'On the map again.' };
const only = (items: string[]): VerbStep => ({ verb: 'place', picture: { body: { layout: 'row', items } }, reveal: 'together', lines: ['Only this.'] });

const ELEMENTS = [
  { id: 'europe', content: { kind: 'map', map: 'western-europe', regions: ['CH', 'DE', 'FR'], markers: [{ name: 'Zurich', lon: 8.5417, lat: 47.3769 }] } },
  { id: 'cantons', content: { kind: 'map', map: 'ch/cantons', regions: ['ZH', 'BE'] } },
  { id: 'world', content: { kind: 'map', map: 'world', regions: ['EU', 'AF'] } },
  { id: 'n1', content: { kind: 'stat', value: 41, label: 'Margin' } },
  { id: 'title', content: { kind: 'text', text: 'Our markets' } },
] as ScriptElement[];
const story = (steps: readonly VerbStep[], show: string[] = ['europe']): Compiled => compile(ELEMENTS, steps, { show, line: 'Here we are.' });

const tiltOf = ({ project }: Compiled, stillId: string): number | undefined => pictureTilt(project.story.elements, project.story.snapshots.find(({ id }) => id === stillId)!.states);
/** The tilt of each picture in the order of the story, without those of 0.1 s. */
const tiltsOf = (compiled: Compiled): Array<number | undefined> =>
  Object.values(compiled.project.story.scenes).flatMap(({ beats }) => beats.filter(({ speechSegmentId }) => compiled.segments.find(({ id }) => id === speechSegmentId)!.text !== '').map(({ snapshotId }) => tiltOf(compiled, snapshotId)));

/** 61 moments of the last move. */
function lastMove(project: Project): Array<{ share: number; at: Record<string, ElementFrameState>; camera: ReturnType<typeof stateAt>['camera'] }> {
  const move = resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition').at(-1)!;
  return Array.from({ length: 61 }, (_, step) => {
    const frame = stateAt(project, move.startSeconds + move.durationSeconds * Math.min(step / 60, 0.9999));
    return { share: step / 60, at: Object.fromEntries(frame.elements.map((each) => [each.elementId, each])), camera: frame.camera };
  });
}

describe('`tilt`', () => {
  it('tips the map back by 45 degrees, in 1.6 s, and changes nothing else', () => {
    const { snapshots, transitions } = story([light(['europe-de', 'europe-fr']), mark('europe'), tilt()]);
    const [before, after] = snapshots.slice(-2);
    expect(after!.states.europe).toEqual({ ...before!.states.europe, tilt: 45 });
    expect({ ...after!.states, europe: null }).toEqual({ ...before!.states, europe: null });
    expect(after!.camera).toEqual(before!.camera);
    expect(transitions.at(-1)).toMatchObject({ durationSeconds: 1.6, ease: 'glide' });
    expect(before!.states.europe).not.toHaveProperty('tilt');
  });

  it('takes another angle and time, and lays the map flat again', () => {
    const { snapshots, transitions } = story([light('europe-de'), { ...tilt(30), seconds: 3 } as VerbStep, tilt(55), tilt(0)]);
    expect(snapshots.map(({ states }) => states.europe!.tilt)).toEqual([undefined, undefined, 30, 55, undefined]);
    expect(snapshots.at(-1)!.states).toEqual(snapshots[1]!.states);
    expect(transitions[1]!.durationSeconds).toBe(3);
  });

  it('stays for every step on the map', () => {
    expect(tiltsOf(story([tilt(40), light('europe-de'), mark('europe'), into('europe-ch'), light('europe-fr', { others: 'dim' }), back]))).toEqual([0, 40, 40, 40, 40, 40, 40]);
  });

  it.each([
    ['an element that is no map', [tilt(45, 'n1')], '"tilt": "n1" is a stat, not a map'],
    ['a map that is not on screen', [tilt(45, 'world')], '"tilt": the map "world" is not on screen'],
    ['the tilt the map has', [tilt(), tilt(45)], '"tilt": the map "europe" is tipped back by 45 degrees already'],
    ['laying a flat map flat', [tilt(0)], '"tilt": the map "europe" lies flat already'],
    ['an angle over 55 degrees', [tilt(60)], 'to: '],
    ['a zoom with a tilt to another element', [into('n1', { tilt: 30 })], '"zoom": "tilt" is only for a region in its place on a map, and "n1" is none'],
  ] as Array<[string, VerbStep[], string]>)('refuses %s', (_, steps, message) => {
    expect(() => story(steps, ['europe', ...(message.includes('"n1" is none') ? ['n1'] : [])])).toThrow(message);
  });

  it('refuses a map that is a part of something, and one that does not fill the view', () => {
    const inGroup = [{ id: 'group', content: { kind: 'group' } }, { id: 'europe', parentId: 'group', content: { kind: 'map', map: 'western-europe' } }, { id: 'fr', parentId: 'europe', content: { kind: 'map-region', region: 'western-europe/FR' } }] as ScriptElement[];
    expect(() => compile(inGroup, [tilt()], { show: ['group'], line: 'A group.' })).toThrow('"tilt": the map "europe" is part of "group"; only a map on its own can be tipped back');
    expect(() => compile(inGroup, [into('fr', { tilt: 30 })], { show: ['group'], line: 'A group.' })).toThrow('"zoom": the map "europe" is part of "group"');
    const small = { verb: 'place', picture: { body: { layout: 'center', items: ['world'] } }, reveal: 'together', lines: ['The world.'] } as VerbStep;
    expect(() => story([small, tilt(45, 'world')])).toThrow('"tilt": a map is tipped back only when it fills the view or its half of it, and "world" does not; show it as large as the view first, or leave it flat');
  });

  it('is not for an authoring model', () => {
    const script = { id: 't', elements: [{ id: 'a', content: { kind: 'text', text: 'A' } }], start: { show: ['a'], line: 'A.' }, scenes: [{ title: 'S', steps: [tilt()] }] };
    expect(agentScriptSchema.safeParse(script).success).toBe(false);
    expect(() => compileScript({ ...script, scenes: [{ title: 'S', steps: [{ ...tilt(), angle: 3 }] }] })).toThrow('angle');
  });
});

describe('a zoom with a tilt', () => {
  it.each([undefined, 'keep', 'fade'] as const)('tips the map in one movement with the camera, with `others` %s', (others) => {
    const compiled = story([into('europe-ch', { tilt: 50, ...(others ? { others } : {}) })]);
    expect(tiltsOf(compiled)).toEqual([0, 50]);
    const { width } = compiled.snapshots.at(-1)!.camera!;
    for (const { at, camera, share } of lastMove(compiled.project)) expect((at.europe!.tilt ?? 0) / 50, `at ${share}`).toBeCloseTo((1920 - camera.width) / (1920 - width), 6);
  });

  it('goes back to the tilt of the picture it left', () => {
    expect(tiltsOf(story([into('europe-ch', { tilt: 50 }), back]))).toEqual([0, 50, 0]);
    expect(tiltsOf(story([tilt(20), into('europe-ch', { tilt: 50 }), into('europe-fr', { tilt: 0 }), back, back]))).toEqual([0, 20, 50, 0, 50, 20]);
    expect(tiltsOf(story([tilt(20), into('europe-ch', { tilt: 50, return: { line: 'Back.' } })]))).toEqual([0, 20, 50, 20]);
    expect(tiltsOf(story([{ ...into('europe-ch', { tilt: 50 }), verb: 'drill' } as VerbStep]))).toEqual([0, 50]);
  });

  it('refuses an angle for a view that is wider than the map', () => {
    const wide = { id: 'world', content: { kind: 'map', map: 'world', regions: ['OC'] } } as ScriptElement;
    expect(() => compile([wide], [into('world-oc', { tilt: 45 })], { show: ['world'], line: 'The world.' })).toThrow('"zoom": a map is tipped back only when it fills the view');
    expect(tiltsOf(compile([wide], [tilt(45, 'world'), into('world-oc'), back], { show: ['world'], line: 'The world.' }))).toEqual([0, 45, 0, 45]);
  });
});

describe('maps on each other', () => {
  const toCantons = [tilt(45), into('europe-ch'), { verb: 'open', region: 'europe-ch', into: 'cantons', line: 'Canton by canton.' } as VerbStep];
  const toEurope = [tilt(45, 'world'), { verb: 'open', region: 'world-eu', into: 'europe', line: 'In these countries.' } as VerbStep];

  it.each([
    ['into Switzerland', toCantons, 'europe'],
    ['from the cantons', [...toCantons, light('cantons-zh'), back], 'europe'],
    ['into Europe', toEurope, 'world'],
    ['from Europe', [...toEurope, back], 'world'],
  ] as Array<[string, VerbStep[], string]>)('have one tilt all the way %s', (_, steps, first) => {
    const { project } = story(steps, [first]);
    for (const { at, share } of lastMove(project)) for (const id of ['europe', 'cantons', 'world']) if (at[id]!.opacity > 0) expect(at[id]!.tilt, `${id} at ${share}`).toBeCloseTo(45);
  });

  it('tip together, and one that lies on the other need not fill the view', () => {
    const opened = story([...toCantons, tilt(0), tilt(20), into('europe-fr', { others: 'keep' })]);
    expect(opened.snapshots.slice(-3).map(({ states }) => [states.europe!.tilt, states.cantons!.tilt])).toEqual([[undefined, undefined], [20, 20], [20, 20]]);
  });

  it.each([['in', toEurope], ['back', [...toEurope, back]]] as Array<[string, VerbStep[]]>)('show the capitals on almost the same place while they change over on the way %s', (_, steps) => {
    const { project } = story(steps, ['world']);
    let both = 0;
    for (const { at, camera, share } of lastMove(project)) {
      if (Math.min(at.world!.opacity, at.europe!.opacity) <= 0.05) continue;
      both += 1;
      const { toFrame } = tiltPlane(camera, project.frame, at.world!.tilt!);
      const apart = CAPITALS.map(([lon, lat]) => {
        const [one, other] = ([['world', 'world'], ['europe', 'western-europe']] as const).map(([id, map]) => {
          const { x, y } = projectLonLat(getMap(map)!, lon, lat);
          const box = at[id]!;
          return toFrame({ x: box.x + (x * box.width) / 1920, y: box.y + (y * box.height) / 1080 });
        }) as [ReturnType<typeof toFrame>, ReturnType<typeof toFrame>];
        return Math.hypot(one.x - other.x, one.y - other.y);
      });
      expect(apart.reduce((sum, each) => sum + each, 0) / apart.length, `at ${share}`).toBeLessThanOrEqual(12);
      expect(Math.max(...apart), `at ${share}`).toBeLessThanOrEqual(25);
    }
    expect(both).toBeGreaterThan(10);
  });
});

describe('a tilted map and other pictures', () => {
  it('lets a country straighten on its way to a corner, and tip back when it returns', () => {
    const there = story([light('europe-de'), tilt(45), corner('europe-de')]);
    const [down, up] = [lastMove(there.project), lastMove(story([light('europe-de'), tilt(45), corner('europe-de'), onMap]).project)].map((way) => way.map(({ at }) => at['europe-de']!.tilt ?? 0)) as [number[], number[]];
    expect(down[0]).toBeCloseTo(45);
    expect(down.at(-1)).toBeCloseTo(0);
    for (const [index, each] of down.slice(1).entries()) expect(each).toBeLessThanOrEqual(down[index]!);
    for (const [index, each] of up.slice(1).entries()) expect(each).toBeGreaterThanOrEqual(up[index]!);
    expect(there.snapshots.at(-1)!.states['europe-de']).not.toHaveProperty('tilt');
  });

  it.each([
    ['a corner', [corner('europe-de'), onMap]],
    ['a corner and the next country', [corner('europe-de'), { verb: 'swap', out: 'europe-de', in: 'europe-fr', line: 'The next one.' }, onMap]],
    ['the header', [{ verb: 'decompose', from: 'europe', keep: ['europe-de'], line: 'On its own.' }, onMap]],
    ['a corner and a number', [corner('europe-de'), only(['n1']), onMap]],
  ] as Array<[string, VerbStep[]]>)('is tipped back again when its country returns from %s', (_, steps) => {
    const compiled = story([light('europe-de'), tilt(45), ...steps]);
    expect(tiltsOf(compiled).at(-1)).toBe(45);
    expect(tiltsOf(compiled).slice(3, -1).every((each) => each === undefined)).toBe(true);
  });

  it('stays tipped while it fades, and is flat when it is brought in anew', () => {
    const steps = [tilt(45), only(['n1'])];
    const { project } = story(steps);
    const { durationSeconds, segments } = resolveTimeline(project);
    const tilted = segments.filter(({ kind }) => kind === 'transition')[0]!;
    const seen = Array.from({ length: 60 }, (_, step) => tilted.startSeconds + tilted.durationSeconds + (step / 60) * (durationSeconds - tilted.startSeconds - tilted.durationSeconds))
      .map((time) => stateAt(project, time).elements.find(({ elementId }) => elementId === 'europe')!)
      .filter(({ opacity }) => opacity > 0.01);
    expect(seen.some(({ opacity }) => opacity < 0.9)).toBe(true);
    for (const { tilt: each } of seen) expect(each).toBeCloseTo(45);
    expect(tiltsOf(story([...steps, { verb: 'grow', group: ['europe'], lines: ['The map again.'], clear: true } as VerbStep]))).toEqual([0, 45, undefined, 0]);
  });

  it('lies flat where `place` makes it small, and straightens on its way', () => {
    const small = { verb: 'place', picture: { body: { layout: 'center', items: ['world'] } }, reveal: 'together', lines: ['A smaller world.'] } as VerbStep;
    const compiled = story([tilt(45, 'world'), small], ['world']);
    expect(compiled.world(-1).world!.width).toBeLessThan(1920 * 0.9);
    expect(tiltsOf(compiled)).toEqual([0, 45, 0]);
    const way = lastMove(compiled.project).map(({ at }) => at.world!.tilt ?? 0);
    expect(way[30]).toBeCloseTo(22.5, 1);
    expect(way.at(-1)).toBeCloseTo(0);
  });

  it('refuses to explain a country in its place on a tilted map, where it would stand up, but not on a flat one or in a corner', () => {
    const why: VerbStep = { verb: 'explain', main: 'europe-de', children: ['n1'], layout: 'left', together: true, line: 'Why Germany.' };
    expect(() => story([light('europe-de'), tilt(), why])).toThrow('"explain": "europe-de" lies on "europe", which is tipped back, and would stand up on it; lay the map flat first');
    expect(() => story([light('europe-de'), why])).not.toThrow();
    for (const later of [tilt(), into('europe-fr', { others: 'keep', tilt: 45 })]) expect(() => story([light('europe-de'), why, later])).toThrow('"europe-de" was taken off its map where it lies');
    expect(() => story([light('europe-de'), why, onMap, tilt()])).not.toThrow();
    expect(() => story([light('europe-de'), tilt(), corner('europe-de'), why])).not.toThrow();
  });

  it('leaves a country off its map flat beside the tilted map', () => {
    const { project, snapshots } = story([light('europe-de'), tilt(45)]);
    const { states } = snapshots.at(-1)!;
    const world = resolveWorldStates(project.story.elements, { ...states, 'europe-de': { x: 60, y: 60, width: 200, height: 180, opacity: 1, detached: true } });
    expect(world['europe-de']!.tilt).toBe(0);
    expect(world['europe-fr']).not.toHaveProperty('tilt');
  });
});

describe('what is in view', () => {
  /** Close to Switzerland on the flat map, Luxembourg is just out of view; on the tilted one it is seen at the top. */
  const close = [into('europe-ch'), light('europe-lu')];
  const withSmall = (steps: readonly VerbStep[]): Compiled =>
    compile([{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: ['CH', 'LU'] } }], steps, { show: ['europe'], line: 'Here.' });

  it('goes by the tilted picture: a country seen there moves from its place into the next picture', () => {
    const { project } = withSmall([tilt(), ...close, only(['europe-lu'])]);
    const move = resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition').at(-1)!;
    const seenAt = (seconds: number, id: string) => seenFrame(project, stateAt(project, seconds)).elements.find(({ elementId }) => elementId === id)!;
    for (const id of ['europe-lu', 'europe-lu-name']) {
      const [before, after] = [seenAt(move.startSeconds - 0.01, id), seenAt(move.startSeconds + 0.001, id)];
      expect([before.opacity, after.opacity], id).toEqual([1, expect.closeTo(1, 2)]);
      for (const side of ['x', 'y', 'width'] as const) expect(Math.abs(after[side] - before[side]), `${side} of ${id}`).toBeLessThan(1);
    }
  });

  it('counts the names that are seen', () => {
    const regions = getMap('western-europe')!.regions.map(({ code }) => code);
    const all = light(regions.map((code) => `europe-${code.toLowerCase()}`));
    const namesNear = (steps: readonly VerbStep[]): number | undefined => {
      const { project, snapshots } = compile([{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions } }], [all, ...steps, into('europe-nl', { others: 'keep' })], { show: ['europe'], line: 'Here.' });
      return nameAdvice(project).find(({ snapshotId }) => snapshotId === snapshots.at(-1)!.id)?.count;
    };
    expect([namesNear([]), namesNear([tilt()])]).toEqual([undefined, 6]);
  });
});
