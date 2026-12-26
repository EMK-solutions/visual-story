/** Where the note pop-up of the enlarged frame stands. Pure. */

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
