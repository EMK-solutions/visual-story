import { describe, expect, it } from 'vitest';
import { CORNERS, compileScript, projectOutlines, stateAt, type Corner } from '../../index';
import type { FrameState } from '../../types';
import { center } from '../../verbs/arrange';
import { overlaps } from '../../verbs/free-space';
import type { VerbStep } from '../../verbs/script';
import { DEMO_SCRIPTS, demo, stepsOf, variantOf } from './demo-scripts';
import {
  WHOLE_FRAME,
  allStills,
  boxOf,
  country,
  endOfLine,
  highlightOf,
  isFullStrength,
  isInside,
  looksOf,
  moments,
  onFrame,
  opacityOf,
  regionsOf,
  shownNumber,
  startOf,
  stateOf,
  stillAfter,
  valueOf,
  wayInto,
} from './maps-helpers';

const NUMBERS = ['revenue', 'margin', 'growth'] as const;
const [FR, DE, CH, LU] = [country('FR'), country('DE'), country('CH'), country('LU')];
type Country = ReturnType<typeof country>;
/** Both cases start with these two lines. */
const [LIT, DETAIL] = ['France is one of our largest markets', 'in detail'];
const figuresOf = (code: string): number[] => NUMBERS.map((column) => Number(valueOf('sales-by-country', code, column)));
const ratioOf = (frame: FrameState, id: string): number => stateOf(frame, id).width / stateOf(frame, id).height;

/** "In the corner" in the criteria, for a country and its name. */
function expectInCorner(frame: FrameState, { id, name }: Country, corner: Corner): void {
  for (const each of [id, name]) {
    const { x, y, width, height } = onFrame(frame, each);
    const [right, bottom] = [WHOLE_FRAME.width - x - width, WHOLE_FRAME.height - y - height];
    expect(Math.min(x, y, right, bottom), `${each} from the edges`).toBeGreaterThanOrEqual(40);
    expect(corner.endsWith('right') ? x : right, `${each} in its half`).toBeGreaterThanOrEqual(WHOLE_FRAME.width / 2);
    expect(corner.startsWith('top') ? bottom : y, `${each} in its quarter`).toBeGreaterThanOrEqual((WHOLE_FRAME.height * 3) / 4);
  }
  // As large as fits, so one of the two is reached, up to a rounding error.
  expect(onFrame(frame, id).width).toBeLessThanOrEqual(260 + 1e-6);
  expect(onFrame(frame, id).height).toBeLessThanOrEqual(200 + 1e-6);
}

/** Neither the country, its name nor a number that shows touches another one, and all are inside the frame. */
function expectClear(frame: FrameState, { id, name }: Country): void {
  const ids = [id, name, ...NUMBERS.filter((number) => opacityOf(frame, number) > 0)];
  for (const [index, one] of ids.entries()) {
    expect(isInside(onFrame(frame, one), WHOLE_FRAME), one).toBe(true);
    for (const other of ids.slice(index + 1)) expect(overlaps(onFrame(frame, one), onFrame(frame, other)), `${one} and ${other}`).toBe(false);
  }
}

describe('UC-MAP-004: a country leaves the map and becomes the legend', () => {
  const project = demo('uc-map-004');
  const [onMap, landed] = [stillAfter(project, LIT), stillAfter(project, DETAIL)];
  const way = wayInto(project, DETAIL);
  const landing = way.at(-1)!.seconds;
  const LINES = ['368 million', 'margin of 19.6', 'grew by 3.2'] as const;
  const end = endOfLine(project, LINES[2]);
  const [lightFrance, toCorner, numbers] = stepsOf('uc-map-004') as [VerbStep, Extract<VerbStep, { verb: 'decompose' }>, VerbStep];

  it('AC-MAP-004-1 France is the same element on the map and in the corner, at full strength at every moment of the move', () => {
    expect(regionsOf(project).filter(({ code }) => code === 'FR').map(({ id }) => id)).toEqual([FR.id]);
    for (const { frame, seconds } of way) expect(isFullStrength(frame, FR.id), `at ${seconds} s`).toBe(true);
    expect(boxOf(stateOf(landed, FR.id))).not.toEqual(boxOf(stateOf(onMap, FR.id)));
  });

  it('AC-MAP-004-2 at every moment of the move France has the proportions it has on the map, within 1%', () => {
    for (const { frame, seconds } of way) expect(Math.abs(ratioOf(frame, FR.id) / ratioOf(onMap, FR.id) - 1), `at ${seconds} s`).toBeLessThanOrEqual(0.01);
  });

  it('AC-MAP-004-3 after "in detail" France is in the corner top-left', () => {
    expect(isFullStrength(landed, FR.id)).toBe(true);
    expectInCorner(landed, FR, 'top-left');
  });

  it('AC-MAP-004-4 in the corner the name stands beside France, at most 40 px away and without touching it', () => {
    const [land, name] = [onFrame(landed, FR.id), onFrame(landed, FR.name)];
    expect([opacityOf(landed, FR.name), overlaps(land, name)]).toEqual([1, false]);
    const gap = Math.max(land.x - name.x - name.width, name.x - land.x - land.width);
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThanOrEqual(40);
    // Beside it, not above or below.
    expect(center(name).y).toBeGreaterThan(land.y);
    expect(center(name).y).toBeLessThan(land.y + land.height);
  });

  it('AC-MAP-004-5 the map and all other countries are gone by the middle of the move and stay away while France is in the corner', () => {
    const others = ['europe', ...regionsOf(project).map(({ id }) => id).filter((id) => id !== FR.id)];
    expect(others).toHaveLength(13);
    const later = moments(way[30]!.seconds, end).filter((_, index) => index % 6 === 0);
    for (const seconds of [...later, end]) expect(others.filter((id) => opacityOf(stateAt(project, seconds), id) > 0), `at ${seconds} s`).toEqual([]);
  });

  it('AC-MAP-004-6 no number starts before France lands', () => {
    for (const id of NUMBERS) expect(startOf(project, id, 'opacity'), id).toBeGreaterThanOrEqual(landing);
  });

  it('AC-MAP-004-7 the numbers end at the revenue, margin and growth of France in the data, each before its line ends', () => {
    expect(figuresOf('FR')).toEqual([368, 19.6, 3.2]);
    for (const [index, id] of NUMBERS.entries()) {
      const done = endOfLine(project, LINES[index]!);
      for (const seconds of [done - 0.1, done, end]) {
        const frame = stateAt(project, seconds);
        expect([id, opacityOf(frame, id), shownNumber(frame, id)]).toEqual([id, 1, figuresOf('FR')[index]]);
      }
    }
  });

  it('AC-MAP-004-8 in every still with numbers nothing overlaps, and all is inside the frame', () => {
    for (const [index, line] of LINES.entries()) {
      const still = stillAfter(project, line);
      expect(NUMBERS.filter((id) => opacityOf(still, id) > 0)).toEqual(NUMBERS.slice(0, index + 1));
      expectClear(still, FR);
    }
    expect(allStills(project)).toHaveLength(3 + LINES.length);
  });

  it('AC-MAP-004-9 from the landing on France and its name do not move', () => {
    const places = (frame: FrameState) => [frame.camera, ...[FR.id, FR.name].map((id) => boxOf(stateOf(frame, id)))];
    for (const seconds of moments(landing, end)) expect(places(stateAt(project, seconds)), `at ${seconds} s`).toEqual(places(landed));
  });

  it('AC-MAP-004-18 with a flag, every still and every move is as without it, and France has its flag', () => {
    const script = DEMO_SCRIPTS['uc-map-004'];
    const [europe, ...rest] = script.elements;
    const regions = (europe as { content: { regions: Array<string | { code: string; flag?: true }> } }).content.regions;
    const plain = compileScript({ ...script, elements: [{ ...europe, content: { ...europe!.content, regions: regions.map((each) => (typeof each === 'string' ? each : each.code)) } }, ...rest] } as Parameters<typeof compileScript>[0]);
    const flagged = ({ story }: typeof plain): string[] => story.elements.filter(({ content }) => content.kind === 'map-region' && content.flag).map(({ id }) => id);
    expect([flagged(demo('uc-map-004')), flagged(plain)]).toEqual([[FR.id], []]);
    expect(demo('uc-map-004').story.snapshots).toEqual(plain.story.snapshots);
    expect(demo('uc-map-004').story.transitions).toEqual(plain.story.transitions);
  });

  it.each(CORNERS.filter((corner) => corner !== 'top-left'))('AC-MAP-004-10 in the corner %s France stands there, and the numbers overlap neither France nor its name', (at) => {
    const there = variantOf('uc-map-004', [lightFrance, { ...toCorner, at }, numbers]);
    for (const line of [DETAIL, ...LINES]) {
      expectInCorner(stillAfter(there, line), FR, at);
      expectClear(stillAfter(there, line), FR);
    }
    expect(NUMBERS.map((id) => opacityOf(stillAfter(there, LINES[2]), id))).toEqual([1, 1, 1]);
  });

  it('AC-MAP-004-11 after a zoom into Switzerland it stays inside the frame all the way and ends in the corner', () => {
    const there = variantOf('uc-map-004', [{ verb: 'zoom', into: CH.id, others: 'fade', line: 'Closer to Switzerland.' }, { ...toCorner, keep: [CH.id] }]);
    const leaving = wayInto(there, DETAIL);
    expect(leaving[0]!.frame.camera.width).toBeLessThan(WHOLE_FRAME.width / 2);
    for (const { frame, seconds } of leaving) expect(isInside(onFrame(frame, CH.id), WHOLE_FRAME), `at ${seconds} s`).toBe(true);
    expectInCorner(stillAfter(there, DETAIL), CH, 'top-left');
  });

  it('AC-MAP-004-12 Luxembourg is in the corner, larger than on the map, and the story loads the fine outlines', () => {
    const there = variantOf('uc-map-004', [{ verb: 'highlight', on: [LU.id], line: 'The smallest is Luxembourg.' }, { ...toCorner, keep: [LU.id] }]);
    expectInCorner(stillAfter(there, DETAIL), LU, 'top-left');
    expect(onFrame(stillAfter(there, DETAIL), LU.id).width).toBeGreaterThan(onFrame(stillAfter(there, 'Luxembourg'), LU.id).width);
    expect(projectOutlines(there)).toEqual([{ mapId: 'western-europe', detail: 'fine' }]);
  });

  it('AC-MAP-004-13 back onto the map, the camera and every visible element are as in the still with France lit', () => {
    const there = variantOf('uc-map-004', [lightFrance, toCorner, numbers, { verb: 'recompose', into: 'europe', line: 'Back on the map.' }]);
    expect(looksOf(stillAfter(there, 'Back on the map'))).toEqual(looksOf(stillAfter(there, LIT)));
    expect(looksOf(stillAfter(there, LIT))).toEqual(looksOf(onMap));
  });
});

describe('UC-MAP-005: same picture, next country', () => {
  const project = demo('uc-map-005');
  const [FRANCE, GERMANY, AGAIN] = ['We made 368 million', 'Germany is larger', 'And France once more'] as const;
  const [before, after] = [stillAfter(project, FRANCE), stillAfter(project, GERMANY)];
  /** Both changes: from France to Germany and back. */
  const changes = [...wayInto(project, GERMANY), ...wayInto(project, AGAIN)];

  it('AC-MAP-005-1 after the line about Germany it is in the corner at full strength with its name, and France is gone', () => {
    expect([isFullStrength(after, DE.id), opacityOf(after, DE.name)]).toEqual([true, 1]);
    expectInCorner(after, DE, 'top-left');
    expect(overlaps(onFrame(after, DE.id), onFrame(after, DE.name))).toBe(false);
    expect([opacityOf(after, FR.id), opacityOf(after, FR.name)]).toEqual([0, 0]);
  });

  it('AC-MAP-005-2 after that line the numbers are those of Germany in the data', () => {
    expect(figuresOf('DE')).toEqual([412, 18.2, 4.1]);
    expect(NUMBERS.map((id) => [opacityOf(after, id), shownNumber(after, id)])).toEqual(figuresOf('DE').map((value) => [1, value]));
  });

  it('AC-MAP-005-3 the boxes of the numbers are the same at every moment, from the first still with three numbers to the last', () => {
    expect(NUMBERS.map((id) => opacityOf(before, id))).toEqual([1, 1, 1]);
    const places = (frame: FrameState) => [frame.camera, ...NUMBERS.map((id) => boxOf(stateOf(frame, id)))];
    for (const seconds of moments(endOfLine(project, FRANCE), endOfLine(project, AGAIN))) expect(places(stateAt(project, seconds)), `at ${seconds} s`).toEqual(places(before));
  });

  it('AC-MAP-005-4 each number goes in one direction from the old to the new value and is there before the line ends', () => {
    const [from, to] = [endOfLine(project, FRANCE), endOfLine(project, GERMANY)];
    const frames = moments(from, to - 0.1).map((seconds) => stateAt(project, seconds));
    for (const [index, id] of NUMBERS.entries()) {
      const [france, germany] = [figuresOf('FR')[index], figuresOf('DE')[index]];
      const values = frames.map((frame) => shownNumber(frame, id));
      const direction = id === 'margin' ? -1 : 1;
      expect([values[0], values.at(-1)]).toEqual([france, germany]);
      values.slice(1).forEach((value, part) => expect((value - values[part]!) * direction, `${id} at part ${part + 1}`).toBeGreaterThanOrEqual(0));
    }
  });

  it('AC-MAP-005-5 at every moment of the change the opacity of both countries adds up to at least 0.9', () => {
    for (const { frame, seconds } of changes) expect(opacityOf(frame, FR.id) + opacityOf(frame, DE.id), `at ${seconds} s`).toBeGreaterThanOrEqual(0.9);
  });

  it('AC-MAP-005-6 at no moment of the change do both names have an opacity above 0.2', () => {
    for (const { frame, seconds } of changes) expect(Math.min(opacityOf(frame, FR.name), opacityOf(frame, DE.name)), `at ${seconds} s`).toBeLessThanOrEqual(0.2);
  });

  it('AC-MAP-005-7 Germany has the proportions it has on the map, within 1%, whenever it shows', () => {
    const onMap = ratioOf(stillAfter(project, LIT), DE.id);
    const showing = [after, ...changes.map(({ frame }) => frame)].filter((frame) => opacityOf(frame, DE.id) > 0);
    expect(showing.length).toBeGreaterThan(60);
    for (const frame of showing) expect(Math.abs(ratioOf(frame, DE.id) / onMap - 1), `at ${frame.timeSeconds} s`).toBeLessThanOrEqual(0.01);
  });

  it('AC-MAP-005-8 after "And France once more" every visible element is as in the still before Germany', () => {
    expect(looksOf(stillAfter(project, AGAIN))).toEqual(looksOf(before));
  });

  it('AC-MAP-005-9 back onto the map after Germany, both countries are in their places, and the map is as before France left', () => {
    const there = variantOf('uc-map-005', [...stepsOf('uc-map-005').slice(0, 4), { verb: 'recompose', into: 'europe', line: 'Back on the map.' }]);
    const [left, back] = [stillAfter(there, LIT), stillAfter(there, 'Back on the map')];
    const places = (frame: FrameState) => [frame.camera, stateOf(frame, 'europe').dim ?? 0, ...['europe', FR.id, DE.id].map((id) => [id, boxOf(stateOf(frame, id)), opacityOf(frame, id), highlightOf(frame, id)])];
    expect(places(back)).toEqual(places(left));
    expect(NUMBERS.filter((id) => opacityOf(back, id) > 0)).toEqual([]);
  });
});
