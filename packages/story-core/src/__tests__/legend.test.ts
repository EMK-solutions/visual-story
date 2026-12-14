import { describe, expect, it } from 'vitest';
import { CORNERS, LEGEND, cornerBox, getDataSet, legendLayout, legendModel, legendSize, pictureIssues, resolveTimeline, stateAt, type Corner } from '../index';
import type { Element, SlotContent } from '../types';
import type { ScaleWish } from '../maps/scale';
import type { ScriptElement } from '../verbs/cards';
import { lineEms } from '../verbs/letters';
import { compile } from './place-helpers';
import { europe, light } from './map-helpers';

const VALUES = [{ code: 'PT', value: 52 }, { code: 'ES', value: 1214.5 }, { code: 'FR', value: 368 }, { code: 'DE', value: 412 }];
const NO_DATA = { code: 'IE', value: null };
const legendOf = (content: Partial<Extract<SlotContent, { kind: 'legend' }>> = {}): Element => ({ id: 'legend', content: { kind: 'legend', mapId: 'europe', ...content } });
const story = (legend = legendOf({ title: 'Revenue' }), regions: Parameters<typeof europe>[0] = [...VALUES, NO_DATA], step: Parameters<typeof light>[1] = {}) =>
  compile([europe(regions), legend], [light('europe', { label: 'none', legend: 'legend', ...step })], { show: ['europe'], line: 'Here is Europe.' });

describe('what a legend shows', () => {
  it('is the steps of its map, with the lowest value, the limits and the highest value', () => {
    const model = legendModel(story().project, 'legend');
    expect(model.title).toBe('Revenue');
    expect(model.steps.map(({ step, color }) => [step, color])).toEqual([[1, '#bad2fe'], [2, '#84aefe'], [3, '#5489f6'], [4, '#2361e9']]);
    expect(model.labels).toEqual(['52.0', '200.0', '400.0', '1,000.0', '1,214.5']);
  });

  it('writes the numbers as it is told', () => {
    expect(legendModel(story(legendOf({ prefix: '€', suffix: 'M', decimals: 1 })).project, 'legend').labels.at(-1)).toBe('€1,214.5M');
  });

  const labelsOf = (values: ReadonlyArray<readonly [string, number | null]>, scale: ScaleWish = {}, legend = legendOf()) => {
    const map: ScriptElement = { id: 'europe', content: { kind: 'map', map: 'western-europe', regions: values.map(([code, value]) => ({ code, value })), scale } };
    const { project } = compile([map, legend], [light('europe', { label: 'none', legend: 'legend' })], { show: ['europe'], line: 'Here is Europe.' });
    const layout = legendLayout(project.story.elements.find(({ id }) => id === 'legend')!, project.story.elements);
    const { labels } = legendModel(project, 'legend');
    // Each label is centred on its edge, and ends before the next one starts.
    labels.slice(1).forEach((label, index) => {
      const halves = ((lineEms(label) + lineEms(labels[index]!)) / 2) * LEGEND.font;
      expect(layout.labels.x[index + 1]! - layout.labels.x[index]!).toBeGreaterThan(halves);
    });
    expect(layout.labels.x.at(-1)! + (lineEms(labels.at(-1)!) / 2) * LEGEND.font).toBeLessThan(layout.size.width + 0.001);
    return labels;
  };
  const columnOf = (name: 'revenue' | 'margin') => getDataSet('sales-by-country')!.rows.map((row) => [row.code as string, row[name] as number | null] as const);
  const SHARES = [['PT', 0.12], ['ES', 0.2], ['FR', 0.35], ['DE', 0.6], ['IT', 0.5]] as const;

  it('has as many decimals as the limits and the ends need', () => {
    expect(labelsOf(columnOf('revenue'))).toEqual(['6', '60', '150', '300', '412']);
    expect(labelsOf(columnOf('margin'), { steps: 3 })).toEqual(['13.4', '17.5', '25.0', '27.5']);
    expect(labelsOf(SHARES, { breaks: [0.15, 0.3, 0.55] })).toEqual(['0.12', '0.15', '0.30', '0.55', '0.60']);
    expect(labelsOf(SHARES, { breaks: [0.1 + 0.2, 0.5] })).toEqual(['0.12', '0.30', '0.50', '0.60']);
    expect(labelsOf([['PT', 1 / 3], ['ES', 20], ['FR', 41.23456789]], { steps: 3 })).toEqual(['0.333', '20.000', '40.000', '41.235']);
    expect(labelsOf([['PT', 0.00011], ['ES', 0.00012], ['FR', 0.00013]], { breaks: [0.000115, 0.000125] })).toEqual(['0.000110', '0.000115', '0.000125', '0.000130']);
  });

  it('reports decimals of the author that make a limit read as another number, or two numbers as the same', () => {
    expect(labelsOf(columnOf('margin'), { steps: 3 }, legendOf({ decimals: 2 }))).toEqual(['13.40', '17.50', '25.00', '27.50']);
    expect(() => labelsOf(columnOf('margin'), { steps: 3 }, legendOf({ decimals: 0 }))).toThrow('element "legend": "decimals": 0 writes the limit 17.5 as 18; use 1, or leave "decimals" out');
    expect(() => labelsOf([['PT', 1.6], ['ES', 5], ['FR', 9]], { breaks: [2, 6] }, legendOf({ decimals: 0 }))).toThrow('"decimals": 0 writes both 1.6 and 2 as 2; use 1, or leave "decimals" out');
    // The ends may be rounded, and the last limit may be the highest value itself.
    expect(labelsOf([['PT', 1.2], ['ES', 5], ['FR', 9]], { breaks: [4, 9] }, legendOf({ decimals: 0 }))).toEqual(['1', '4', '9', '9']);
  });

  it('reports limits that need more decimals than a legend can have, also without `decimals`', () => {
    const thirds = [['PT', 0.1], ['ES', 0.5], ['FR', 0.9]] as const;
    const advice = 'element "legend": even with 6 decimals, the most there are, it writes the limit 0.3333333333333333 as 0.333333; round the limits in the "breaks" of the scale, or give the values in another unit';
    for (const decimals of [undefined, 2, 6]) expect(() => labelsOf(thirds, { breaks: [1 / 3, 2 / 3] }, legendOf(decimals === undefined ? {} : { decimals }))).toThrow(advice);
    expect(labelsOf(thirds, { breaks: [0.333, 0.667] })).toEqual(['0.100', '0.333', '0.667', '0.900']);
    expect(() => labelsOf([['PT', 1e-8], ['ES', 2e-8], ['FR', 4e-8]])).toThrow('or give the values in another unit');
  });

  it('measures what is left over from calculating by the number itself, not by the largest', () => {
    expect(labelsOf([['PT', 1], ['ES', 20], ['FR', 2e10]], { breaks: [17.5, 1000] })).toEqual(['1.0', '17.5', '1,000.0', '20,000,000,000.0']);
    expect(labelsOf([['PT', 1], ['ES', 1234567890.5], ['FR', 2e10]], { breaks: [100, 1234567890.5] })[2]).toBe('1,234,567,890.5');
  });

  it('writes no negative zero', () => {
    expect(labelsOf([['PT', -0.4], ['ES', 5], ['FR', 9]], { breaks: [2, 6] }, legendOf({ decimals: 0 }))).toEqual(['0', '2', '6', '9']);
    expect(labelsOf([['PT', -0.0004], ['ES', 5], ['FR', 9]], { breaks: [2, 6] }, legendOf({ decimals: 1 }))[0]).toBe('0.0');
  });

  it('names "No data" only when a region has none', () => {
    expect(legendModel(story().project, 'legend').noData).toEqual({ label: 'No data', color: '#94a3b8' });
    expect(legendModel(story(legendOf({ noData: 'Not sold here' })).project, 'legend').noData?.label).toBe('Not sold here');
    expect(legendModel(story(legendOf(), [...VALUES, { code: 'IE', tone: 'accent' }]).project, 'legend').noData).toBeUndefined();
  });

  it('needs a map with a scale', () => {
    expect(() => story(legendOf(), ['FR', 'DE'])).toThrow('has no colour scale');
  });
});

describe('the size of a legend', () => {
  const sizeOf = (...args: Parameters<typeof story>) => {
    const { elements } = story(...args).project.story;
    return legendSize(elements.find(({ id }) => id === 'legend')!, elements);
  };

  it('has room for the title, the steps and a row for "No data"', () => {
    const full = sizeOf();
    expect(full.width).toBeGreaterThan(4 * LEGEND.cell.width);
    expect(full.height).toBeLessThanOrEqual(160);
    expect(sizeOf(legendOf()).height).toBe(full.height - LEGEND.titleHeight);
    expect(sizeOf(legendOf({ title: 'Revenue' }), VALUES).height).toBeLessThan(full.height);
  });

  it('has one line more for what a height means, which is as wide as its words', () => {
    const plain = sizeOf(legendOf());
    for (const [values, gap] of [[undefined, LEGEND.rowGap], [VALUES, LEGEND.noDataGap]] as const) {
      const [without, short] = [sizeOf(legendOf(), values), sizeOf(legendOf({ heights: 'By value' }), values)];
      expect(short).toEqual({ width: without.width, height: without.height + gap + LEGEND.cell.height });
    }
    const long = legendOf({ heights: 'Height: revenue in million euros in the last full year, from 0' });
    expect(sizeOf(long).width).toBeGreaterThan(plain.width);
    const { project } = story(long);
    const { heights, noData, size } = legendLayout(project.story.elements.find(({ id }) => id === 'legend')!, project.story.elements);
    expect(heights!.x).toBe(noData!.x);
    expect([heights!.y > noData!.y + noData!.height, heights!.y < size.height]).toEqual([true, true]);
    expect(legendModel(project, 'legend').heights).toContain('Height: revenue');
    expect(legendModel(story().project, 'legend')).not.toHaveProperty('heights');
    expect(() => story(legendOf({ heights: '' }))).toThrow('heights');
  });

  it('gets wider for long labels, so that they do not touch', () => {
    const { elements } = story(legendOf({ suffix: ' million EUR' })).project.story;
    const { cells, size } = legendLayout(elements.find(({ id }) => id === 'legend')!, elements);
    expect(cells[0]!.width).toBeGreaterThan(LEGEND.cell.width);
    expect(size.width).toBeGreaterThan(sizeOf().width);
  });
});

describe('a legend that appears', () => {
  it.each([...CORNERS])('stands inside the view, %s', (corner: Corner) => {
    const view = { x: 100, y: 50, width: 960, height: 540 };
    const box = cornerBox({ width: 300, height: 100 }, view, corner);
    const gaps = { left: box.x - view.x, right: view.x + view.width - box.x - box.width, top: box.y - view.y, bottom: view.y + view.height - box.y - box.height };
    expect(corner.split('-').map((side) => gaps[side as keyof typeof gaps])).toEqual([27, 27]);
    expect(Math.min(...Object.values(gaps))).toBeGreaterThanOrEqual(27);
    const { project, snapshots } = story(undefined, undefined, { legendAt: corner });
    expect(pictureIssues(project.story.elements, snapshots.at(-1)!, project.frame)).toEqual([]);
  });

  it('fades in where it stays, in the bottom left', () => {
    const { project, snapshots } = story();
    const [before, after] = snapshots.map(({ states }) => states['legend']!);
    expect(before).toEqual({ ...after, opacity: 0 });
    expect(after).toMatchObject({ x: 54, opacity: 1 });
    expect(after!.y + after!.height).toBeCloseTo(1080 - 54);
    const move = resolveTimeline(project).segments.find(({ kind }) => kind !== 'hold')!;
    const middle = stateAt(project, move.startSeconds + move.durationSeconds / 2).elements.find(({ elementId }) => elementId === 'legend')!;
    expect(middle).toMatchObject({ x: after!.x, y: after!.y, width: after!.width });
    expect(middle.opacity).toBeGreaterThan(0);
    expect(middle.opacity).toBeLessThan(1);
  });

  it('refuses what is not a legend of this map, one that shows already, and a corner without a legend', () => {
    expect(() => story(undefined, undefined, { legend: 'europe-fr' })).toThrow('"europe-fr" is a region, not a legend');
    expect(() => story(legendOf({ mapId: 'other' }))).toThrow('explains the map "other", not "europe"');
    expect(() => story(undefined, undefined, { legend: undefined, legendAt: 'top-left' })).toThrow('"legendAt" needs a "legend"');
    expect(() => compile([europe(VALUES), legendOf()], [light('europe', { legend: 'legend' }), light('europe-fr', { legend: 'legend' })], { show: ['europe'], line: 'Here is Europe.' })).toThrow('is on screen already');
  });
});
