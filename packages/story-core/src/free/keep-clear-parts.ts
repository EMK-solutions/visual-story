import type { DrawingContent, DrawingNode } from '../drawing';
import { boxOf, isPainted, itemsOf, type Item } from '../drawing-paint';

/** What the check of the place under a speaker reads of boxes and drawings (RS P5): its limits, shared boxes, and what a drawing paints there. */

/** What the check of the place under a speaker in a corner allows. Sizes in pixels as seen. */
export const KEEP_CLEAR_LIMITS = {
  /** Share of an element's own box that may lie in the place. */
  covered: 0.02,
  /** An overlap deeper than this both ways counts whatever its share: 36 px of a large panel are under 2% of it. */
  deepest: 24,
  /** An element that holds or grounds others, and that no area placed, is a ground above this share of the picture. */
  ground: 0.5,
  /** A drawing above this one is judged by what it paints in the place, a smaller one by its box. */
  largeDrawing: 0.4,
  /** A drawing has a ground in the place when one filled part covers more than this share of it. */
  groundPart: 0.5,
  /** A shape on that ground is hidden when more than this share of it lies in the place. */
  shape: 0.5,
  /** Thinner or fainter shapes are lines, shadows and texture. */
  thinnest: 24,
  faintest: 0.3,
  /** A part that runs through the whole width of the place and this far past it on a side is a floor or a wall, when it is filled … */
  past: 44,
  /** … or a line at most this high. */
  flat: 100,
  /** Room the advice leaves beside the place. */
  gap: 24,
} as const;

export interface PlainBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The part two boxes share; its sides are 0 when they lie apart. */
export function sharedBox(a: PlainBox, b: PlainBox): { width: number; height: number } {
  return {
    width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)),
    height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)),
  };
}

export const areaOf = ({ width, height }: { width: number; height: number }): number => width * height;

/** The share of `box` that lies in `place`. */
export const shareIn = (box: PlainBox, place: PlainBox): number => (areaOf(box) > 0 ? areaOf(sharedBox(box, place)) / areaOf(box) : 0);

/** Whether two boxes share more than the check lets pass both ways. `scale`: pixels per unit of the boxes. */
export function isDeep(box: PlainBox, place: PlainBox, scale = 1): boolean {
  const { width, height } = sharedBox(box, place);
  return Math.min(width, height) * scale > KEEP_CLEAR_LIMITS.deepest;
}

/** Where a drawing is drawn in its box: it keeps its shape. `scale`: pixels per unit of the drawing. */
export function drawnIn({ width, height }: DrawingContent, box: PlainBox): { box: PlainBox; scale: number } {
  const scale = Math.min(box.width / width, box.height / height);
  const size = { width: width * scale, height: height * scale };
  return { box: { x: box.x + (box.width - size.width) / 2, y: box.y + (box.height - size.height) / 2, ...size }, scale };
}

/** A box of pixels in the units of a drawing. */
export function inDrawing(content: DrawingContent, box: PlainBox, place: PlainBox): { units: PlainBox; scale: number } {
  const { box: drawn, scale } = drawnIn(content, box);
  return { units: { x: (place.x - drawn.x) / scale, y: (place.y - drawn.y) / scale, width: place.width / scale, height: place.height / scale }, scale };
}

/** How opaque the groups around each part leave it, in the order of `itemsOf`. */
const groupOpacities = (parts: readonly DrawingNode[], around = 1): number[] =>
  parts.flatMap(({ tag, attrs, children }) => (tag === 'g' ? groupOpacities(children ?? [], around * (attrs?.opacity ?? 1) * (attrs?.fillOpacity ?? 1)) : [around]));

interface Painted {
  item: Item;
  box: PlainBox;
}

/** The parts of a drawing that paint and whose place can be told, without faint ones; a word counts however faint. */
function paintedParts({ parts }: DrawingContent): Painted[] {
  const opacities = groupOpacities(parts);
  return itemsOf(parts).flatMap((item, index) => {
    const { x0, y0, x1, y1 } = boxOf(item);
    if (!isPainted(item) || !Number.isFinite(x1 - x0) || !Number.isFinite(y1 - y0)) return [];
    const isFaint = item.node.tag !== 'text' && item.alpha * (opacities[index] ?? 1) < KEEP_CLEAR_LIMITS.faintest;
    return isFaint ? [] : [{ item, box: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } }];
  });
}

/** Whether a part covers what lies behind it: a line has no inside to fill. */
const isFilled = ({ item }: Painted): boolean => item.fill !== 'none' && item.node.tag !== 'line';

/** The outline of a rectangle around the whole place paints nothing in it. */
const isFrameAround = ({ item, box }: Painted, place: PlainBox): boolean =>
  item.node.tag === 'rect' && item.fill === 'none' && box.x <= place.x && box.y <= place.y && box.x + box.width >= place.x + place.width && box.y + box.height >= place.y + place.height;

/** A strip of floor, a band of the wall or a ground line: it runs through the whole width of the place and past it on a side. */
function runsThrough(part: Painted, place: PlainBox, scale: number): boolean {
  const { item, box } = part;
  // `boxOf` leaves room for a mitred corner, twice the stroke on each side: a line is only as high as its way and its stroke.
  const height = item.stroke === undefined ? box.height : box.height - 3 * item.strokeWidth;
  const past = KEEP_CLEAR_LIMITS.past / scale;
  const [left, right] = [place.x - box.x, box.x + box.width - place.x - place.width];
  const isThrough = Math.min(left, right) >= 0 && Math.max(left, right) >= past;
  return isThrough && (isFilled(part) || height * scale <= KEEP_CLEAR_LIMITS.flat);
}

/** Words of a drawing, and where they stand in its units. */
interface DrawnWords {
  text: string;
  box: PlainBox;
}

export interface DrawnUnder {
  /** A filled part covers most of the place: the drawing's ground runs on under the speaker. */
  hasGround: boolean;
  /** The words that lie in the place. */
  words: DrawnWords[];
  /** The boxes, in the drawing's units, of the shapes mostly hidden in the place with a ground; without one, of every painted part that reaches into it, floors and ground lines left out. */
  shapes: PlainBox[];
}

/** What a drawing paints in the place. `place`: in the drawing's units; `scale`: pixels per unit. */
export function drawnUnder(content: DrawingContent, place: PlainBox, scale: number): DrawnUnder {
  const painted = paintedParts(content);
  const isWord = ({ item }: Painted): boolean => item.node.tag === 'text';
  const shapes = painted.filter((part) => !isWord(part));
  const hasGround = shapes.some((part) => isFilled(part) && shareIn(place, part.box) > KEEP_CLEAR_LIMITS.groundPart);
  const isHidden = ({ box }: Painted): boolean =>
    Math.min(box.width, box.height) * scale >= KEEP_CLEAR_LIMITS.thinnest && areaOf(box) < areaOf(place) && shareIn(box, place) > KEEP_CLEAR_LIMITS.shape;
  const reachesIn = (part: Painted): boolean => !isFrameAround(part, place) && !runsThrough(part, place, scale) && isDeep(part.box, place, scale);
  const words = painted.filter((part) => isWord(part) && shareIn(part.box, place) > KEEP_CLEAR_LIMITS.covered).map(({ item, box }) => ({ text: (item.node.text ?? '').trim(), box }));
  return { hasGround, words: words.filter(({ text }) => text !== ''), shapes: shapes.filter(hasGround ? isHidden : reachesIn).map(({ box }) => box) };
}
