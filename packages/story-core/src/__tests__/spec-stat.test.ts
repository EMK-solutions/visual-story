import { describe, expect, it, vi } from 'vitest';
import { resolveTimeline, stateAt } from '../timeline';
import type { HoldSegment } from '../types';
import { castSpec } from '../verbs/spec-cast';
import { parseStat, formatStat } from '../verbs/stat-value';
import { countsUp } from '../verbs/counting';
import { measureStat } from '../verbs/stat-size';
import { keptIssues } from '../verbs/revise-spec';
import { projectOf, resultOf, specOf, statsOf, statStates } from './stat-helpers';

// The caption belongs to another track: here it is built, as a stat needs it.
vi.mock('../verbs/features/caption', async (original) => {
  const { CAPTION } = await original<typeof import('../verbs/features/caption')>();
  const { arrivesIn: _later, ...built } = CAPTION;
  return { CAPTION: built };
});

describe('what a label says', () => {
  it.each([
    ['1,200', { value: 1200 }],
    ['12,400', { value: 12400 }],
    ['$4.2M', { value: 4.2, prefix: '$', suffix: 'M', decimals: 1 }],
    ['1.2M', { value: 1.2, suffix: 'M', decimals: 1 }],
    ['37%', { value: 37, suffix: '%' }],
    ['2.1%', { value: 2.1, suffix: '%', decimals: 1 }],
    ['99.9%', { value: 99.9, suffix: '%', decimals: 1 }],
    ['4.8/5', { value: 4.8, suffix: '/5', decimals: 1 }],
    ['3x', { value: 3, suffix: 'x' }],
    ['-12%', { value: -12, suffix: '%' }],
    ['+8%', { value: 8, prefix: '+', suffix: '%' }],
    ['-3', { value: -3 }],
    ['14 min', { value: 14, suffix: ' min' }],
    ['3 of 5', { value: 3, suffix: ' of 5' }],
    ['12 new customers', { value: 12, suffix: ' new customers' }],
    ['$5', { value: 5, prefix: '$' }],
    ['24/7', { value: 24, suffix: '/7' }],
  ])('reads %s', (label, parsed) => {
    expect(parseStat(label)).toEqual(parsed);
  });

  it('writes what it reads, so the number is the label once counted', () => {
    for (const label of ['1,200', '$4.2M', '-12%', '+8%', '4.8/5', '3 of 5', '12 new customers']) {
      const parsed = parseStat(label)!;
      expect(formatStat(parsed, parsed.value)).toBe(label);
    }
  });

  it('shows a number as written when the player would write it in another way', () => {
    expect(parseStat('2024')).toEqual({ value: 4, prefix: '202', text: '2024' });
    expect(parseStat('12 400')).toEqual({ value: 0, prefix: '12 40', text: '12 400' });
    for (const label of ['2024', '12 400']) {
      const parsed = parseStat(label)!;
      expect(formatStat(parsed, parsed.value)).toBe(label);
      expect(countsUp(parsed)).toBe(false);
    }
  });

  it('has no number in a word', () => {
    expect(parseStat('Fast')).toBeUndefined();
  });

  it('counts up numbers, but not zero, a number as written or 24/7', () => {
    expect(['37', '4.8/5', '-12%', '3 of 5'].map((label) => countsUp(parseStat(label)!))).toEqual([true, true, true, true]);
    expect(['0', '24/7', '2024'].map((label) => countsUp(parseStat(label)!))).toEqual([false, false, false]);
  });
});

describe('the size of a stat', () => {
  const stat = (label: string, caption = '') => ({ kind: 'stat' as const, label: caption, ...parseStat(label)! });

  it('is 268 high, 350 with a caption, and 414 with room for one of two lines', () => {
    expect(measureStat(stat('37')).size.height).toBe(268);
    expect(measureStat(stat('37', 'Basket')).size.height).toBe(350);
    expect(measureStat({ ...stat('37', 'Basket'), labelLines: 2 }).size.height).toBe(414);
  });

  it('takes its width from the wider of number and caption', () => {
    const number = measureStat(stat('1,200,000', 'Sales')).size.width;
    const caption = measureStat(stat('1', 'Customers who came back within a week')).size.width;
    expect(number).toBeGreaterThan(measureStat(stat('1', 'Sales')).size.width);
    expect(caption).toBeGreaterThan(measureStat(stat('1', 'Sales')).size.width * 2);
  });
});

describe('look: stat in a story', () => {
  it('draws one hero number in the center, counting up', () => {
    const project = projectOf(['layout: center / size: hero / look: stat / items: "12,400" — new customers', 'We signed twelve thousand four hundred new customers.']);
    const [element] = statsOf(project);
    expect(element?.content).toEqual({ kind: 'stat', value: 12400, label: 'new customers', sizedBy: 'box' });
    const state = project.story.snapshots.at(-1)!.states[element!.id]!;
    expect(state).toMatchObject({ counting: true, opacity: 1 });
    expect(state.x + state.width / 2).toBeCloseTo(960, 0);
  });

  it('draws a row of numbers with captions of very different length in one type size, on cards of one width', () => {
    const project = projectOf(['layout: row / title: Store results / look: stat / reveal: one-by-one / items: 1.2M — Sales, 48K — Footfall per week in all stores, 37 — Basket, 2.1% — Returns', 'First.', 'Second.', 'Third.', 'Fourth.']);
    const last = project.story.snapshots.at(-1)!;
    const boxes = Object.values(statStates(project, last)).sort((a, b) => a.x - b.x);
    expect(boxes).toHaveLength(4);
    // Same size at the same scale: the number is the same type size, and the gaps are even.
    expect(new Set(boxes.map(({ height }) => Math.round(height))).size).toBe(1);
    expect(new Set(boxes.map(({ y }) => Math.round(y))).size).toBe(1);
    expect(new Set(boxes.map(({ width }) => Math.round(width))).size).toBe(1);
    const gaps = boxes.slice(1).map(({ x }, index) => x - boxes[index]!.x - boxes[index]!.width);
    for (const gap of gaps) expect(gap).toBeCloseTo(gaps[0]!, 0);
    expect((boxes[0]!.x + boxes[3]!.x + boxes[3]!.width) / 2).toBeCloseTo(960, 0);
    // The long caption takes two lines instead of making every number small, and all keep the room for it.
    expect(statsOf(project).map(({ content }) => content.kind === 'stat' && content.labelLines)).toEqual([2, 2, 2, 2]);
    expect(boxes.every(({ width, height }) => width > 0 && height > 0)).toBe(true);
    // One at a time, each counting in its own beat.
    const counting = project.story.snapshots.map((snapshot) => Object.values(statStates(project, snapshot)).filter((state) => state.counting).length);
    expect(counting.filter((count) => count > 0)).toEqual([1, 1, 1, 1]);
  });

  it.each([2, 3, 5])('lays out a row of %i numbers', (count) => {
    const items = ['1.2M — Sales', '48K — Footfall', '37 — Basket', '2.1% — Returns', '99.9% — Uptime'].slice(0, count).join(', ');
    const project = projectOf([`layout: row / look: stat / reveal: together / items: ${items}`, 'All of them.']);
    const boxes = Object.values(statStates(project, project.story.snapshots.at(-1)!));
    expect(boxes).toHaveLength(count);
    expect(new Set(boxes.map(({ height }) => Math.round(height))).size).toBe(1);
  });

  it('keeps a number that moves to the next picture from counting again', () => {
    const project = projectOf(
      ['layout: row / look: stat / reveal: together / items: 37 — Basket', 'Basket.'],
      ['layout: row / look: stat / reveal: one-by-one / items: 37 — Basket, 2.1% — Returns', 'Returns.'],
    );
    const [first, ...rest] = project.story.snapshots.filter((snapshot) => snapshot.kind !== 'interim');
    const ids = Object.fromEntries(statsOf(project).map(({ id, content }) => [content.kind === 'stat' ? content.value : 0, id]));
    expect(first!.states[ids[37]!]!.counting).toBe(true);
    expect(rest.map((snapshot) => snapshot.states[ids[37]!]?.counting)).toEqual([undefined]);
    expect(rest.at(-1)!.states[ids[2.1]!]!.counting).toBe(true);
  });

  it('has a number as `main` of a ring', () => {
    const project = projectOf(['layout: ring / main: 37% — Adoption / main-look: stat / items: Search (search), Mail (mail), Chat (message-circle) / reveal: together', 'Adoption is 37 percent.']);
    const [element] = statsOf(project);
    expect(element?.content).toMatchObject({ kind: 'stat', value: 37, suffix: '%', label: 'Adoption' });
    expect(project.story.snapshots.some((snapshot) => snapshot.states[element!.id]?.counting)).toBe(true);
  });

  it('has a number as `main` of a sidebar', () => {
    const project = projectOf(['layout: sidebar / main: 14 min — Average wait / main-look: stat / items: Front desk, Phone, Chat / look: text / reveal: together', 'Waiting times.']);
    expect(statsOf(project)).toHaveLength(1);
  });

  it('makes the item of `bigger` the larger number', () => {
    const project = projectOf(['layout: row / look: stat / bigger: 37 / reveal: together / items: 12 — Orders, 37 — Basket, 5 — Returns', 'Numbers.']);
    const boxes = statStates(project, project.story.snapshots.at(-1)!);
    const heights = Object.fromEntries(statsOf(project).map(({ id, content }) => [content.kind === 'stat' ? content.value : 0, boxes[id]!.height]));
    expect(heights[37]).toBeGreaterThan(heights[12]!);
    expect(heights[12]).toBeCloseTo(heights[5]!, 0);
  });

  it('brings numbers back with the picture they were in, and does not count them again', () => {
    const project = projectOf(
      ['layout: row / look: stat / reveal: together / items: 37 — Basket, 12 — Orders', 'Overview.'],
      ['via: zoom into 37 / layout: ring / main: 37 — Basket / main-look: stat / look: text / items: Mail, Chat / reveal: together', 'Closer.'],
      ['via: back / look: stat', 'Back to the overview.'],
    );
    const overview = project.story.snapshots[0]!;
    const holds = resolveTimeline(project).segments.filter((segment): segment is HoldSegment => segment.kind === 'hold');
    expect(holds.at(-1)?.snapshotId).toBe(overview.id);
    const counted = (time: number) => stateAt(project, time).elements.filter(({ elementId }) => statsOf(project).some(({ id }) => id === elementId)).map(({ counted }) => counted);
    expect(counted(holds[0]!.startSeconds)).toEqual([0, 0]);
    expect(counted(holds.at(-1)!.startSeconds + 0.01)).toEqual([undefined, undefined]);
  });
});

describe('the words around a stat', () => {
  it('asks for a number', () => {
    expect(resultOf(['layout: row / look: stat / items: Fast — Search, 37 — Basket', 'One.']).issues).toContain('1.1 (row): look: stat shows a number; "Fast" has none');
  });

  it('names the look when a number would become a card or a text on screen', () => {
    const toText = resultOf(['layout: row / look: stat / reveal: together / items: 37 — Basket', 'One.'], ['layout: row / look: text / reveal: together / items: 37, Mail', 'Two.']);
    expect(toText.issues).toEqual(['1.2: "37" is a stat in 1.1 and can\'t become text while it stays on screen; use one look for both']);
    const toCard = resultOf(['layout: row / look: stat / reveal: together / items: 37 — Basket', 'One.'], ['layout: row / look: icon-label / reveal: together / items: 37, Mail', 'Two.']);
    expect(toCard.issues).toEqual(['1.2: "37" is a stat in 1.1 and can\'t become icon-label while it stays on screen; use one look for both']);
    // Once it has left, the label is free to be anything.
    expect(resultOf(['layout: row / look: stat / reveal: together / items: 37 — Basket', 'One.'], ['layout: row / look: icon-label / reveal: together / items: Mail', 'Two.'], ['layout: row / look: icon-label / reveal: together / items: 37', 'Three.']).issues).toEqual([]);
  });

  it('shows the number of a body item that is a stat, not a title', () => {
    const cast = castSpec(specOf(['layout: row / look: stat / reveal: together / items: 37 — Basket', 'One.']));
    expect(cast.pictures[0]?.[0]?.items[0]).toMatchObject({ look: 'stat', drawn: 'stat', caption: 'Basket' });
  });
});

describe('a revision with an approved picture', () => {
  const picture = (caption: string) => specOf([`layout: row / look: stat / reveal: together / items: 37 — ${caption}, 12 — Orders`, 'Two numbers.']);

  it('holds a stat as it was, and sees a new caption as another picture', () => {
    const options = { notes: [], approved: [{ scene: 1, snapshot: 1 }] };
    expect(keptIssues(picture('Basket'), picture('Basket'), options)).toEqual([]);
    expect(keptIssues(picture('Basket'), picture('Cart'), options)).toContainEqual(expect.stringContaining('is approved; return it exactly as it was'));
  });
});

it('does not mark the hidden copies a camera move leaves behind as counting', () => {
  const project = projectOf(['layout: row / look: stat / items: 37%, 12', 'a', 'b'], ['via: move on / layout: row / look: stat / items: 5, 6', 'x', 'y'], ['via: back', 'z']);
  const states = project.story.snapshots.flatMap((snapshot) => Object.values(statStates(project, snapshot)));
  expect(states.some(({ counting }) => counting)).toBe(true);
  expect(states.filter(({ counting, opacity }) => counting && opacity === 0)).toEqual([]);
});
