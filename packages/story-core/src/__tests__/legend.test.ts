import { describe, expect, it } from 'vitest';
import { CORNERS, LEGEND, cornerBox, legendLayout, legendModel, legendSize, pictureIssues, resolveTimeline, stateAt, type Corner } from '../index';
import type { Element, SlotContent } from '../types';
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
    expect(model.steps.map(({ step, color }) => [step, color])).toEqual([[1, '#dce8ff'], [2, '#98bcff'], [3, '#5b8df2'], [4, '#1d5ae2']]);
    expect(model.labels).toEqual(['52', '200', '400', '1,000', '1,215']);
  });

  it('writes the numbers as it is told', () => {
    expect(legendModel(story(legendOf({ prefix: '€', suffix: 'M', decimals: 1 })).project, 'legend').labels.at(-1)).toBe('€1,214.5M');
  });

  it('names "No data" only when a region has none', () => {
    expect(legendModel(story().project, 'legend').noData).toEqual({ label: 'No data', color: '#94a3b8' });
    expect(legendModel(story(legendOf({ noData: 'Not sold here' })).project, 'legend').noData?.label).toBe('Not sold here');
    expect(legendModel(story(legendOf(), [...VALUES, 'IE']).project, 'legend').noData).toBeUndefined();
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
