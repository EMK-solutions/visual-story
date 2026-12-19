import { describe, expect, it } from 'vitest';
import { assembleFreeStory } from '../free/story';
import { DEFAULT_FONT_ID } from '../fonts';
import { estimateMeasurer, type Measuring } from '../measure';
import { bodyHeight } from '../text-lines';
import type { Project } from '../types';
import type { Box } from '../verbs/arrange';
import { perCharMeasurer } from './measurer-helpers';

/** TM P8.6, D5: a panel that grows on its height to hold its body, decided by the first picture that places it. */

type Json = Record<string, unknown>;

const MEASURERS: ReadonlyArray<[string, Measuring]> = [
  ['the estimate', { measurer: estimateMeasurer, font: DEFAULT_FONT_ID }],
  ['0.507 em per letter', { measurer: perCharMeasurer(0.507), font: DEFAULT_FONT_ID }],
];

/** The long-text fixture's `note-long` and `note-short` words. */
const LONG =
  'Each region sent its numbers on time. Two of them grew faster than planned, one held steady, and one fell behind because a large customer moved its orders to the spring. The plan for the next quarter keeps the targets and adds one more person in the north.';
const SHORT = 'Each region sent its numbers on time.';
const MIDDLE = 'Each region sent its numbers on time. Two of them grew faster than planned, and one held steady.';

const UNITS = { width: 1000, height: 300 };
const BODY = { x: 40, y: 40, width: 920, height: 120 };
/** The main leaf of the `main` template at unit 1. */
const MAIN = { width: 1760, height: 920 };
/** The share of main a note alone in its `center` takes, so the long words need more than its body's box. */
const SIZE = 0.6;

/** The fixture's `note` panel (1000 × 300, a body at 40, 40, 920 × 120) with `words`, as `type`. */
const note = (id: string, words: string, type = 'note'): Json => ({
  id,
  tone: 'neutral',
  content: { kind: 'panel', type, ...UNITS, paper: 'dark', children: [{ id: `${id}-words`, content: { kind: 'text', text: words, style: 'body', align: 'left' }, box: BODY }] },
});

const key = (id: string, extra: Json): Json => ({ id, title: id, kind: 'key', states: {}, ...extra });

function assembled(elements: Json[], snapshots: Json[], measuring: Measuring) {
  const segments = snapshots.map((_, index) => ({ id: `s${index + 1}`, text: `Picture ${index + 1}.` }));
  const beats = snapshots.map((snapshot, index) => ({ id: `b${index + 1}`, snapshotId: String(snapshot.id), speechSegmentId: `s${index + 1}` }));
  const transitions = snapshots.slice(1).map((snapshot, index) => ({ id: `t${index + 1}`, fromSnapshotId: String(snapshots[index]?.id), toSnapshotId: String(snapshot.id), durationSeconds: 1, ease: 'settle' }));
  const answer = { elements, snapshots, scenes: [{ id: 'main', title: 'Notes', beats }], transitions };
  const { project, faults } = assembleFreeStory(answer, segments, 'notes', { measurer: measuring.measurer });
  expect(project).not.toBeNull();
  const boxOf = (snapshotId: string, id: string): Box => {
    const state = (project as Project).story.snapshots.find((snapshot) => snapshot.id === snapshotId)?.states[id];
    return { x: state?.x ?? 0, y: state?.y ?? 0, width: state?.width ?? 0, height: state?.height ?? 0 };
  };
  return { faults, boxOf };
}

const bodyCut = (faults: readonly string[], id: string): boolean => faults.some((fault) => fault.includes('body text longer than its box') && fault.includes(`"${id}"`));
const alone = (id: string, extra: Json = {}): Json => key(id, { areas: { template: 'main' }, contents: { main: { arrange: 'center', ids: ['n'], size: SIZE } }, ...extra });

describe.each(MEASURERS)('a note that grows for its body (D5), %s', (_name, measuring) => {
  it('takes the height its body asks for, alone in center of main, and its body is not cut', () => {
    const { faults, boxOf } = assembled([note('n', LONG)], [alone('p1')], measuring);
    const cell = { width: MAIN.width * SIZE, height: MAIN.height * SIZE };
    const s0 = Math.min(cell.width / UNITS.width, cell.height / UNITS.height);
    const need = bodyHeight(measuring, LONG, BODY.width * s0) / s0;
    const expected = Math.min(cell.height, (UNITS.height + (need - BODY.height) / 0.5) * s0);
    expect(expected).toBeGreaterThan(UNITS.height * s0 + 1);
    expect(boxOf('p1', 'n').height).toBeCloseTo(expected, 6);
    expect(boxOf('p1', 'n').width).toBeCloseTo(UNITS.width * s0, 6);
    expect(bodyCut(faults, 'n-words')).toBe(false);
  });

  it('keeps its own shape for words that fit', () => {
    const { boxOf } = assembled([note('n', SHORT)], [alone('p1')], measuring);
    expect(boxOf('p1', 'n').height).toBeCloseTo(UNITS.height * ((MAIN.width * SIZE) / UNITS.width), 6);
  });

  it('keeps the height in units in a second picture with a closer camera', () => {
    const closer = alone('p2', { camera: { x: 480, y: 270, width: 960, height: 540 } });
    const { boxOf } = assembled([note('n', LONG)], [alone('p1'), closer], measuring);
    const ratio = (id: string): number => boxOf(id, 'n').height / boxOf(id, 'n').width;
    expect(ratio('p1')).toBeGreaterThan(UNITS.height / UNITS.width + 0.01);
    expect(ratio('p2')).toBeCloseTo(ratio('p1'), 9);
  });

  it('keeps the units the first picture decided, in a narrow cell, in a wider one after it', () => {
    const narrow = key('p1', { areas: { template: 'columns' }, contents: { a: { ids: ['n'] } } });
    const wide = key('p2', { areas: { template: 'aside-main' }, contents: { main: { ids: ['n'] } } });
    const both = assembled([note('n', MIDDLE)], [narrow, wide], measuring);
    const wideOnly = assembled([note('n', MIDDLE)], [wide], measuring);
    const ratio = (box: Box): number => box.height / box.width;
    expect(ratio(both.boxOf('p2', 'n'))).toBeCloseTo(ratio(both.boxOf('p1', 'n')), 9);
    expect(ratio(both.boxOf('p2', 'n'))).toBeGreaterThan(ratio(wideOnly.boxOf('p2', 'n')) + 0.01);
  });
});

describe.each(MEASURERS)('a note placed by a free picture\'s arrange (D5), %s', (_name, measuring) => {
  it('grows as in an area, and keeps that height in the next picture', () => {
    const area = { x: 80, y: 80, width: MAIN.width * SIZE, height: MAIN.height * SIZE };
    const free = (id: string): Json => key(id, { arrange: [{ ids: ['n'], layout: 'center', area }] });
    const { boxOf } = assembled([note('n', LONG)], [free('p1'), alone('p2')], measuring);
    const inArea = assembled([note('n', LONG)], [alone('p1')], measuring).boxOf('p1', 'n');
    expect(boxOf('p1', 'n').width).toBeCloseTo(inArea.width, 6);
    expect(boxOf('p1', 'n').height).toBeCloseTo(inArea.height, 6);
    expect(boxOf('p2', 'n').height).toBeCloseTo(inArea.height, 6);
  });
});

describe.each(MEASURERS)('cards and tiles with a body in a spread row (D5), %s', (_name, measuring) => {
  const row = (type: string) => assembled(['a', 'b', 'c'].map((id) => note(id, LONG, type)), [key('p1', { areas: { template: 'main' }, contents: { main: { arrange: 'row', ids: ['a', 'b', 'c'] } } })], measuring);

  it('lets a card take the row\'s height, its body whole', () => {
    const { faults, boxOf } = row('card');
    for (const id of ['a', 'b', 'c']) {
      expect(boxOf('p1', id).height).toBeCloseTo(MAIN.height, 6);
      expect(bodyCut(faults, `${id}-words`)).toBe(false);
    }
  });

  it('keeps a tile at its shape, its body cut', () => {
    const { faults, boxOf } = row('tile');
    const cell = (MAIN.width - 2 * 40) / 3;
    expect(boxOf('p1', 'a').height).toBeCloseTo((cell / UNITS.width) * UNITS.height, 6);
    expect(bodyCut(faults, 'a-words')).toBe(true);
  });
});
