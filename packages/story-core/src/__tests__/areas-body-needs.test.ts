import { describe, expect, it } from 'vitest';
import { contentNeeds } from '../areas/needs';
import type { AreaContents, AreaRole } from '../areas/types';
import { assembleFreeStory } from '../free/story';
import type { Measuring } from '../measure';
import { BODY_LINE, bodyHeight } from '../text-lines';
import type { Element } from '../types';
import { naturalSize } from '../verbs/children';
import { lineEms } from '../verbs/letters';
import { perCharMeasurer } from './measurer-helpers';

const m: Measuring = { measurer: perCharMeasurer(0.5), font: 'inter' };
/** Sixty characters: two lines at 560 with `m` (15 px a letter). */
const LONG = 'Revenue grew in every region we serve, quarter after quarter';
const body = (id: string, words = LONG): Element => ({ id, content: { kind: 'text', text: words, style: 'body', align: 'left' } });
const icon: Element = { id: 'star', content: { kind: 'icon', icon: 'lucide:star' } };
const title: Element = { id: 'title', content: { kind: 'text', text: 'Quarterly review', style: 'title' } };
const ROLES: [string, AreaRole][] = [
  ['header', 'header'],
  ['main', 'main'],
  ['footer', 'footer'],
];
const need = (contents: Record<string, AreaContents>, elements: readonly Element[], measuring?: Measuring) =>
  contentNeeds({ contents, roles: new Map(ROLES), elements, sizes: new Map(), unit: 1, ...(measuring ? { measuring } : {}) });

/** 256 letters: three lines across a 1760-wide footer with `m`, more than one footer line. */
const SUMMARY =
  'Each region sent its numbers on time. Two of them grew faster than planned, one held steady, and one fell behind because a large customer moved its orders to the spring. The plan for the next quarter keeps the targets and adds one more person in the north.';
describe('a body alone in its entry (TM P6.2)', () => {
  const alone = (measuring?: Measuring, words = LONG) => need({ footer: { ids: ['b'] } }, [body('b', words)], measuring);

  it('needs its wrapped height at the leaf width with a real measurer', () => {
    expect(alone(m)('footer', 'height', 560)).toBe(81);
    expect(alone(m)('footer', 'height', 300)).toBe(162);
  });

  it('needs its wrapped height with the estimate too (TM P6.2b)', () => {
    // before P6.2b: 31.32867132867133 (one line of the footer, scaled to fit 560)
    expect(alone()('footer', 'height', 560)).toBe(81);
  });

  it('needs its words on one line, at most 560 wide, with a real measurer', () => {
    expect(alone(m, 'Short words')('footer', 'width')).toBe(165);
    expect(alone(m)('footer', 'width')).toBe(560);
  });

  it('needs its one-line body width, at most 560, with the estimate too (TM P6.2b)', () => {
    // before P6.2b: 231 and 1144 (one line of the footer's height)
    expect(alone(undefined, 'Short words')('footer', 'width')).toBe(Math.min(560, lineEms('Short words') * 30));
    expect(alone(undefined, 'Short words')('footer', 'width')).toBeCloseTo(184.8, 6);
    expect(alone()('footer', 'width')).toBe(560);
  });

  it('gives a 256-letter body three lines across 1760 with the estimate and with a real measurer (TM P6.2b)', () => {
    const summary = (measuring?: Measuring) => need({ main: { ids: ['s'] } }, [body('s', SUMMARY)], measuring)('main', 'height', 1760);
    // before P6.2b, estimate: 23.48089751364463 (one line of letters scaled to fit 1760)
    expect(summary()).toBe(121.5);
    expect(summary({ measurer: perCharMeasurer(0.507), font: 'inter' })).toBe(121.5);
  });
});

describe('bodies in arranged entries (TM P6.2)', () => {
  const bodies = ['a', 'b', 'c', 'd'].map((id) => body(id));

  it('gives each body of a row the width of its cell', () => {
    expect(need({ main: { arrange: 'row', ids: ['a', 'b'] } }, bodies, m)('main', 'height', 1160)).toBe(81);
  });

  it('stacks the bodies of a column with their gap', () => {
    expect(need({ main: { arrange: 'column', ids: ['a', 'b'] } }, bodies, m)('main', 'height', 560)).toBe(202);
  });

  it('counts the rows of a grid', () => {
    expect(need({ main: { arrange: 'grid', columns: 2, ids: ['a', 'b', 'c', 'd'] } }, bodies, m)('main', 'height', 1160)).toBe(202);
  });

  it('scales any other element to its cell beside a body', () => {
    const own = naturalSize(icon, [icon], m);
    const iconHeight = own.height * Math.min(1, 560 / own.width);
    expect(need({ main: { arrange: 'row', ids: ['a', 'star'] } }, [...bodies, icon], m)('main', 'height', 1160)).toBe(Math.max(81, iconHeight));
  });

  it('needs the widest of a body and an icon in a column', () => {
    const iconWidth = naturalSize(icon, [icon], m).width;
    const contents = { main: { arrange: 'column' as const, ids: ['short', 'star'] } };
    expect(need(contents, [body('short', 'Short words'), icon], m)('main', 'width')).toBe(Math.max(165, iconWidth));
    expect(need(contents, [body('short', 'Short words'), icon])('main', 'width')).toBe(397);
  });

  it('measures an entry without a body as before', () => {
    // The numbers of base for this entry with `m`: no body, so today's path.
    const needs = need({ main: { arrange: 'row', ids: ['title', 'star'] } }, [title, icon], m);
    expect(needs('main', 'height', 900)).toBe(200);
    expect(needs('main', 'width')).toBe(742);
  });
});

const ANSWER = {
  elements: [
    { id: 'title', content: { kind: 'text', text: 'Plan', style: 'title' } },
    { id: 'star', content: { kind: 'icon', icon: 'lucide:star' } },
    { id: 'note', content: { kind: 'text', text: SUMMARY, style: 'body', align: 'left' } },
  ],
  snapshots: [
    {
      id: 'p1',
      title: 'p1',
      kind: 'key',
      states: {},
      areas: { template: 'header-main-footer' },
      contents: { header: { ids: ['title'] }, main: { ids: ['star'] }, footer: { ids: ['note'] } },
    },
  ],
  scenes: [{ id: 'one', title: 'One', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
  transitions: [],
};

describe('an auto footer holding a body, assembled (TM P6.2)', () => {
  it('is as high as the body lines need with a real measurer', () => {
    const result = assembleFreeStory(ANSWER, [{ id: 's1', text: 'Here is the plan.' }], 'story', { measurer: perCharMeasurer(0.5), font: 'inter' });
    const box = result.project?.story.snapshots.find(({ id }) => id === 'p1')?.states.note;
    expect(box).toBeDefined();
    expect(box?.height).toBe(bodyHeight(m, SUMMARY, box?.width ?? 0));
    expect((box?.height ?? 0) % BODY_LINE).toBe(0);
    expect(box?.height).toBeGreaterThan(BODY_LINE);
  });
});

/** A lone body in a footer with `size` (TM P6.fix, B3): its need is the box `loneTextBox` gets, over the share. */
describe('a lone body with size in an auto row (TM P6.fix)', () => {
  const WAYS: ReadonlyArray<[string, Measuring | undefined]> = [
    ['the estimate', undefined],
    ['a per-character measurer', m],
  ];
  const sized = (size: number, measuring?: Measuring) => need({ footer: { arrange: 'center', ids: ['b'], size } }, [body('b', SUMMARY)], measuring);
  const answer = (size: number) => ({
    title: 'Size',
    elements: [title, icon, body('b', SUMMARY)],
    snapshots: [{ id: 'p1', title: 'One', kind: 'key', states: {}, areas: { template: 'header-main-footer' }, contents: { header: { ids: ['title'] }, main: { ids: ['star'] }, footer: { arrange: 'center', ids: ['b'], size } } }],
    scenes: [{ id: 'main', title: 'S', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
    transitions: [],
  });

  it.each(WAYS)('wraps at the share of the leaf and needs its height over the share, with %s', (_name, measuring) => {
    // Before P6.fix: the need ignored `size` (the body's height at 1760), so the body was cut in its smaller box.
    expect(sized(0.8, measuring)('footer', 'height', 1760)).toBe(121.5 / 0.8); // 3 lines at 1408
    expect(sized(0.5, measuring)('footer', 'height', 1760)).toBe(202.5 / 0.5); // 5 lines at 880
  });

  it.each(WAYS)('places the body whole, with no fault naming it, with %s', (_name, measuring) => {
    for (const size of [0.8, 0.5]) {
      const result = assembleFreeStory(answer(size), [{ id: 's1', text: 'A long body in a footer.' }], 'size', measuring ?? {});
      const box = result.project?.story.snapshots[0]?.states.b;
      expect(box?.width).toBe(1760 * size);
      expect(box?.height).toBe(size === 0.8 ? 121.5 : 202.5);
      expect(result.faults.filter((fault) => fault.includes('"b"'))).toEqual([]);
    }
  });
});
