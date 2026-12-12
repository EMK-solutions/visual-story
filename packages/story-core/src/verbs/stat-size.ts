import { kindSpec } from '../kinds';
import type { SlotContent } from '../types';
import type { Size } from './arrange';

/** A `stat` whose type follows its box (`sizedBy: 'box'`): its natural size, and what the layouts measure it by. */

export type StatContent = Extract<SlotContent, { kind: 'stat' }>;

export interface StatMeasure {
  /** Natural size in design pixels. */
  size: Size;
  /** The smallest share of `size` at which it can be read. */
  min: number;
  /** Font size of the number at `size`. With a `size` in the body, it then grows no larger than the title. Omitted: it may. */
  font?: number;
  /** The scale at which its number is as large as one gets in a tile. */
  most?: number;
}

/** Not built yet (KL4): today's size, which is also the smallest. */
export function measureStat(_content: StatContent): StatMeasure {
  return { size: kindSpec('stat').baseSize, min: 1 };
}
