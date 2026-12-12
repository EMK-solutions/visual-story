import { describe, expect, it } from 'vitest';
import { cellSizes, placeBody } from '../verbs/place-layouts';
import type { PlaceBody, PlacePicture, PlaceStep } from '../verbs/place-types';
import type { VerbStep } from '../index';
import { boxOf, cards, compile, insideArea, names, noOverlap, specsOf } from './place-helpers';

const AREA = { x: 96, y: 291.6, width: 1728, height: 712.8 };
const place = (body: Omit<PlaceBody, 'layout'>, count = 4, unit = 1) => placeBody({ layout: 'sequence', items: names(count), ...body }, AREA, specsOf(cards(names(count))), unit);
const gaps = (boxes: ReturnType<typeof place>['boxes'], count: number, side: 'across' | 'down'): number[] =>
  names(count).slice(1).map((id, index) => {
    const [from, to] = [boxes[`i${index + 1}`]!, boxes[id]!];
    return side === 'across' ? to.x - (from.x + from.width) : to.y - (from.y + from.height);
  });

describe('sequence across', () => {
  it.each([2, 3, 4])('puts %i steps in a row with room for an arrow between them', (count) => {
    const { boxes, links } = place({}, count);
    insideArea(boxes, AREA);
    noOverlap(boxes);
    expect(new Set(names(count).map((id) => Math.round(boxes[id]!.y)))).toHaveProperty('size', 1);
    for (const gap of gaps(boxes, count, 'across')) expect(gap).toBeGreaterThanOrEqual(109);
    expect(links).toEqual(names(count).slice(1).map((to, index) => ({ from: `i${index + 1}`, to, arrow: 'end' })));
  });

  it('takes the shares of widths', () => {
    const { boxes } = place({ widths: [20, 30, 50] }, 3);
    expect(boxes.i3!.x - boxes.i2!.x).toBeGreaterThan(boxes.i2!.x - boxes.i1!.x);
  });

  it('draws no arrows with connect: false', () => expect(place({ connect: false }).links).toEqual([]));

  it('says what to do when the steps cannot be read', () => {
    expect(() => place({}, 12)).toThrow(/12 items do not fit in a sequence.*Use direction: down or a grid/);
    expect(() => place({ direction: 'down' }, 12)).toThrow(/12 items do not fit in a sequence.*Use a grid, or fewer steps/);
  });

  it('makes room for the bigger step', () => {
    const { boxes } = place({ bigger: 'i2' });
    expect(boxes.i2!.width).toBeGreaterThan(boxes.i1!.width);
    noOverlap(boxes);
    for (const gap of gaps(boxes, 4, 'across')) expect(gap).toBeGreaterThanOrEqual(109);
  });

  it('keeps a step that cannot be read at bigger smaller instead', () => {
    expect(() => place({ bigger: 'i2' }, 7)).toThrow('no room to make');
  });
});

describe('sequence down', () => {
  it.each([2, 5])('stacks %i steps with room for an arrow, in one line', (count) => {
    const { boxes, links } = place({ direction: 'down' }, count);
    insideArea(boxes, AREA);
    noOverlap(boxes);
    for (const gap of gaps(boxes, count, 'down')) expect(gap).toBeGreaterThanOrEqual(50 - 0.01);
    expect(new Set(names(count).map((id) => Math.round(boxes[id]!.x)))).toHaveProperty('size', 1);
    expect(links).toHaveLength(count - 1);
  });

  it('keeps the second share empty', () => {
    const { boxes } = place({ direction: 'down', widths: [35, 65] }, 5);
    for (const box of Object.values(boxes)) expect(box.x + box.width).toBeLessThanOrEqual(AREA.x + AREA.width * 0.35 + 0.5);
  });

  it('wants two values in widths', () => {
    expect(() => place({ direction: 'down', widths: [20, 30, 50] })).toThrow('"widths" has 3 values for 2 columns');
    expect(() => place({ widths: [50, 50] })).toThrow('"widths" has 2 values for 4 columns');
  });

  it('takes at least two items and no heights', () => {
    expect(() => place({}, 1)).toThrow('needs at least 2 items');
    expect(() => place({ heights: [50, 50] }, 2)).toThrow('does not read "heights"');
  });

  it('gives each item the room of its cell', () => {
    const cells = cellSizes({ layout: 'sequence', items: names(3) }, AREA, 1);
    expect(cells.i1!.width).toBeCloseTo((AREA.width - 220) / 3);
  });
});

describe('sequence in a story', () => {
  const steps = (picture: PlacePicture, lines: number, more: Partial<PlaceStep> = {}): VerbStep => ({ verb: 'place', picture, lines: names(lines, 'Line '), ...more });
  const seq = (...items: string[]): PlacePicture => ({ body: { layout: 'sequence', items } });
  /** The arrows that are drawn in a still. */
  const arrows = (story: ReturnType<typeof compile>, index: number): string[] => Object.entries(story.snapshots[index]!.states).filter(([id, state]) => id.includes('--') && (state.draw ?? 0) > 0.99).map(([id]) => id);

  it('brings the arrow with the step it points to', () => {
    const story = compile(cards(names(3)), [steps(seq(...names(3)), 3)]);
    expect(story.snapshots).toHaveLength(3);
    expect(arrows(story, 0)).toEqual([]);
    expect(arrows(story, 1)).toEqual(['i1--i2']);
    expect(arrows(story, 2).sort()).toEqual(['i1--i2', 'i2--i3']);
    // The steps do not move as the next ones come, apart from the rise of an entrance.
    for (const id of ['i1', 'i2']) expect(boxOf(story.world(1)[id])).toEqual({ ...boxOf(story.world(2)[id]), y: expect.any(Number) });
  });

  it('draws no arrows with connect: false', () => {
    const story = compile(cards(names(3)), [steps({ body: { layout: 'sequence', items: names(3), connect: false } }, 3)]);
    expect(arrows(story, 2)).toEqual([]);
  });

  it('is one story with a zoom into a step and back', () => {
    const story = compile(cards(names(3)), [
      steps(seq(...names(3)), 1, { reveal: 'together' }),
      steps({ body: { layout: 'center', items: ['i2'] } }, 1),
      steps(seq(...names(3)), 1, { reveal: 'together' }),
    ]);
    expect(story.snapshots.length).toBeGreaterThanOrEqual(3);
    expect(boxOf(story.world(-1).i1)).toEqual(boxOf(story.world(0).i1));
  });

  it('shows no line across a box, also at a closer camera', () => {
    for (const unit of [1, 0.6]) {
      const { boxes, links } = place({}, 4, unit);
      for (const gap of gaps(boxes, 4, 'across')) expect(gap).toBeGreaterThanOrEqual(110 * unit - 1);
      for (const { from, to } of links) {
        const [a, b] = [boxes[from]!, boxes[to]!];
        const crossed = Object.entries(boxes).filter(([id, box]) => id !== from && id !== to && box.x < b.x && box.x + box.width > a.x + a.width && box.y < a.y + a.height && box.y + box.height > a.y);
        expect(crossed).toEqual([]);
      }
    }
  });
});
