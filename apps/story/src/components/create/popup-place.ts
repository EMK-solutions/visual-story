/** Where a pop-up beside a part of the frame stands: the note while enlarged, and the bar of a text. Pure. */

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

type Size = Pick<Rect, 'width' | 'height'>;
type Place = Pick<Rect, 'left' | 'top'>;

/** Between the part and the pop-up. */
const GAP_PX = 12;

/** The start nearest to `at` for something `size` long, inside the room from `from`, `length` long. */
const pushedInside = (at: number, size: number, from: number, length: number): number => Math.max(from, Math.min(at, from + length - size));

const isInside = ({ left, top }: Place, { width, height }: Size, room: Rect): boolean =>
  left >= room.left && top >= room.top && left + width <= room.left + room.width && top + height <= room.top + room.height;

/**
 * Beside the part, wholly inside the room: right, left, below, above, the first that fits, 12 px away; else, and without a
 * part, at the top right of the room. Its other axis is centred on the part and pushed inside.
 */
export function popupPlace(part: Rect | null, size: Size, room: Rect): Place {
  const corner: Place = { left: Math.max(room.left, room.left + room.width - size.width), top: room.top };
  if (part === null) return corner;
  const left = pushedInside(part.left + (part.width - size.width) / 2, size.width, room.left, room.width);
  const top = pushedInside(part.top + (part.height - size.height) / 2, size.height, room.top, room.height);
  const sides: Place[] = [
    { left: part.left + part.width + GAP_PX, top },
    { left: part.left - GAP_PX - size.width, top },
    { left, top: part.top + part.height + GAP_PX },
    { left, top: part.top - GAP_PX - size.height },
  ];
  return sides.find((place) => isInside(place, size, room)) ?? corner;
}

/** Leaves room for the name tag above the part. */
const BAR_GAP_PX = 26;

/** The part of the bar that stays over the frame. */
const LEAST_IN_ROOM_PX = 48;

/** For the bar of a text: above it, else below it, there also past the end of the room, over the caption: what is changed stays in sight. Its left edge is the text's, pushed inside. */
export function barPlace(part: Rect | null, size: Size, room: Rect): Place {
  if (part === null) return { left: room.left, top: room.top };
  const left = pushedInside(part.left, size.width, room.left, room.width);
  const above = part.top - BAR_GAP_PX - size.height;
  if (above >= room.top) return { left, top: above };
  // A running text can fill the frame: then over its end.
  return { left, top: Math.max(room.top, Math.min(part.top + part.height + GAP_PX, room.top + room.height - LEAST_IN_ROOM_PX)) };
}
