import { describe, expect, it } from 'vitest';
import { withSharedStatWidths } from '../areas/stat-widths';
import { assembleFreeStory } from '../free/story';
import { ESTIMATE_MEASURING, type Measuring } from '../measure';
import type { Element, Project } from '../types';
import { naturalSize } from '../verbs/children';
import { measureStat, statFit, type StatContent } from '../verbs/stat-size';
import { perCharMeasurer, recordingMeasurer } from './measurer-helpers';

type Json = Record<string, unknown>;

const s1: StatContent = { kind: 'stat', value: 400, label: 'for one parcel', prefix: '≈', suffix: ' m', sizedBy: 'box' };
const s2: StatContent = { kind: 'stat', value: 1234567, label: '', sizedBy: 'box' };
const s3: StatContent = { kind: 'stat', value: 4.6, decimals: 1, label: 'support requests answered a year', labelLines: 2, sizedBy: 'box' };
const s4: StatContent = { kind: 'stat', value: 12, prefix: '$', label: 'per user a month', sizedBy: 'box' };
const m: Measuring = { measurer: perCharMeasurer(0.5), font: 'inter' };

describe('measureStat with the estimate', () => {
  it('gives the numbers of today', () => {
    expect(measureStat(s1)).toMatchObject({ size: { width: 708, height: 350 }, min: 20 / 56, most: 2 });
    expect(measureStat(s2)).toMatchObject({ size: { width: 893, height: 268 }, min: 40 / 150 });
    expect(measureStat(s3).size).toEqual({ width: 611, height: 414 });
    expect(measureStat(s4).size).toEqual({ width: 608, height: 350 });
  });

  it.each([s1, s2, s3, s4])('is the same with ESTIMATE_MEASURING passed in (%#)', (content) => {
    expect(measureStat(content, ESTIMATE_MEASURING)).toEqual(measureStat(content));
  });

  it('fits stats as today', () => {
    expect(statFit(s1, 600, 300)).toEqual({ scale: 0.847457627118644, lines: 1 });
    expect(statFit(s4, 300, 400)).toEqual({ scale: 0.7407407407407407, lines: 2 });
    expect(statFit(s4, undefined, 350)).toEqual({ scale: 1, lines: 1 });
  });
});

describe('measureStat with a real-like measurer', () => {
  it('measures the words and adds the room of both sides', () => {
    expect(measureStat(s1, m).size).toEqual({ width: 562, height: 350 });
  });

  it('splits a label of two lines on the measured words', () => {
    expect(measureStat(s3, m).size.width).toBe(560);
  });

  it('keeps a wider width of its own', () => {
    expect(measureStat({ ...s1, width: 900 }, m).size.width).toBe(900);
  });

  it('measures the number alone without a label', () => {
    expect(measureStat(s2, m).size.width).toBe(787);
  });

  it('fits a stat with the measurer it is given', () => {
    expect(statFit(s1, 562, 350, m)).toEqual({ scale: 1, lines: 1 });
    expect(statFit(s1, 281, 350, m)).toEqual({ scale: 0.5, lines: 1 });
    expect(statFit(s1, 562, 350).scale).toBe(562 / 708);
  });

  it('asks for the stat kinds, without room', () => {
    const recording = recordingMeasurer();
    measureStat(s1, { measurer: recording.measurer, font: 'inter' });
    const number = recording.styles.find((style) => style.kind === 'stat-number');
    const label = recording.styles.find((style) => style.kind === 'stat-label');
    expect(number).toMatchObject({ size: 150, weight: 750, numerals: 'tabular', room: 0, estimate: { slack: 1.1 } });
    expect(label).toMatchObject({ size: 56, weight: 600, room: 0, estimate: { slack: 1.05 } });
  });
});

describe('naturalSize of a stat', () => {
  const element: Element = { id: 'n', content: s1 };

  it('is measureStat with the measuring given, else the estimate', () => {
    expect(naturalSize(element, [element], m)).toEqual(measureStat(s1, m).size);
    expect(naturalSize(element, [element])).toEqual(measureStat(s1).size);
  });
});

const STATS: Element[] = [
  { id: 'a', content: { kind: 'stat', value: 1200000, prefix: '$', label: 'revenue', sizedBy: 'box' } },
  { id: 'b', content: { kind: 'stat', value: 42, label: 'new customers', sizedBy: 'box' } },
  { id: 'c', content: { kind: 'stat', value: 4.6, decimals: 1, label: 'rating', sizedBy: 'box' } },
];
const widthOf = (element: Element | undefined): number | undefined => (element?.content.kind === 'stat' ? element.content.width : undefined);

describe('withSharedStatWidths', () => {
  const snapshots: Json[] = [{ contents: { main: { arrange: 'row', ids: ['a', 'b', 'c'] } } }];

  it('gives the stats of a row the widest width the measurer gives', () => {
    expect(withSharedStatWidths(STATS, snapshots, m).map(widthOf)).toEqual([862, 862, 862]);
  });

  it('gives the estimate width of today without measuring', () => {
    expect(withSharedStatWidths(STATS, snapshots).map(widthOf)).toEqual([990, 990, 990]);
  });
});

describe('assembleFreeStory with stats in a row', () => {
  const segments = [{ id: 's1', text: 'Our year in numbers.' }];
  const answer: Json = {
    elements: [{ id: 'title', content: { kind: 'text', text: 'Our year' } }, ...STATS],
    snapshots: [{ id: 'p1', title: 'p1', kind: 'key', states: {}, areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { arrange: 'row', ids: ['a', 'b', 'c'] } } }],
    scenes: [{ id: 'one', title: 'One', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
    transitions: [],
  };
  const statWidths = (project: Project | null): (number | undefined)[] => ['a', 'b', 'c'].map((id) => widthOf(project?.story.elements.find((element) => element.id === id)));

  it('shares the measured width of the stats', () => {
    const { project } = assembleFreeStory(answer, segments, 'story', { measurer: perCharMeasurer(0.5), font: 'inter' });
    expect(statWidths(project)).toEqual([862, 862, 862]);
  });

  it('shares the estimate width without a measurer', () => {
    const { project } = assembleFreeStory(answer, segments, 'story');
    expect(statWidths(project)).toEqual([990, 990, 990]);
  });
});
