import type { ContentOf } from '../kinds';
import { getMap, getRegion } from '../maps';
import { NAME_FONTS, regionNameFont } from '../maps/label-size';
import { legendText } from '../maps/paint';
import { childrenOf } from '../nesting';
import type { Camera, Element } from '../types';
import { center, type Box, type Size } from './arrange';
import { textSize, type CompositeLayout } from './children';
import { lineEms } from './letters';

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

/** A map at its natural size, and the boxes of its regions. */
export function mapLayout(map: Element, elements: readonly Element[]): CompositeLayout {
  if (map.content.kind !== 'map') throw new Error(`"${map.id}" is not a map`);
  const regions = childrenOf(elements, map.id).flatMap(({ id, content }): Array<[string, Box]> => (content.kind === 'region' ? [[id, regionBox(content)]] : []));
  return { size: mapSize(map.content), boxes: Object.fromEntries(regions) };
}

/**
 * A region at its natural size, and the boxes of its labels, centred on its anchor, or
 * under the region for one that is set so (`labelSide`). A
 * region that has a figure keeps the room for it while it is hidden, so its name does not
 * move when the figure appears. The type gets smaller with the land around the anchor, the
 * figure along with the name; labels may still be larger than the region.
 */
export function regionLayout(region: Element, elements: readonly Element[]): CompositeLayout {
  const { content } = region;
  if (content.kind !== 'region') throw new Error(`"${region.id}" is not a region`);
  const place = indexOf(content);
  const { box, anchor } = place;
  const isBelow = place.labelSide === 'below';
  const children = childrenOf(elements, region.id);
  const words = children.find(({ id }) => id === content.nameId)?.content;
  const scale = words?.kind === 'text' ? regionNameFont(words.text, place, words.lines) / NAME_FONTS[0] : 1;
  const overlap = LABEL_OVERLAP * scale;
  const labels = [
    { id: content.nameId, height: NAME_HEIGHT },
    { id: content.figureId, height: FIGURE_HEIGHT },
  ].flatMap(({ id, height }) => {
    const label = children.find((child) => child.id === id);
    return label?.content.kind === 'text' ? [{ id: label.id, ...textSize(label.content.text, height * scale, label.content.lines) }] : [];
  });
  const boxes: Record<string, Box> = {};
  const block = labels.reduce((sum, { height }) => sum + height, 0) - overlap * Math.max(0, labels.length - 1);
  const middle = isBelow ? box.width / 2 : anchor.x - box.x;
  let y = isBelow ? box.height + BELOW_GAP : anchor.y - box.y - block / 2;
  for (const { id, width, height } of labels) {
    boxes[id] = { x: middle - width / 2, y, width, height };
    y += height - overlap;
  }
  return { size: { width: box.width, height: box.height }, boxes };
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
} as const;

export interface LegendLayout {
  size: Size;
  /** One per step, light to dark. The title starts at the left edge of the first. */
  cells: Box[];
  /** Middle of each label under the edges of the cells, and the top of their row. */
  labels: { x: number[]; y: number };
  noData?: Box;
}

/** Where the parts of a legend lie: title, a bar of cells with the limits under their edges, and a row for "No data". */
export function legendLayout(legend: Element, elements: readonly Element[]): LegendLayout {
  const { content } = legend;
  if (content.kind !== 'legend') throw new Error(`"${legend.id}" is not a legend`);
  const { labels, noData, scale } = legendText(content, elements);
  const widths = labels.map((text) => lineEms(text) * LEGEND.font);
  const width = Math.max(LEGEND.cell.width, ...widths.slice(1).map((each, index) => (each + (widths[index] as number)) / 2 + LEGEND.labelGap));
  const left = (widths[0] as number) / 2;
  const top = content.title ? LEGEND.titleHeight : 0;
  const cells = [...scale.breaks, scale.max].map((_, index) => ({ x: left + index * width, y: top, width, height: LEGEND.cell.height }));
  const barEnd = left + cells.length * width;
  const labelsTop = top + LEGEND.cell.height;
  const noDataCell = noData === undefined ? undefined : { x: left, y: labelsTop + LEGEND.labelHeight + LEGEND.noDataGap, ...LEGEND.cell };
  const ends = [
    barEnd + (widths.at(-1) as number) / 2,
    left + lineEms(content.title ?? '') * LEGEND.titleFont,
    ...(noDataCell ? [noDataCell.x + noDataCell.width + LEGEND.noDataTextGap + lineEms(noData ?? '') * LEGEND.font] : []),
  ];
  return {
    size: { width: Math.max(...ends), height: noDataCell ? noDataCell.y + noDataCell.height : labelsTop + LEGEND.labelHeight },
    cells,
    labels: { x: [left, ...cells.map((cell) => cell.x + cell.width)], y: labelsTop },
    ...(noDataCell ? { noData: noDataCell } : {}),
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
