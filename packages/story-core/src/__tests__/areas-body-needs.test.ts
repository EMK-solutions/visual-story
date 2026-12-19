import { describe, expect, it } from 'vitest';
import { contentNeeds } from '../areas/needs';
import type { AreaContents, AreaRole } from '../areas/types';
import { assembleFreeStory } from '../free/story';
import type { Measuring } from '../measure';
import { BODY_LINE, bodyHeight } from '../text-lines';
import type { Element } from '../types';
import { naturalSize } from '../verbs/children';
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

describe('a body alone in its entry (TM P6.2)', () => {
  const alone = (measuring?: Measuring, words = LONG) => need({ footer: { ids: ['b'] } }, [body('b', words)], measuring);

  it('needs its wrapped height at the leaf width with a real measurer', () => {
    expect(alone(m)('footer', 'height', 560)).toBe(81);
    expect(alone(m)('footer', 'height', 300)).toBe(162);
  });

  it('keeps one line of the role with the estimate', () => {
    expect(alone()('footer', 'height', 560)).toBe(31.32867132867133);
  });

  it('needs its words on one line, at most 560 wide, with a real measurer', () => {
    expect(alone(m, 'Short words')('footer', 'width')).toBe(165);
    expect(alone(m)('footer', 'width')).toBe(560);
  });

  it('keeps its one-line width with the estimate', () => {
    expect(alone(undefined, 'Short words')('footer', 'width')).toBe(231);
    expect(alone()('footer', 'width')).toBe(1144);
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

/** 256 letters: three lines across a 1760-wide footer with `m`, more than one footer line. */
const SUMMARY =
  'Each region sent its numbers on time. Two of them grew faster than planned, one held steady, and one fell behind because a large customer moved its orders to the spring. The plan for the next quarter keeps the targets and adds one more person in the north.';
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
