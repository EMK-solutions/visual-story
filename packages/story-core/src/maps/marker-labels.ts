import type { Box, Size } from '../verbs/arrange';
import type { MarkerSide, NameSize } from '../types';
import { lettersBox } from './label-size';

/** Size of a marker on the frame, in frame pixels at every zoom, and how much larger it is when it is emphasised (`highlight` 1). */
export const MARKER = { size: 16, growth: 0.6 } as const;

/**
 * The labels of a marker, in frame pixels: type of its name and its figure by `nameSize`, the space
 * between the marker at its largest and its labels, and what the boxes of name and figure share at
 * the normal size, as neither fills its own.
 */
export const MARKER_LABEL = {
  fonts: { small: { name: 18, figure: 24 }, normal: { name: 22, figure: 28 }, large: { name: 28, figure: 36 } },
  gap: 6,
  overlap: 6,
} as const;

export interface MarkerLabel {
  /** The place of the marker. */
  at: { x: number; y: number };
  /** Half of the largest size the marker gets, so its labels stay where they are, and clear of it, when it grows. */
  radius: number;
  name?: Size;
  figure?: Size;
  /** Omitted: `normal`. */
  nameSize?: NameSize;
  /** Set by the author. */
  side?: MarkerSide;
}

/**
 * Boxes of the name and the figure around a marker, in frame pixels. Beside it, the name
 * is level with the marker and the figure stands under the name. Above and below it, both
 * are centred on it. The name is always the upper one.
 */
export function markerLabelBoxes({ at, radius, name, figure, nameSize = 'normal' }: MarkerLabel, side: MarkerSide): { name?: Box; figure?: Box } {
  const { fonts } = MARKER_LABEL;
  const away = radius + MARKER_LABEL.gap;
  const overlap = name && figure ? (MARKER_LABEL.overlap * fonts[nameSize].name) / fonts.normal.name : 0;
  const height = (name?.height ?? 0) + (figure?.height ?? 0) - overlap;
  const beside = at.y - ((name ?? figure)?.height ?? 0) / 2;
  const top = { right: beside, left: beside, above: at.y - away - height, below: at.y + away }[side];
  const placed = (size: Size, y: number): Box => ({ x: side === 'right' ? at.x + away : side === 'left' ? at.x - away - size.width : at.x - size.width / 2, y, ...size });
  return {
    ...(name ? { name: placed(name, top) } : {}),
    ...(figure ? { figure: placed(figure, top + (name ? name.height - overlap : 0)) } : {}),
  };
}

/** The sides of a marker with what each costs: the first is taken unless something is in its way. */
const SIDE_COSTS: ReadonlyArray<readonly [MarkerSide, number]> = [['right', 0], ['left', 1], ['above', 2], ['below', 3]];
/** What an overlap costs: with a marker, a label of another one or the edge of the map, and with the name of a region. */
const IN_THE_WAY = { marker: 100, region: 10 } as const;
const MOST_ROUNDS = 10;

const replaced = (sides: readonly MarkerSide[], at: number, side: MarkerSide): MarkerSide[] => sides.map((each, index) => (index === at ? side : each));
const overlap = (a: Box, b: Box): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const isInside = (box: Box, map: Size): boolean => box.x >= 0 && box.y >= 0 && box.x + box.width <= map.width && box.y + box.height <= map.height;
const dotOf = ({ at, radius }: MarkerLabel): Box => ({ x: at.x - radius, y: at.y - radius, width: radius * 2, height: radius * 2 });
/** The letters of the labels: their boxes may share air with others. */
const labelBoxes = (label: MarkerLabel, side: MarkerSide): Box[] => {
  const { name, figure } = markerLabelBoxes(label, side);
  return [name, figure].filter((box) => box !== undefined).map((box) => lettersBox(box));
};

/**
 * The side of each marker its label stands on, in their order, so that labels of close
 * places keep apart. All begin on the right; then each in turn takes the side with the
 * least in its way, until none changes. A side set by the author stays, and the others
 * make room for it. `avoid`: the letters of the labels of regions. `map`: the size of the map the places lie on.
 */
export function chooseSides(markers: readonly MarkerLabel[], avoid: readonly Box[], map: Size): MarkerSide[] {
  const dots = markers.map(dotOf);
  const costOf = (index: number, side: MarkerSide, own: number, sides: readonly MarkerSide[]): number => {
    const taken = markers.flatMap((other, position) => (position === index ? [] : labelBoxes(other, sides[position] as MarkerSide)));
    return labelBoxes(markers[index] as MarkerLabel, side).reduce((sum, box) => {
      const hard = [...dots, ...taken].filter((each) => overlap(box, each)).length + (isInside(box, map) ? 0 : 1);
      return sum + hard * IN_THE_WAY.marker + avoid.filter((each) => overlap(box, each)).length * IN_THE_WAY.region;
    }, own);
  };
  const cheapest = (index: number, sides: readonly MarkerSide[]): MarkerSide => {
    const costs = SIDE_COSTS.map(([side, own]) => ({ side, cost: costOf(index, side, own, sides) }));
    return costs.reduce((best, each) => (each.cost < best.cost ? each : best)).side;
  };
  let sides = markers.map(({ side }) => side ?? SIDE_COSTS[0]![0]);
  for (let round = 0; round < MOST_ROUNDS; round += 1) {
    const next = markers.reduce<MarkerSide[]>((now, { side }, index) => (side ? now : replaced(now, index, cheapest(index, now))), sides);
    if (next.every((side, index) => side === sides[index])) break;
    sides = next;
  }
  return sides;
}
