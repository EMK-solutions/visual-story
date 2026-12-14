import { measureLayout } from '../layout';
import type { Camera, ElementState, FrameLayout, LayoutTrack } from '../types';
import { bounds, type Box, type Size } from './arrange';
import { largestBand, overlaps } from './free-space';
import type { ItemSpec } from './place-size';
import { TRACK_GAP, assertReadable, specOf, type LayoutWords } from './place-tracks';
import type { PlaceTitle } from './place-types';

/** The regions of a picture, as shares of the camera window. */
const SIDE_MARGIN = 0.05;
const TITLE_TOP = 0.07;
const TITLE_BOTTOM = 0.23;
const BODY_TOP = 0.27;
const BODY_BOTTOM = 0.93;
/** How far a title that grows with the items may reach, as shares of the window around the middle of its band. A card without a surface has spare room around its parts, so more of its box may. */
const GROWN_TITLE = 0.19;
const GROWN_BARE_TITLE = 0.22;
/** Columns of a title laid out as a grid. */
const TITLE_GRID_COLUMNS = 2;
const TITLE_WORDS: LayoutWords = { in: 'the title', advice: 'a shorter text' };

/** The title band and the body area. Without a title the body starts where the band would. */
export function regionAreas(camera: Camera, hasTitle: boolean): { title: Box; body: Box } {
  const band = (top: number, bottom: number): Box => ({
    x: camera.x + camera.width * SIDE_MARGIN,
    y: camera.y + camera.height * top,
    width: camera.width * (1 - SIDE_MARGIN * 2),
    height: camera.height * (bottom - top),
  });
  return { title: band(TITLE_TOP, TITLE_BOTTOM), body: band(hasTitle ? BODY_TOP : TITLE_TOP, BODY_BOTTOM) };
}

/** The title band, higher: a title no smaller than the labels below it may need more room than the band has. */
export function grownBand(camera: Camera, isBare: boolean): Box {
  const { title } = regionAreas(camera, true);
  const height = camera.height * (isBare ? GROWN_BARE_TITLE : GROWN_TITLE);
  return { ...title, y: title.y + (title.height - height) / 2, height };
}

/**
 * The title items centred in their band. `specs` hold the size each would like:
 * its box now for one already on screen, else its natural size times the title's
 * scale. They only ever shrink, together, to fit the band.
 */
export function placeTitle(title: PlaceTitle, area: Box, specs: Readonly<Record<string, ItemSpec>>, unit: number): Record<string, ElementState> {
  const { items } = title;
  const gap = TRACK_GAP * unit;
  const sizes = items.map((id) => specOf(specs, id).size);
  const layout = title.layout ?? 'row';
  const columns = layout === 'grid' ? Math.min(TITLE_GRID_COLUMNS, items.length) : items.length;
  const rows = Math.ceil(items.length / columns);
  const roomX = area.width - gap * (columns - 1);
  const across = layout === 'row' ? roomX / sizes.reduce((sum, size) => sum + size.width, 0) : roomX / columns / Math.max(...sizes.map((size) => size.width));
  const down = (area.height - gap * (rows - 1)) / rows / Math.max(...sizes.map((size) => size.height));
  const scale = Math.min(1, across, down);
  assertReadable(TITLE_WORDS, items.length, Object.fromEntries(items.map((id) => [id, scale])), specs);
  const children = items.map((id, index) => ({ id, ...scaled(sizes[index] as Size, scale) }));
  const tracks = (count: number): LayoutTrack[] => Array.from({ length: count }, () => ({ fr: 1 }));
  const frame: FrameLayout =
    layout === 'row'
      ? { display: 'flex', direction: 'row', gap, justify: 'center', align: 'center', children }
      : { display: 'grid', gap, columns: tracks(columns), rows: tracks(rows), children };
  return measureLayout(frame, area);
}

const scaled = (size: Size, by: number): Size => ({ width: size.width * by, height: size.height * by });

/** The largest band of `area` beside the boxes that reach into it. Null when none is left. `isCorner`: one of them is a region in a corner. */
export function freeArea(area: Box, taken: readonly Box[], gap: number, isCorner = false): Box | null {
  const occupied = bounds(taken.filter((box) => overlaps(box, area)));
  return occupied ? (largestBand(area, occupied, gap, isCorner)?.stage ?? null) : area;
}
