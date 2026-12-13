import type { Camera, Frame } from '../types';
import { center, type Box, type Size } from './arrange';

/** Where the numbers of a country stand when the camera is close to it: in a column beside it, never on it. */

/** In frame pixels. */
export const REGION_NUMBERS = {
  /** Between the country and the column. */
  beside: 96,
  /** Between two numbers. */
  between: 48,
  /** Free at least at the left and right of both, and above and below the column. */
  margin: { x: 96, y: 76 },
  most: 3,
} as const;
/** The smallest share of their natural size at which numbers still read from the back of a room: their label then has 28 px. */
const LEAST_SCALE = 0.5;

export type NumbersSide = 'right' | 'left';

export interface RegionNumbersQuery {
  /** The country in the world. */
  target: Box;
  /** The view that shows it at its size, wherever it stands in it. */
  window: Camera;
  frame: Frame;
  /** Natural sizes of the numbers in frame pixels, from top to bottom. */
  sizes: readonly Size[];
  side: NumbersSide;
}

/**
 * The view with the country and the column of numbers together in its middle, equally close
 * as `window`, and the boxes of the numbers in the world. All numbers are as wide as the
 * widest. They get smaller when the room is narrow. Undefined when they would get too small
 * to read.
 */
export function numbersBeside({ target, window, frame, sizes, side }: RegionNumbersQuery): { window: Camera; boxes: Box[] } | undefined {
  const { beside, between, margin } = REGION_NUMBERS;
  /** World units per frame pixel. */
  const unit = window.width / frame.designWidth;
  const country = target.width / unit;
  const widest = Math.max(...sizes.map(({ width }) => width));
  const natural = sizes.reduce((sum, { height }) => sum + height, between * (sizes.length - 1));
  const room = { width: frame.designWidth - 2 * margin.x - beside - country, height: frame.designHeight - 2 * margin.y };
  const scale = Math.min(1, room.width / widest, room.height / natural);
  if (scale < LEAST_SCALE) return undefined;
  const width = widest * scale;
  const left = (frame.designWidth - country - beside - width) / 2;
  const countryLeft = side === 'right' ? left : left + width + beside;
  const columnLeft = side === 'right' ? left + country + beside : left;
  const view = { ...window, x: target.x - countryLeft * unit, y: center(target).y - window.height / 2 };
  const top = (frame.designHeight - natural * scale) / 2;
  const boxes = sizes.map(({ height }, index): Box => {
    const above = sizes.slice(0, index).reduce((sum, each) => sum + each.height + between, 0);
    return { x: view.x + columnLeft * unit, y: view.y + (top + above * scale) * unit, width: width * unit, height: height * scale * unit };
  });
  return { window: view, boxes };
}
