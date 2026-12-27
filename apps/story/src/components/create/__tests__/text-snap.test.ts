import { describe, expect, it } from 'vitest';
import { snapLines, snappedDrag } from '../text-snap';

const BOX = { x: 0.1, y: 0.2, width: 0.2, height: 0.1 };
const LINES = snapLines([{ x: 0.6, y: 0.5, width: 0.2, height: 0.2 }]);
const REACH = { x: 0.01, y: 0.01 };
const NONE = { x: 0, y: 0 };

describe('snappedDrag', () => {
  it('moves freely away from every line', () => {
    const { box, lines } = snappedDrag(BOX, 'move', { x: 0.05, y: 0.03 }, LINES, REACH);
    expect(box.x).toBeCloseTo(0.15);
    expect(box.y).toBeCloseTo(0.23);
    expect(lines).toEqual({ x: null, y: null });
  });

  it('puts the middle on the middle of the frame, and an edge on the edge of a neighbour', () => {
    const middle = snappedDrag(BOX, 'move', { x: 0.295, y: 0 }, LINES, REACH);
    expect(middle.box.x + middle.box.width / 2).toBeCloseTo(0.5);
    expect(middle.lines.x).toBe(0.5);
    const edge = snappedDrag(BOX, 'right', { x: 0.305, y: 0 }, LINES, REACH);
    expect(edge.box.x + edge.box.width).toBeCloseTo(0.6);
    expect(edge.box.x).toBe(BOX.x);
  });

  it('changes the left side alone, and never turns a box over', () => {
    const { box } = snappedDrag(BOX, 'left', { x: 0.9, y: 0 }, LINES, NONE);
    expect(box.width).toBeCloseTo(0.02);
    expect(box.x + box.width).toBeCloseTo(0.3);
  });

  it('keeps a text of a card in the card', () => {
    const room = { x: 0.05, y: 0.15, width: 0.4, height: 0.3 };
    const { box } = snappedDrag(BOX, 'move', { x: 0.9, y: -0.9 }, LINES, NONE, room);
    expect(box.x + box.width).toBeCloseTo(0.45);
    expect(box.y).toBeCloseTo(0.15);
    expect(snappedDrag(BOX, 'right', { x: 0.9, y: 0 }, LINES, NONE, room).box.width).toBeCloseTo(0.35);
    expect(snappedDrag(BOX, 'bottom', { x: 0, y: 0.9 }, LINES, NONE, room).box.height).toBeCloseTo(0.25);
  });
});
