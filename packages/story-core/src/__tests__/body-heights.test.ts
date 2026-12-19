import { describe, expect, it } from 'vitest';
import { loneTextBox } from '../areas/leaf-fit';
import { arranged } from '../free/arrange';
import { assembleFreeStory, type FreeStoryOptions } from '../free/story';
import { ESTIMATE_MEASURING, type Measuring } from '../measure';
import { BODY_LINE, bodyHeight } from '../text-lines';
import type { Element } from '../types';
import { naturalSize } from '../verbs/children';
import { perCharMeasurer } from './measurer-helpers';

const m: Measuring = { measurer: perCharMeasurer(0.5), font: 'inter' };
/** Sixty characters: two lines at 560 with `m`. */
const LONG = 'Revenue grew in every region we serve, quarter after quarter';
const body: Element = { id: 'b', content: { kind: 'text', text: LONG, style: 'body', align: 'left' } };
const second: Element = { ...body, id: 'c' };
const AREA = { x: 0, y: 0, width: 560, height: 300 };

describe('a body alone in a leaf (TM P6.1)', () => {
  it('takes the height of its wrapped lines with a real measurer, centred', () => {
    expect(loneTextBox(body, AREA, 'main', 1, 1, false, m)).toEqual({ x: 0, y: 109.5, width: 560, height: 81 });
  });

  it('is at most as high as its leaf', () => {
    expect(loneTextBox(body, { ...AREA, height: 60 }, 'main', 1, 1, false, m)).toEqual({ x: 0, y: 0, width: 560, height: 60 });
  });

  it('takes its wrapped lines with the estimate too (TM P6.2b)', () => {
    // before P6.2b: { x: 0, y: 134.3339114865999, width: 560, height: 31.3321770268002 } (one line of letters)
    expect(loneTextBox(body, AREA, 'main', 1, 1, false)).toEqual({ x: 0, y: 109.5, width: 560, height: 81 });
  });
});

/** D10's `summary`: 256 letters, three lines across 1760. */
const S =
  'Each region sent its numbers on time. Two of them grew faster than planned, one held steady, and one fell behind because a large customer moved its orders to the spring. The plan for the next quarter keeps the targets and adds one more person in the north.';
const MAIN = { x: 80, y: 230, width: 1760, height: 770 };
const lone = (words: string, measuring?: Measuring) => loneTextBox({ ...body, content: { kind: 'text', text: words, style: 'body', align: 'left' } }, MAIN, 'main', 1, 1, false, measuring);

describe('a body alone in a leaf on the server (TM P6.2b)', () => {
  it('gives a 256-letter body three lines with the estimate and with a real measurer', () => {
    // before P6.2b, estimate: { x: 80, y: 603.2585259112984, width: 1760, height: 23.482948177403003 } (one line, letterWidth 74 948 at 1000)
    expect(lone(S)).toEqual({ x: 80, y: 554.25, width: 1760, height: 121.5 });
    expect(lone(S, { measurer: perCharMeasurer(0.507), font: 'inter' })).toEqual({ x: 80, y: 554.25, width: 1760, height: 121.5 });
  });

  it('gives a short body one line of 40.5 with the estimate', () => {
    // before P6.2b: { x: 80, y: 560, width: 1760, height: 110 } (the role's line)
    expect(lone('Weekly numbers')).toEqual({ x: 80, y: 594.75, width: 1760, height: 40.5 });
  });
});

describe('a body in arranged cells (TM P6.1)', () => {
  const center = (align?: 'start') => arranged({}, [{ ids: ['b'], layout: 'center', area: AREA, ...(align ? { align } : {}) }], [body], undefined, new Map(), m).b;

  it('takes the cell width and its wrapped height with a real measurer', () => {
    expect(center()).toEqual({ x: 0, y: 109.5, width: 560, height: 81, opacity: 1 });
    expect(center('start')).toMatchObject({ y: 0, height: 81 });
  });

  it('gives each body of a row its cell and its height', () => {
    const placed = arranged({}, [{ ids: ['b', 'c'], layout: 'row', area: { x: 0, y: 0, width: 1140, height: 300 }, gap: 20 }], [body, second], undefined, new Map(), m);
    expect(placed.b).toEqual({ x: 0, y: 109.5, width: 560, height: 81, opacity: 1 });
    expect(placed.c).toEqual({ x: 580, y: 109.5, width: 560, height: 81, opacity: 1 });
  });

  it('fills its cell with fit: fill', () => {
    expect(arranged({}, [{ ids: ['b'], layout: 'center', area: AREA, fit: 'fill' }], [body], undefined, new Map(), m).b).toEqual({ ...AREA, opacity: 1 });
  });

  it('keeps the natural 560 × 120 scaled into its cell with the estimate', () => {
    expect(arranged({}, [{ ids: ['b'], layout: 'center', area: AREA }], [body]).b).toEqual({ x: 0, y: 90, width: 560, height: 120, opacity: 1 });
    const row = arranged({}, [{ ids: ['b', 'c'], layout: 'row', area: { x: 0, y: 0, width: 1140, height: 300 }, gap: 20 }], [body, second]);
    expect(row.b).toEqual({ x: 0, y: 90, width: 560, height: 120, opacity: 1 });
    expect(row.c).toEqual({ x: 580, y: 90, width: 560, height: 120, opacity: 1 });
  });
});

describe('the natural size of a body (TM P6.1)', () => {
  it('is 560 wide and as high as its lines with a real measurer, 120 with the estimate', () => {
    expect(naturalSize(body, [body], m)).toEqual({ width: 560, height: 81 });
    expect(naturalSize(body, [body])).toEqual({ width: 560, height: 120 });
  });
});

const ANSWER = {
  elements: [
    { id: 'title', content: { kind: 'text', text: 'Plan', style: 'title' } },
    { id: 'b', content: { kind: 'text', text: LONG, style: 'body', align: 'left' } },
  ],
  snapshots: [{ id: 'p1', title: 'p1', kind: 'key', states: {}, areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { ids: ['b'] } } }],
  scenes: [{ id: 'one', title: 'One', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
  transitions: [],
};
const bodyIn = (options: FreeStoryOptions) => assembleFreeStory(ANSWER, [{ id: 's1', text: 'Here is the plan.' }], 'story', options).project?.story.snapshots.find(({ id }) => id === 'p1')?.states.b;

describe('a body alone in main, assembled (TM P6.1)', () => {
  it('takes whole lines with a real measurer', () => {
    const box = bodyIn({ measurer: perCharMeasurer(0.5), font: 'inter' });
    expect(box).toBeDefined();
    expect(box?.height).toBe(bodyHeight(m, LONG, box?.width ?? 0));
    expect((box?.height ?? 0) % BODY_LINE).toBe(0);
  });

  it('takes whole lines with the estimate too (TM P6.2b)', () => {
    // before P6.2b: { x: 80, y: 565.7637218150282, width: 1760, height: 98.47255636994349, opacity: 1 } (one line of letters)
    const box = bodyIn({});
    expect(box?.height).toBe(bodyHeight(ESTIMATE_MEASURING, LONG, box?.width ?? 0));
    expect((box?.height ?? 0) % BODY_LINE).toBe(0);
  });
});

describe('a 256-letter body alone in main, assembled with the estimate (TM P6.2b)', () => {
  const answer = { ...ANSWER, elements: [ANSWER.elements[0], { id: 'b', content: { kind: 'text', text: S, style: 'body', align: 'left' } }] };
  const result = assembleFreeStory(answer, [{ id: 's1', text: 'Here is the plan.' }], 'story', {});

  it('stores three lines and raises no fault for it', () => {
    // before P6.2b: a box 23.48 high and "text too small to read" naming "b"
    expect(result.project?.story.snapshots.find(({ id }) => id === 'p1')?.states.b).toMatchObject({ width: 1760, height: 121.5 });
    expect(result.faults.join(' ')).not.toContain('too small');
    expect(result.faults.join(' ')).not.toContain('"b"');
  });
});
