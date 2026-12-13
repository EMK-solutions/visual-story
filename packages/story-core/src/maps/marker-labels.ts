import type { Box, Size } from '../verbs/arrange';
import type { MarkerSide } from '../types';

/** Size of a marker on the frame, in frame pixels at every zoom, and how much larger it is when it is emphasised (`highlight` 1). */
export const MARKER = { size: 16, growth: 0.6 } as const;

/**
 * The labels of a marker, in frame pixels: type of its name and its figure, the space
 * between the marker and its labels, and what the boxes of name and figure share, as
 * neither fills its own.
 */
export const MARKER_LABEL = { nameFont: 22, figureFont: 28, gap: 2, overlap: 6 } as const;

export interface MarkerLabel {
  /** The place of the marker. */
  at: { x: number; y: number };
  /** Half of the largest size the marker gets, so its labels stay where they are, and clear of it, when it grows. */
  radius: number;
  name?: Size;
  figure?: Size;
  /** Set by the author. */
  side?: MarkerSide;
}

/**
 * Boxes of the name and the figure around a marker, in frame pixels. Beside it, the name
 * is level with the marker and the figure stands under the name. Above and below it, both
 * are centred on it. The name is always the upper one.
 */
export function markerLabelBoxes({ at, radius, name, figure }: MarkerLabel, side: MarkerSide): { name?: Box; figure?: Box } {
  const away = radius + MARKER_LABEL.gap;
  const overlap = name && figure ? MARKER_LABEL.overlap : 0;
  const height = (name?.height ?? 0) + (figure?.height ?? 0) - overlap;
  const beside = at.y - ((name ?? figure)?.height ?? 0) / 2;
  const top = { right: beside, left: beside, above: at.y - away - height, below: at.y + away }[side];
  const placed = (size: Size, y: number): Box => ({ x: side === 'right' ? at.x + away : side === 'left' ? at.x - away - size.width : at.x - size.width / 2, y, ...size });
  return {
    ...(name ? { name: placed(name, top) } : {}),
    ...(figure ? { figure: placed(figure, top + (name ? name.height - overlap : 0)) } : {}),
  };
}
