import { describe, expect, it } from 'vitest';
import { compileScript, getMap, getRegion, legendModel, projectLonLat, regionPaint, resolveTimeline, seenFrame, stateAt } from '../../index';
import { lettersBox } from '../../maps/label-size';
import type { FrameState, Project } from '../../types';
import { center, type Box } from '../../verbs/arrange';
import { overlaps } from '../../verbs/free-space';
import type { VerbStep } from '../../verbs/script';
import { DEMO_SCRIPTS, demo, stepsOf, variantOf } from './demo-scripts';
import { WHOLE_FRAME, allStills, boxOf, country, isLit, isOnCountry, isQuiet, litCodes, looksOf, officesOf, onFrame, opacityOf, regionsOf, rowsOf, seenAfter, seenInto, shownCodes, stateOf, stillAfter, textOf, valueOf, wayInto } from './maps-helpers';

const EUROPE = getMap('western-europe')!;
const MIDDLE = center(WHOLE_FRAME);
/** Distance of the eye from the frame, in px, as the design of the angled view says. */
const EYE = 2200;

const tiltOf = (frame: FrameState, id = 'europe'): number => stateOf(frame, id).tilt ?? 0;
const raiseOf = (frame: FrameState, id: string): number => stateOf(frame, id).raise ?? 0;
const raisedCodes = (project: Project, frame: FrameState): string[] => regionsOf(project).filter(({ id }) => raiseOf(frame, id) > 0).map(({ code }) => code).sort();
/** As seen on the frame, in px. `of`: the height of the country as seen from the side. */
const heightOnFrame = (frame: FrameState, id: string): number => raiseOf(frame, id) * Math.sin((tiltOf(frame) * Math.PI) / 180);

interface Point {
  x: number;
  y: number;
}

/**
 * Where a point of the flat frame is seen when the map is tipped back around the middle of the
 * frame. Worked out here by itself, with a turn in space, so the engine is not its own judge.
 * `above`: how far above the map, at a right angle to it.
 */
function tipped({ x, y }: Point, degrees: number, above = 0): Point {
  const angle = (degrees * Math.PI) / 180;
  const [right, down, near] = [x - MIDDLE.x, (y - MIDDLE.y) * Math.cos(angle) - above * Math.sin(angle), (y - MIDDLE.y) * Math.sin(angle) + above * Math.cos(angle)];
  const larger = EYE / (EYE - near);
  return { x: MIDDLE.x + right * larger, y: MIDDLE.y + down * larger };
}

/** The point above a foot that is seen `rise` px higher, found by halving. */
function topOver(foot: Point, degrees: number, rise: number): Point {
  let [low, high] = [0, 500];
  for (let step = 0; step < 40; step += 1) {
    const middle = (low + high) / 2;
    if (tipped(foot, degrees).y - tipped(foot, degrees, middle).y < rise) low = middle;
    else high = middle;
  }
  return tipped(foot, degrees, rise === 0 ? 0 : low);
}

/** Where a label belongs: as far from the anchor of its country, on its top when it is raised, as on the flat map. */
function placeOfLabel(project: Project, flat: FrameState, regionId: string, labelId: string): Point {
  const content = project.story.elements.find(({ id }) => id === regionId)!.content;
  const { anchor, box } = getRegion(content.kind === 'region' ? content.region : '')!;
  const own = onFrame(flat, regionId);
  const foot = { x: own.x + ((anchor.x - box.x) / box.width) * own.width, y: own.y + ((anchor.y - box.y) / box.height) * own.height };
  const label = center(onFrame(flat, labelId));
  const seen = topOver(foot, tiltOf(flat), heightOnFrame(flat, regionId));
  return { x: seen.x + label.x - foot.x, y: seen.y + label.y - foot.y };
}
const apart = (one: Point, other: Point): number => Math.hypot(one.x - other.x, one.y - other.y);

/** Everything but the boxes: what a tilt must not change. */
const colorsOf = (frame: FrameState) => {
  const { camera, elements } = looksOf(frame);
  return { camera, elements: Object.fromEntries(Object.entries(elements).map(([id, { box: _box, ...rest }]) => [id, rest])) };
};

const onlyGrows = (values: readonly number[]): boolean => values.every((value, index) => index === 0 || value >= values[index - 1]! - 1e-9);

/** A moment in every part of the story: 12 in each move and hold. */
const moments = (project: Project): number[] => resolveTimeline(project).segments.flatMap(({ startSeconds, durationSeconds }) => Array.from({ length: 12 }, (_, part) => startSeconds + (durationSeconds * part) / 12));

describe('UC-MAP-009: the map tips back', () => {
  const project = demo('uc-map-009');
  const [LIT, CLOSER, GERMANY, WHOLE] = ['Our three largest markets', "Let's take a closer look", 'Germany comes first', 'the whole picture'];
  const THREE = ['DE', 'ES', 'FR'];
  const names = THREE.map((code) => country(code).name);
  const [light, tilt] = stepsOf('uc-map-009') as [VerbStep, VerbStep];
  const DE = country('DE');
  const [before, after] = [stillAfter(project, LIT), stillAfter(project, CLOSER)];
  const tipping = seenInto(project, CLOSER);

  it('AC-MAP-009-1 the map is flat until "Let\'s take a closer look"', () => {
    expect(tiltOf(stillAfter(project, 'These are our markets'))).toBe(0);
    for (const { frame, seconds } of wayInto(project, LIT)) expect(tiltOf(frame), `at ${seconds} s`).toBe(0);
    expect(tiltOf(before)).toBe(0);
  });

  it('AC-MAP-009-2 after that line the tilt is 40 to 50 degrees, and camera, highlight, dim and opacity are as before', () => {
    expect(tiltOf(after)).toBeGreaterThanOrEqual(40);
    expect(tiltOf(after)).toBeLessThanOrEqual(50);
    expect(colorsOf(after)).toEqual(colorsOf(before));
    expect(litCodes(project, after)).toEqual(THREE);
  });

  it('AC-MAP-009-3 while the map tips the tilt only grows and never passes its last value', () => {
    const tilts = tipping.map(({ flat }) => tiltOf(flat));
    expect(onlyGrows(tilts)).toBe(true);
    expect([tilts[0], Math.max(...tilts)]).toEqual([0, tiltOf(after)]);
    expect(new Set(tilts).size).toBeGreaterThan(30);
  });

  it('AC-MAP-009-4 while the map tips the three names stay upright and as large on screen as before', () => {
    for (const name of names) {
      const { width, height } = onFrame(before, name);
      for (const { frame, seconds } of tipping) {
        const now = onFrame(frame, name);
        expect(Math.abs(now.width / width - 1), `${name} at ${seconds} s`).toBeLessThanOrEqual(0.02);
        expect(Math.abs(now.height / height - 1), `${name} at ${seconds} s`).toBeLessThanOrEqual(0.02);
        expect(stateOf(frame, name).tilt ?? 0, name).toBe(0);
      }
    }
  });

  it('AC-MAP-009-5 every visible name is on its place at every moment of the story, within 1 px', () => {
    let looked = 0;
    for (const seconds of moments(project)) {
      const flat = stateAt(project, seconds);
      const seen = seenFrame(project, flat);
      for (const { id, name } of THREE.map(country)) {
        if (opacityOf(flat, name) === 0) continue;
        looked += 1;
        expect(apart(center(onFrame(seen, name)), placeOfLabel(project, flat, id, name)), `${name} at ${seconds} s`).toBeLessThanOrEqual(1);
      }
    }
    expect(looked).toBeGreaterThan(150);
  });

  it('AC-MAP-009-6 after "Germany comes first" Germany is lit with its name in the middle of the frame, the other two are quiet, and the tilt is as before', () => {
    const [flat, seen] = [stillAfter(project, GERMANY), seenAfter(project, GERMANY)];
    expect([isLit(flat, DE.id), opacityOf(flat, DE.name)]).toEqual([true, 1]);
    expect(['ES', 'FR'].map((code) => isQuiet(flat, country(code).id))).toEqual([true, true]);
    const { x, y } = center(onFrame(seen, DE.id));
    expect(Math.abs(x - MIDDLE.x)).toBeLessThanOrEqual(0.05 * WHOLE_FRAME.width);
    expect(Math.abs(y - MIDDLE.y)).toBeLessThanOrEqual(0.05 * WHOLE_FRAME.height);
    expect(tiltOf(flat)).toBe(tiltOf(after));
  });

  it('AC-MAP-009-7 during that zoom the tilt does not change, and the view only gets narrower', () => {
    const way = wayInto(project, GERMANY);
    expect(new Set(way.map(({ frame }) => tiltOf(frame)))).toEqual(new Set([tiltOf(after)]));
    expect(onlyGrows(way.map(({ frame }) => -frame.camera.width))).toBe(true);
    expect(way.at(-1)!.frame.camera.width).toBeLessThan(way[0]!.frame.camera.width * 0.8);
  });

  it('AC-MAP-009-8 after "the whole picture" everything is as in the still after the tilt', () => {
    const back = stillAfter(project, WHOLE);
    expect([looksOf(back), tiltOf(back)]).toEqual([looksOf(after), tiltOf(after)]);
  });

  it('AC-MAP-009-9 in one movement tilt and camera have come equally far at every moment, within 2%', () => {
    const way = wayInto(variantOf('uc-map-009', [light, { verb: 'zoom', into: DE.id, tilt: 45, line: 'Straight to Germany.' }]), 'Straight to Germany');
    const [first, last] = [way[0]!.frame, way.at(-1)!.frame];
    expect([tiltOf(first), tiltOf(last)]).toEqual([0, 45]);
    const share = (now: number, from: number, to: number): number => (now - from) / (to - from);
    for (const { frame, seconds } of way) expect(Math.abs(share(tiltOf(frame), 0, 45) - share(frame.camera.width, first.camera.width, last.camera.width)), `at ${seconds} s`).toBeLessThanOrEqual(0.02);
  });

  it('AC-MAP-009-10 the five offices stand on their places on the tilted map, as large as on the flat one, and no two labels cover each other', () => {
    const offices = officesOf();
    const map = { kind: 'map', map: 'western-europe', regions: [], markers: offices.map(({ city, lon, lat, code }) => ({ name: city, lon, lat, country: code })) };
    const there = compileScript({ ...DEMO_SCRIPTS['uc-map-009'], elements: [{ id: 'europe', content: map }], scenes: [{ title: 'Offices', steps: [{ verb: 'mark', markers: ['europe'], line: 'Our five offices.' }, tilt] }] });
    const [flat, seen] = [stillAfter(there, 'Our five offices'), seenAfter(there, CLOSER)];
    const whole = onFrame(flat, 'europe');
    for (const { id, lon, lat } of offices) {
      const { x, y } = projectLonLat(EUROPE, lon, lat);
      const place = tipped({ x: whole.x + (x * whole.width) / EUROPE.width, y: whole.y + (y * whole.height) / EUROPE.height }, tiltOf(stillAfter(there, CLOSER)));
      const [was, now] = [onFrame(flat, id), onFrame(seen, id)];
      expect(apart(center(now), place), id).toBeLessThanOrEqual(1);
      expect([now.width, now.height], id).toEqual([expect.closeTo(was.width, 6), expect.closeTo(was.height, 6)]);
      expect(opacityOf(seen, `${id}-name`), id).toBe(1);
    }
    const letters = offices.map(({ id }) => lettersBox(onFrame(seen, `${id}-name`)));
    letters.forEach((one, index) => letters.slice(index + 1).forEach((other) => expect(overlaps(one, other)).toBe(false)));
  });

  it('AC-MAP-009-11 when Germany leaves for a corner its tilt only falls, to 0 there, with the proportions of its flat outline', () => {
    const there = variantOf('uc-map-009', [light, tilt, { verb: 'decompose', from: 'europe', keep: [DE.id], into: 'corner', line: 'Germany in detail.' }]);
    const tilts = wayInto(there, 'Germany in detail').map(({ frame }) => tiltOf(frame, DE.id));
    // Before it leaves it lies on its map and has no tilt of its own.
    const own = tilts.slice(tilts.findIndex((each) => each > 0));
    expect(own[0]).toBeGreaterThan(40);
    expect(onlyGrows(own.map((each) => -each))).toBe(true);
    // It comes down to 0 on its way, and not with a jump when it lands.
    expect([own.at(-1), own.at(-2)]).toEqual([0, expect.closeTo(0, 0)]);
    const { width, height } = onFrame(seenAfter(there, 'Germany in detail'), DE.id);
    const { box } = getRegion('western-europe/DE')!;
    expect(Math.abs(width / height / (box.width / box.height) - 1)).toBeLessThanOrEqual(0.01);
  });

  it('AC-MAP-009-12 laid flat again, the picture equals the still before the tilt', () => {
    const flat = seenAfter(variantOf('uc-map-009', [light, tilt, { verb: 'tilt', map: 'europe', to: 0, line: 'Flat again.' }]), 'Flat again');
    expect([looksOf(flat), tiltOf(flat)]).toEqual([looksOf(before), 0]);
  });

  it('AC-MAP-009-13 a title over the map has the same box on screen before, during and after the tilt', () => {
    const { elements } = DEMO_SCRIPTS['uc-map-009'];
    const there = compileScript({
      ...DEMO_SCRIPTS['uc-map-009'],
      elements: [...elements, { id: 'title', content: { kind: 'text', text: 'Our markets' } }],
      scenes: [{ title: 'Titled', steps: [{ verb: 'grow', group: ['title'], lines: ['Our markets.'] }, tilt] }],
    });
    const box = onFrame(stillAfter(there, 'Our markets.'), 'title');
    expect(opacityOf(stillAfter(there, 'Our markets.'), 'title')).toBe(1);
    const way = seenInto(there, CLOSER);
    expect([tiltOf(way[0]!.flat), tiltOf(way.at(-1)!.flat)]).toEqual([0, 45]);
    for (const { frame, seconds } of way) expect(onFrame(frame, 'title'), `at ${seconds} s`).toEqual(box);
  });
});

describe('UC-MAP-010: countries rise out of the map', () => {
  const project = demo('uc-map-010');
  const LINES = ['Germany brought in', 'France 368', 'And Spain 214'];
  const CODES = ['DE', 'FR', 'ES'];
  const stills = LINES.map((line) => stillAfter(project, line));
  const [tilt, ...rising] = stepsOf('uc-map-010') as VerbStep[];

  const { elements: scaled } = DEMO_SCRIPTS['uc-map-011'];
  /** A map coloured by the revenue of the data, with every figure, and two legends: one says what a height means. */
  const byValue = (steps: readonly VerbStep[], changed: Record<string, number> = {}): Project =>
    compileScript({
      ...DEMO_SCRIPTS['uc-map-011'],
      elements: [
        { id: 'europe', content: { ...scaled[0]!.content, regions: rowsOf('sales-by-country').map(({ code, revenue }) => ({ code, value: changed[String(code)] ?? revenue, ...(code === 'PT' ? {} : { figure: String(revenue) }) })) } },
        scaled[1],
        { id: 'explained', content: { ...scaled[1]!.content, heights: 'Height: revenue, from 0' } },
      ],
      scenes: [{ title: 'By value', steps: [tilt, ...steps] }],
    });
  const coloured = (legend: string): VerbStep => ({ verb: 'highlight', on: ['europe'], label: 'none', legend, line: 'Revenue by country.' });
  const up = (codes: readonly string[], rest: object = {}): VerbStep => ({ verb: 'highlight', on: codes.map((code) => country(code).id), raise: 'value', label: 'figure', line: 'Up they go.', ...rest }) as VerbStep;
  const FIVE = ['DE', 'FR', 'ES', 'IT', 'GB'];
  const valued = byValue([coloured('explained'), up(FIVE)]);
  const high = stillAfter(valued, 'Up they go');
  const revenueOf = (code: string): number => Number(valueOf('sales-by-country', code, 'revenue'));

  it('AC-MAP-010-1 after each of the three lines exactly the countries named so far are raised, and none before', () => {
    for (const line of ['These are our markets', 'Where did the money come from']) expect(raisedCodes(project, stillAfter(project, line)), line).toEqual([]);
    stills.forEach((still, index) => expect(raisedCodes(project, still), LINES[index]).toEqual(CODES.slice(0, index + 1).sort()));
  });

  it('AC-MAP-010-2 all raised countries are equally high on screen, within 1 px', () => {
    for (const still of stills) {
      const seen = seenFrame(project, still);
      const flat = { ...still, elements: still.elements.map(({ raise: _raise, ...each }) => each) };
      const low = seenFrame(project, flat);
      // How far the name went up with its country.
      const heights = raisedCodes(project, still).map((code) => onFrame(low, country(code).name).y - onFrame(seen, country(code).name).y);
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);
      expect(Math.min(...heights)).toBeGreaterThan(20);
    }
  });

  it('AC-MAP-010-3 each raised country shows its name and its revenue from the data, and no other country shows a figure', () => {
    expect(CODES.map(revenueOf)).toEqual([412, 368, 214]);
    stills.forEach((still, index) => {
      const raised = CODES.slice(0, index + 1);
      expect([shownCodes(project, still, 'name'), shownCodes(project, still, 'figure')]).toEqual([[...raised].sort(), [...raised].sort()]);
      for (const code of raised) {
        const { name, figure } = country(code);
        expect([opacityOf(still, name), opacityOf(still, figure), textOf(project, figure)]).toEqual([1, 1, String(revenueOf(code))]);
      }
    });
  });

  it('AC-MAP-010-4 name and figure stand on the top of the country at every moment in which they show, within 1 px', () => {
    let looked = 0;
    for (const line of LINES) {
      for (const { flat, frame, seconds } of seenInto(project, line)) {
        for (const code of CODES) {
          const { id, name, figure } = country(code);
          for (const label of [name, figure].filter((each) => opacityOf(flat, each) > 0)) {
            looked += 1;
            expect(apart(center(onFrame(frame, label)), placeOfLabel(project, flat, id, label)), `${label} at ${seconds} s`).toBeLessThanOrEqual(1);
          }
        }
      }
    }
    expect(looked).toBeGreaterThan(400);
  });

  it('AC-MAP-010-5 while a country rises its height only grows, and the countries raised before do not move', () => {
    LINES.forEach((line, index) => {
      const way = seenInto(project, line);
      const heights = way.map(({ flat }) => raiseOf(flat, country(CODES[index]!).id));
      expect([heights[0], onlyGrows(heights), new Set(heights).size > 20], line).toEqual([0, true, true]);
      for (const { id, name, figure } of CODES.slice(0, index).map(country)) for (const part of [id, name, figure]) expect(new Set(way.map(({ frame }) => boxOf(stateOf(frame, part)).join())).size, `${part}, ${line}`).toBe(1);
    });
  });

  it('AC-MAP-010-6 camera and tilt are the same in all three stills', () => {
    for (const still of stills) expect([still.camera, tiltOf(still)]).toEqual([stills[0]!.camera, 45]);
  });

  it('AC-MAP-010-7 by value, the heights on screen have the ratio of the values, and a country without data or a quiet one is not raised', () => {
    expect(raisedCodes(valued, high)).toEqual([...FIVE].sort());
    const seen = seenFrame(valued, high);
    const low = seenFrame(valued, { ...high, elements: high.elements.map(({ raise: _raise, ...each }) => each) });
    const heightOf = (code: string): number => onFrame(low, country(code).name).y - onFrame(seen, country(code).name).y;
    for (const one of FIVE) for (const other of FIVE) expect(Math.abs(heightOf(one) / heightOf(other) / (revenueOf(one) / revenueOf(other)) - 1), `${one} and ${other}`).toBeLessThanOrEqual(0.02);
    expect(valueOf('sales-by-country', 'IE', 'revenue')).toBeNull();
    expect(raiseOf(high, country('IE').id)).toBe(0);
    const some = stillAfter(byValue([up(['DE'])]), 'Up they go');
    expect(regionsOf(valued).filter(({ id }) => isQuiet(some, id) && raiseOf(some, id) > 0)).toEqual([]);
  });

  it('AC-MAP-010-8 by value, the country on the higher step of the colours is the higher one; each shows its figure, and the legend explains the height', () => {
    const colors = legendModel(valued, 'explained').steps.map(({ color }) => color);
    const steps = FIVE.map((code) => ({ code, step: colors.indexOf(regionPaint(valued, country(code).id).color), height: raiseOf(high, country(code).id) }));
    expect(new Set(steps.map(({ step }) => step)).size).toBeGreaterThan(1);
    expect(steps.every(({ step }) => step >= 0)).toBe(true);
    for (const one of steps) for (const other of steps) if (one.step > other.step) expect(one.height, `${one.code} over ${other.code}`).toBeGreaterThan(other.height);
    for (const code of FIVE) expect([opacityOf(high, country(code).figure), textOf(valued, country(code).figure)]).toEqual([1, String(revenueOf(code))]);
    expect([opacityOf(high, 'explained'), legendModel(valued, 'explained').heights]).toEqual([1, 'Height: revenue, from 0']);
  });

  it.each([
    ['without the figure', () => byValue([up(['DE'], { label: 'name' })]), 'a height by value needs its number'],
    ['under a legend without the line', () => byValue([coloured('legend'), up(['DE'])]), 'the legend "legend" does not say so'],
    ['before such a legend comes', () => byValue([up(['DE']), { verb: 'grow', group: ['legend'], lines: ['The scale.'] }]), 'the legend "legend" does not say so'],
    ['of a negative value', () => byValue([up(['IT'])], { IT: -3 }), 'a height starts from 0'],
    ['of a missing value', () => byValue([up(['IE'])]), 'has no value, so it has no height by value'],
    ['beside even heights', () => byValue([up(['DE'], { raise: 'even' }), up(['FR'])]), 'the raised countries must mean the same'],
  ])('AC-MAP-010-9 height by value %s is refused, with a reason', (_, build, reason) => {
    expect(build).toThrow(reason);
  });

  it.each([
    ['laid flat', { verb: 'tilt', map: 'europe', to: 0, line: 'Down again.' }],
    ['sent to a corner', { verb: 'decompose', from: 'europe', keep: ['europe-de'], into: 'corner', line: 'Down again.' }],
  ] as Array<[string, VerbStep]>)('AC-MAP-010-10 %s, the height of Germany is 0 at the end', (_, step) => {
    const way = wayInto(variantOf('uc-map-010', [tilt!, rising[0]!, step]), 'Down again');
    const heights = way.map(({ frame }) => raiseOf(frame, 'europe-de'));
    expect([heights[0], heights.at(-1)]).toEqual([36, 0]);
    expect(onlyGrows(heights.map((height) => -height))).toBe(true);
  });

  it('AC-MAP-010-11 into raised Germany, its height on screen stays the same within 2%, and the others go down', () => {
    const there = variantOf('uc-map-010', [tilt!, ...rising, { verb: 'zoom', into: 'europe-de', line: 'Into Germany.' }]);
    const way = seenInto(there, 'Into Germany');
    for (const { flat, frame, seconds } of way) {
      const low = seenFrame(there, { ...flat, elements: flat.elements.map(({ raise: _raise, ...each }) => each) });
      const height = onFrame(low, 'europe-de-name').y - onFrame(frame, 'europe-de-name').y;
      expect(Math.abs(height / (36 * Math.sin(Math.PI / 4)) - 1), `at ${seconds} s`).toBeLessThanOrEqual(0.02);
    }
    expect(raisedCodes(there, way[0]!.flat)).toEqual(['DE', 'ES', 'FR']);
    expect(raisedCodes(there, stillAfter(there, 'Into Germany'))).toEqual(['DE']);
  });
});
