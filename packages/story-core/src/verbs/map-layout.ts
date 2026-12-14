import type { ContentOf } from '../kinds';
import { getMap, getRegion, splitRegionRef } from '../maps';
import { NAME_FONTS, isLabelBelow, labelHeight, lettersBox, regionNameFont } from '../maps/label-size';
import { markerCountry } from '../maps/marker-country';
import { MARKER, MARKER_LABEL, markerLabelBoxes, type MarkerLabel } from '../maps/marker-labels';
import { legendText } from '../maps/paint';
import { projectLonLat } from '../maps/projection';
import { childrenOf } from '../nesting';
import type { Camera, Element } from '../types';
import { center, type Box, type Size } from './arrange';
import { STATEMENT_FONT, textFont, textSize, type CompositeLayout } from './children';
import { lineEms, splitName } from './letters';
import { freePlace, isTaken, type LabelLine } from './name-place';

/**
 * Where a map's regions and their labels lie. The boxes come from the map index, in
 * map units, so a region keeps its place on the map at every size. Boxes of
 * neighbours overlap; that is expected.
 */

/** Box heights of a region's name (one line) and figure, in map units, at the largest size: their type is 28 and 36. */
const NAME_HEIGHT = 54;
const FIGURE_HEIGHT = 70;
/** The boxes of a name and the figure below it share this much, as neither fills its own. */
const LABEL_OVERLAP = 8;
/** Space between a region and the labels under it, in map units. Small, as a name's box has air above its letters. */
const BELOW_GAP = 2;
const MAP_ASPECT = 16 / 9;

export function mapSize({ map }: ContentOf<'map'>): Size {
  const index = getMap(map);
  if (!index) throw new Error(`Unknown map "${map}"`);
  return { width: index.width, height: index.height };
}

const indexOf = ({ region }: ContentOf<'region'>) => {
  const found = getRegion(region);
  if (!found) throw new Error(`Unknown region "${region}"`);
  return found;
};

/** A region's box on its map, in map units. */
export function regionBox(content: ContentOf<'region'>): Box {
  return indexOf(content).box;
}

/** The place of a marker on its map, in map units, and the size of its labels, in frame pixels. */
export function markerLabel(marker: Element, elements: readonly Element[]): MarkerLabel {
  const { content } = marker;
  const map = elements.find(({ id }) => id === marker.parentId)?.content;
  const index = map?.kind === 'map' ? getMap(map.map) : undefined;
  if (content.kind !== 'marker' || !index) throw new Error(`"${marker.id}" is not a marker on a map`);
  const sizeOf = (id: string | undefined, font: number): Size | undefined => {
    const label = elements.find((each) => each.id === id)?.content;
    return label?.kind === 'text' ? textSize(label.text, font / STATEMENT_FONT) : undefined;
  };
  const fonts = MARKER_LABEL.fonts[content.nameSize ?? 'normal'];
  const name = sizeOf(content.nameId, fonts.name);
  const figure = sizeOf(content.figureId, fonts.figure);
  return {
    at: projectLonLat(index, content.lon, content.lat),
    radius: ((content.size ?? MARKER.size) * (1 + MARKER.growth)) / 2,
    ...(name ? { name } : {}),
    ...(figure ? { figure } : {}),
    ...(content.nameSize ? { nameSize: content.nameSize } : {}),
    ...(content.labelAt ? { side: content.labelAt } : {}),
  };
}

/** Where a marker is on its map, in map units, and around it, in frame pixels, the box of its dot and those of its labels. */
export function markerBoxes(marker: Element, elements: readonly Element[]): { at: { x: number; y: number }; dot: Box; labels: Record<string, Box> } {
  const label = markerLabel(marker, elements);
  const { nameId, figureId, size = MARKER.size } = marker.content as ContentOf<'marker'>;
  const { name, figure } = markerLabelBoxes({ ...label, at: { x: 0, y: 0 } }, label.side ?? 'right');
  return {
    at: label.at,
    dot: { x: -size / 2, y: -size / 2, width: size, height: size },
    labels: { ...(nameId !== undefined && name ? { [nameId]: name } : {}), ...(figureId !== undefined && figure ? { [figureId]: figure } : {}) },
  };
}

/** A map at its natural size, and the boxes of its regions and its markers with their labels, as large as in a view of the whole map. */
export function mapLayout(map: Element, elements: readonly Element[]): CompositeLayout {
  if (map.content.kind !== 'map') throw new Error(`"${map.id}" is not a map`);
  const boxes = childrenOf(elements, map.id).flatMap((child): Array<[string, Box]> => {
    if (child.content.kind === 'region') return [[child.id, regionBox(child.content)]];
    if (child.content.kind !== 'marker') return [];
    const { at, dot, labels } = markerBoxes(child, elements);
    return Object.entries({ [child.id]: dot, ...labels }).map(([id, box]) => [id, { ...box, x: at.x + box.x, y: at.y + box.y }]);
  });
  return { size: mapSize(map.content), boxes: Object.fromEntries(boxes) };
}

/**
 * A region at its natural size, and the boxes of its labels, centred on its anchor, or
 * under the region for one that is set so (`labelSide`). A
 * region that has a figure keeps the room for it while it is hidden, so its name does not
 * move when the figure appears. The type gets smaller with the land around the anchor, the
 * figure along with the name; labels may still be larger than the region.
 *
 * `zoom`: the width of the map on the frame over that of the frame. Above 1 the labels get
 * the size that suits the land as large as it is drawn, in frame pixels. `isCloseUp`: the region a zoom went into (`isCloseUp` in
 * `map-sizes.ts`), whose labels are large however near the camera is.
 */
export function regionLayout(region: Element, elements: readonly Element[], zoom = 1, isCloseUp = false): CompositeLayout {
  const { content } = region;
  if (content.kind !== 'region') throw new Error(`"${region.id}" is not a region`);
  const place = indexOf(content);
  const { box, anchor } = place;
  const name = nameOf(region, elements);
  const isBelow = isLabelBelow(place, name, zoom);
  /** Map units per unit of the label sizes. */
  const unit = 1 / Math.max(1, zoom);
  const font = name ? regionNameFont(name.text, place, name.lines, content.nameSize, zoom, isCloseUp) : NAME_FONTS[0];
  const usual = labelBlock(region, elements, (font / NAME_FONTS[0]) * unit);
  const size = { width: box.width, height: box.height };
  if (isBelow) return { size, boxes: placedLabels(usual, box.width / 2, box.height + BELOW_GAP * unit) };
  const from = { x: anchor.x, y: labelHeight(place, zoom, isCloseUp) };
  const { block, at } = (isCloseUp ? clearedLabels(region, elements, { from, font, zoom }) : undefined) ?? { block: usual, at: from };
  return { size, boxes: placedLabels(block, at.x - box.x, at.y - box.y - block.height / 2) };
}

/** The words of a region's name. */
const nameOf = (region: Element, elements: readonly Element[]): ContentOf<'text'> | undefined => {
  const { content } = region;
  const name = content.kind === 'region' ? childrenOf(elements, region.id).find(({ id }) => id === content.nameId)?.content : undefined;
  return name?.kind === 'text' ? name : undefined;
};

/** The labels of a region, one under the other. */
interface LabelBlock {
  labels: Array<Size & { id: string; content: ContentOf<'text'> }>;
  /** What two boxes share. */
  overlap: number;
  height: number;
}

/** The name and the figure under it. `scale`: their size over the largest (`NAME_HEIGHT`, `FIGURE_HEIGHT`), in map units. */
function labelBlock(region: Element, elements: readonly Element[], scale: number): LabelBlock {
  const { content } = region;
  const { nameId, figureId } = content.kind === 'region' ? content : { nameId: undefined, figureId: undefined };
  const overlap = LABEL_OVERLAP * scale;
  const children = childrenOf(elements, region.id);
  const labels = [
    { id: nameId, height: NAME_HEIGHT },
    { id: figureId, height: FIGURE_HEIGHT },
  ].flatMap(({ id, height }) => {
    const label = children.find((child) => child.id === id);
    return label?.content.kind === 'text' ? [{ id: label.id, content: label.content, ...textSize(label.content.text, height * scale, label.content.lines, splitName) }] : [];
  });
  return { labels, overlap, height: labels.reduce((sum, { height }) => sum + height, 0) - overlap * Math.max(0, labels.length - 1) };
}

/** A region's name in type of `font` frame pixels, and its figure under it, around x = 0 and from y = 0 down. */
export function labelBoxesAt(region: Element, elements: readonly Element[], font: number): Record<string, Box> {
  return placedLabels(labelBlock(region, elements, font / NAME_FONTS[0]), 0, 0);
}

/** The boxes of the labels around a vertical line, from `top` down. */
function placedLabels({ labels, overlap }: LabelBlock, middle: number, top: number): Record<string, Box> {
  const boxes: Record<string, Box> = {};
  let y = top;
  for (const { id, width, height } of labels) {
    boxes[id] = { x: middle - width / 2, y, width, height };
    y += height - overlap;
  }
  return boxes;
}

/** The lines of labels as the search for a free place needs them. */
function linesOf(block: LabelBlock): LabelLine[] {
  const boxes = placedLabels(block, 0, -block.height / 2);
  return block.labels.map(({ id, content: { text, lines } }) => {
    const box = boxes[id] as Box;
    const letters = lettersBox(box, lines);
    const words = textFont(box.height, lines) * Math.max(...(lines === 2 ? splitName(text) : [text]).map(lineEms));
    return { top: letters.y, bottom: letters.y + letters.height, box: box.width, words };
  });
}

/** The markers that stand in a country, at their largest, and the letters of their labels, as large as they are at this zoom, in map units. Those that wait count too, so the name does not move when they appear. */
function markersIn(region: Element, elements: readonly Element[], zoom: number): Box[] {
  const ref = region.content.kind === 'region' ? splitRegionRef(region.content.region) : undefined;
  const map = ref && getMap(ref.mapId);
  if (!map || region.parentId === undefined) return [];
  return childrenOf(elements, region.parentId).flatMap((marker) => {
    if (marker.content.kind !== 'marker' || markerCountry(map, marker.content) !== ref.code) return [];
    const { at, dot, labels } = markerBoxes(marker, elements);
    const growth = 1 + MARKER.growth;
    const grown = { x: dot.x * growth, y: dot.y * growth, width: dot.width * growth, height: dot.height * growth };
    return [grown, ...Object.values(labels).map((label) => lettersBox(label))].map((box) => ({ x: at.x + box.x / zoom, y: at.y + box.y / zoom, width: box.width / zoom, height: box.height / zoom }));
  });
}

/** Space between the letters of a country's name and a marker or its label, where the name made room for it, in frame pixels. */
const CLEAR_OF_MARKERS = 8;
/** By how much a name gets smaller until it fits beside them. */
const FONT_STEP = 2;

interface UsualLabels {
  /** The middle of the labels on the map. */
  from: { x: number; y: number };
  /** Type of the name in frame pixels. */
  font: number;
  zoom: number;
}

/**
 * The labels of a country the camera went into, when a marker of the country or its label
 * stands on their usual place: the nearest free place on the land, at the size they have, or
 * at the largest smaller one that has a place. Undefined when nothing is in the way, and when
 * no place is free: the labels then stay, and the lint reports the overlap.
 */
function clearedLabels(region: Element, elements: readonly Element[], { from, font, zoom }: UsualLabels): { block: LabelBlock; at: { x: number; y: number } } | undefined {
  if (region.content.kind !== 'region') return undefined;
  const { box, land } = indexOf(region.content);
  const taken = markersIn(region, elements, zoom);
  const blockOf = (size: number): LabelBlock => labelBlock(region, elements, size / NAME_FONTS[0] / zoom);
  if (!land || !isTaken({ lines: linesOf(blockOf(font)), taken, gap: 0 }, from)) return undefined;
  for (let size = font; size >= NAME_FONTS[NAME_FONTS.length - 1]!; size -= FONT_STEP) {
    const block = blockOf(size);
    const at = freePlace({ from, lines: linesOf(block), taken, gap: CLEAR_OF_MARKERS / zoom, box, land });
    if (at) return { block, at };
  }
  return undefined;
}

/** Whether the labels of a country the camera went into made room for a marker. They then lie on the land with every letter. */
export function isMovedAside(region: Element, elements: readonly Element[], zoom: number): boolean {
  if (region.content.kind !== 'region') return false;
  const place = indexOf(region.content);
  const name = nameOf(region, elements);
  if (isLabelBelow(place, name, zoom)) return false;
  const font = name ? regionNameFont(name.text, place, name.lines, region.content.nameSize, zoom, true) : NAME_FONTS[0];
  return clearedLabels(region, elements, { from: { x: place.anchor.x, y: labelHeight(place, zoom, true) }, font, zoom }) !== undefined;
}

/** The largest box of a map's shape (16:9) in a window, in its middle. */
export function mapBoxIn(window: Box): Box {
  const width = Math.min(window.width, window.height * MAP_ASPECT);
  const height = width / MAP_ASPECT;
  const middle = center(window);
  return { x: middle.x - width / 2, y: middle.y - height / 2, width, height };
}

/** Measures of a legend at its natural size, in frame pixels. The player draws with the same. */
export const LEGEND = {
  titleFont: 28,
  titleHeight: 46,
  cell: { width: 84, height: 26 },
  font: 24,
  /** From the bottom of the cells to the bottom of the labels under their edges. */
  labelHeight: 36,
  /** Between two labels, when long ones make the cells wider. */
  labelGap: 12,
  /** Above the cell for regions without data, which has a row of its own. */
  noDataGap: 18,
  /** Between that cell and its name. */
  noDataTextGap: 14,
  /** Between that row and the line about heights. */
  rowGap: 12,
  /** The line about heights: as high as its letters with their tails, or its box cuts them off. */
  heightsRow: 36,
} as const;

export interface LegendLayout {
  size: Size;
  /** One per step, light to dark. The title starts at the left edge of the first. */
  cells: Box[];
  /** Middle of each label under the edges of the cells, and the top of their row. */
  labels: { x: number[]; y: number };
  noData?: Box;
  /** Left end and middle of the line that says what a height means. */
  heights?: { x: number; y: number };
}

/** Where the parts of a legend lie: title, a bar of cells with the limits under their edges, a row for "No data" and one for what a height means. */
export function legendLayout(legend: Element, elements: readonly Element[]): LegendLayout {
  const { content } = legend;
  if (content.kind !== 'legend') throw new Error(`"${legend.id}" is not a legend`);
  const { labels, noData, scale, heights } = legendText(content, elements);
  const widths = labels.map((text) => lineEms(text) * LEGEND.font);
  const width = Math.max(LEGEND.cell.width, ...widths.slice(1).map((each, index) => (each + (widths[index] as number)) / 2 + LEGEND.labelGap));
  const left = (widths[0] as number) / 2;
  const top = content.title ? LEGEND.titleHeight : 0;
  const cells = [...scale.breaks, scale.max].map((_, index) => ({ x: left + index * width, y: top, width, height: LEGEND.cell.height }));
  const barEnd = left + cells.length * width;
  const labelsTop = top + LEGEND.cell.height;
  const noDataCell = noData === undefined ? undefined : { x: left, y: labelsTop + LEGEND.labelHeight + LEGEND.noDataGap, ...LEGEND.cell };
  const bottom = noDataCell ? noDataCell.y + noDataCell.height : labelsTop + LEGEND.labelHeight;
  const heightsTop = bottom + (noDataCell ? LEGEND.rowGap : LEGEND.noDataGap);
  const ends = [
    barEnd + (widths.at(-1) as number) / 2,
    left + lineEms(content.title ?? '') * LEGEND.titleFont,
    ...(noDataCell ? [noDataCell.x + noDataCell.width + LEGEND.noDataTextGap + lineEms(noData ?? '') * LEGEND.font] : []),
    ...(heights === undefined ? [] : [left + lineEms(heights) * LEGEND.font]),
  ];
  return {
    size: { width: Math.max(...ends), height: heights === undefined ? bottom : heightsTop + LEGEND.heightsRow },
    cells,
    labels: { x: [left, ...cells.map((cell) => cell.x + cell.width)], y: labelsTop },
    ...(noDataCell ? { noData: noDataCell } : {}),
    ...(heights === undefined ? {} : { heights: { x: left, y: heightsTop + LEGEND.heightsRow / 2 } }),
  };
}

export function legendSize(legend: Element, elements: readonly Element[]): Size {
  return legendLayout(legend, elements).size;
}

export const CORNERS = ['bottom-left', 'bottom-right', 'top-left', 'top-right'] as const;
export type Corner = (typeof CORNERS)[number];
/** Space to both edges, as a share of the view's height. */
const CORNER_MARGIN = 0.05;

/** A box of a size in a corner of the view. */
export function cornerBox({ width, height }: Size, view: Camera, corner: Corner): Box {
  const margin = view.height * CORNER_MARGIN;
  return {
    x: corner.endsWith('left') ? view.x + margin : view.x + view.width - margin - width,
    y: corner.startsWith('top') ? view.y + margin : view.y + view.height - margin - height,
    width,
    height,
  };
}
