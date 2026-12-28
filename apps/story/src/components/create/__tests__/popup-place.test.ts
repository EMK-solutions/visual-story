import { describe, expect, it } from 'vitest';
import { barPlace, popupPlace, type Rect } from '../popup-place';

const ROOM: Rect = { left: 16, top: 56, width: 1200, height: 600 };
const SIZE = { width: 320, height: 300 };
const rect = (left: number, top: number, width: number, height: number): Rect => ({ left, top, width, height });
const CORNER = { left: ROOM.left + ROOM.width - SIZE.width, top: ROOM.top };

describe('popupPlace', () => {
  it.each([
    ['right of it, centred', rect(300, 300, 200, 100), { left: 512, top: 200 }],
    ['left of it without room at the right', rect(900, 300, 200, 100), { left: 568, top: 200 }],
    ['below a wide part', rect(116, 100, 1000, 80), { left: 456, top: 192 }],
    ['above a wide part low in the room', rect(116, 500, 1000, 80), { left: 456, top: 188 }],
    ['the corner for a part over the whole room', ROOM, CORNER],
    ['the corner without a part', null, CORNER],
  ])('stands %s', (_, part, place) => {
    expect(popupPlace(part, SIZE, ROOM)).toEqual(place);
  });

  const right = ROOM.left + ROOM.width - 100;
  const bottom = ROOM.top + ROOM.height - 40;
  const parts: [string, Rect | null][] = [
    ['top left', rect(ROOM.left, ROOM.top, 100, 40)],
    ['top right', rect(right, ROOM.top, 100, 40)],
    ['bottom left', rect(ROOM.left, bottom, 100, 40)],
    ['bottom right', rect(right, bottom, 100, 40)],
    ['full width', rect(ROOM.left, 300, ROOM.width, 60)],
    ['past the edges', rect(-200, -100, 4000, 50)],
    ['none', null],
  ];
  it.each(parts)('stays inside the room and off the part: %s', (name, part) => {
    for (const height of [120, SIZE.height, ROOM.height]) {
      const { left, top } = popupPlace(part, { ...SIZE, height }, ROOM);
      expect(left).toBeGreaterThanOrEqual(ROOM.left);
      expect(top).toBeGreaterThanOrEqual(ROOM.top);
      expect(left + SIZE.width).toBeLessThanOrEqual(ROOM.left + ROOM.width);
      expect(top + height).toBeLessThanOrEqual(ROOM.top + ROOM.height);
      const isBeside = part === null || left >= part.left + part.width || left + SIZE.width <= part.left || top >= part.top + part.height || top + height <= part.top;
      // A part as wide as the room leaves no place for a pop-up as high.
      if (name !== 'full width' || height === 120) expect(isBeside).toBe(true);
    }
  });

  it('starts at the edge of a room narrower than itself', () => {
    expect(popupPlace(rect(20, 60, 10, 10), SIZE, { ...ROOM, width: 200 })).toEqual({ left: ROOM.left, top: ROOM.top });
  });
});

describe('the bar of a text', () => {
  const frame = { left: 0, top: 100, width: 500, height: 280 };
  const bar = { width: 400, height: 180 };

  it('stands above the text, or below it', () => {
    expect(barPlace({ left: 20, top: 330, width: 100, height: 30 }, bar, frame)).toEqual({ left: 20, top: 124 });
    expect(barPlace({ left: 20, top: 110, width: 100, height: 30 }, bar, frame)).toEqual({ left: 20, top: 152 });
  });

  it('never covers a text in the middle, even without room for it in the frame', () => {
    expect(barPlace({ left: 300, top: 200, width: 150, height: 70 }, bar, frame)).toEqual({ left: 100, top: 282 });
  });
});
