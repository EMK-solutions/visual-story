import { describe, expect, it } from 'vitest';
import { stateAt } from '../../index';
import type { FrameState, Project } from '../../types';
import { demo } from './demo-scripts';
import { boxOf, highlightOf, isInside, isLit, litCodes, onFrame, regionsOf, rowsOf, shownCodes, shownNumber, stateOf, stillAfter, textOf, wayInto } from './maps-helpers';

const LEFT = { x: 0, y: 0, width: 960, height: 1080 };
const RIGHT = { ...LEFT, x: 960 };

function expectSplit(project: Project, frame: FrameState, right: readonly string[]): void {
  const regions = regionsOf(project);
  expect(regions).toHaveLength(13);
  for (const { id } of regions) expect(isInside(onFrame(frame, id), LEFT), id).toBe(true);
  for (const id of right) expect([stateOf(frame, id).opacity, isInside(onFrame(frame, id), RIGHT)], id).toEqual([1, true]);
}
const onlyOneWay = (values: readonly number[]): boolean => {
  const way = Math.sign(values.at(-1)! - values[0]!);
  return values.slice(1).every((value, index) => (value - values[index]!) * way >= -1e-6);
};

describe('UC-MAP-014: map on one side, a ranking on the other', () => {
  const project = demo('uc-map-014');
  const [COLOURED, SPLIT, TOP] = ['The stronger the colour', 'Here are the five largest', 'The top three alone'];
  const split = stillAfter(project, SPLIT);

  it('AC-MAP-014-1 all countries are in the left half, and the list is in the right one', () => {
    expectSplit(project, split, ['top']);
  });

  it('AC-MAP-014-2 the list shows the five largest markets of the data in order', () => {
    const largest = rowsOf('sales-by-country').filter(({ revenue }) => revenue !== null).sort((a, b) => Number(b.revenue) - Number(a.revenue)).slice(0, 5);
    const valueOfRow = (row: number): string | undefined => {
      const content = project.story.elements.find(({ id }) => id === `top-${row}-flag`)?.content;
      return content?.kind === 'chip' ? content.text : undefined;
    };
    const rows = [1, 2, 3, 4, 5].map((row) => [textOf(project, `top-${row}-title`), valueOfRow(row)]);
    expect(rows).toEqual(largest.map(({ country, revenue }) => [country, String(revenue)]));
  });

  it('AC-MAP-014-3 the map keeps its size and moves in one direction', () => {
    const way = wayInto(project, SPLIT).map(({ frame }) => stateOf(frame, 'europe'));
    expect(new Set(way.map(({ width, height }) => `${width} ${height}`)).size).toBe(1);
    expect(onlyOneWay(way.map(({ x }) => x))).toBe(true);
    expect(way.at(-1)!.x).toBeLessThan(way[0]!.x);
  });

  it('AC-MAP-014-4 the countries keep their colours while the map moves', () => {
    const coloured = litCodes(project, stillAfter(project, COLOURED));
    expect(coloured.length).toBeGreaterThanOrEqual(12);
    for (const { frame } of wayInto(project, SPLIT)) expect(litCodes(project, frame)).toEqual(coloured);
  });

  it('AC-MAP-014-5 the top three are lit with their names, the others step back, and the list stays', () => {
    const after = stillAfter(project, TOP);
    expect([...litCodes(project, after)].sort()).toEqual(['DE', 'ES', 'FR']);
    expect([...shownCodes(project, after, 'name')].sort()).toEqual(['DE', 'ES', 'FR']);
    expect(boxOf(stateOf(after, 'top'))).toEqual(boxOf(stateOf(split, 'top')));
  });
});

describe('UC-MAP-015: map and key figures, country by country', () => {
  const project = demo('uc-map-015');
  const FIGURES = ['revenue', 'margin', 'growth'];
  const LINES = [['FR', '368 million euros'], ['DE', 'Germany is larger'], ['CH', 'Switzerland is small']] as const;

  it.each(LINES)('AC-MAP-015-1 %s: all countries are in the left half, and the figures in the right one', (_, line) => {
    expectSplit(project, stillAfter(project, line), FIGURES);
  });

  it.each(LINES)('AC-MAP-015-2 %s: the figures are those of the data, and only this country is at full strength', (code, line) => {
    const after = stillAfter(project, line);
    const row = rowsOf('sales-by-country').find((each) => each.code === code)!;
    expect(FIGURES.map((id) => shownNumber(after, id))).toEqual(FIGURES.map((id) => row[id]));
    expect(litCodes(project, after)).toEqual([code]);
    expect(shownCodes(project, after, 'name')).toContain(code);
  });

  it('AC-MAP-015-3 the map and the figures keep their boxes from the first figures on', () => {
    const first = stillAfter(project, LINES[0][1]);
    for (const [, line] of LINES.slice(1)) {
      for (const { frame } of wayInto(project, line)) {
        for (const id of ['europe', ...FIGURES]) expect(boxOf(stateOf(frame, id)), id).toEqual(boxOf(stateOf(first, id)));
      }
    }
  });

  it.each(LINES.slice(1))('AC-MAP-015-4 %s: each figure goes straight to its new value while the country lights up', (code, line) => {
    const way = wayInto(project, line).map(({ frame }) => frame);
    for (const id of FIGURES) expect(onlyOneWay(way.map((frame) => shownNumber(frame, id))), id).toBe(true);
    expect(onlyOneWay(way.map((frame) => highlightOf(frame, `europe-${code.toLowerCase()}`)))).toBe(true);
    expect(isLit(stateAt(project, 0), `europe-${code.toLowerCase()}`)).toBe(false);
  });
});

describe('UC-MAP-016: map beside the card of each country', () => {
  const project = demo('uc-map-016');
  const LINES = [['FR', 'In the west', 'West'], ['PL', 'In the east', 'East'], ['FI', 'And in the north', 'North']] as const;
  const CARDS = LINES.map(([code]) => `card-${code.toLowerCase()}`);
  const START = { x: 0, y: 0, width: 0, height: 0 };

  it.each(LINES)('AC-MAP-016-1 %s: the country is wholly in the right half near its middle, larger than before, and the card in the left one', (code, line) => {
    const [whole, after] = [stateAt(project, 0), stillAfter(project, line)];
    const region = `europe-${code.toLowerCase()}`;
    const box = onFrame(after, region);
    expect(isInside(box, RIGHT)).toBe(true);
    expect(Math.abs(box.x + box.width / 2 - 1440)).toBeLessThan(60);
    expect(box.width).toBeGreaterThan(onFrame(whole, region).width * 1.4);
    expect(isInside(onFrame(after, `card-${code.toLowerCase()}`), LEFT)).toBe(true);
  });

  it.each(LINES)('AC-MAP-016-2 %s: only its card shows, with the values of the data, and only the country is at full strength', (code, line, part) => {
    const after = stillAfter(project, line);
    const own = `card-${code.toLowerCase()}`;
    expect([...CARDS, 'all'].filter((id) => (after.elements.find(({ elementId }) => elementId === id)?.opacity ?? 0) > 0)).toEqual([own]);
    const row = rowsOf('sales-in-europe').find((each) => each.code === code)!;
    expect(row.part).toBe(part);
    const valueOf = (index: number): number => {
      const content = project.story.elements.find(({ id }) => id === `${own}-${index}-flag`)?.content;
      return content?.kind === 'chip' ? Number.parseFloat(content.text) : Number.NaN;
    };
    expect([1, 2, 3].map(valueOf)).toEqual([row.revenue, row.margin, row.growth]);
    expect(litCodes(project, after)).toEqual([code]);
    expect(after.elements.filter(({ raise }) => (raise ?? 0) > 0).map(({ elementId }) => elementId)).toEqual([`europe-${code.toLowerCase()}`]);
    expect(stateOf(after, 'europe').dim).toBe(0);
  });

  it.each(LINES)('AC-MAP-016-3 %s: the card changes in its place while the map moves, and the camera stands still', (code, line) => {
    const way = wayInto(project, line).map(({ frame }) => frame);
    const card = `card-${code.toLowerCase()}`;
    const boxes = way.flatMap((frame) => frame.elements.filter(({ elementId, opacity }) => elementId === card && opacity > 0)).map(boxOf);
    expect(new Set(boxes.map((box) => JSON.stringify({ ...START, ...box }))).size).toBe(1);
    expect(new Set(way.map(({ camera }) => JSON.stringify(camera))).size).toBe(1);
    expect(new Set(way.map((frame) => stateOf(frame, 'europe').x)).size).toBeGreaterThan(5);
  });

  it('AC-MAP-016-4 at the end all of Europe shows again in its half, with the three countries lit', () => {
    const after = stillAfter(project, 'Hold the west');
    expect(boxOf(stateOf(after, 'europe'))).toEqual(boxOf(stateOf(stateAt(project, 0), 'europe')));
    expect([...litCodes(project, after)].sort()).toEqual(['FI', 'FR', 'PL']);
  });
});
