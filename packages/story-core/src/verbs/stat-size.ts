import type { SlotContent } from '../types';
import type { Size } from './arrange';
import { lineEms } from './letters';
import { formatStat } from './stat-value';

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

/** Type sizes of the number and its caption, at natural size, and the height of the box with and without a caption. `StatFace` has the same proportions. */
export const STAT_NUMBER_FONT = 112;
export const STAT_CAPTION_FONT = 34;
export const STAT_HEIGHT = { plain: 200, captioned: 270 } as const;
/** Room beside the words, on each side. */
const SIDE = 44;
/** Bold figures run wider than the letter table says. */
const NUMBER_SLACK = 1.1;
const CAPTION_SLACK = 1.05;
/** The smallest type on the frame, in design pixels, and the smallest number. */
const LEAST_CAPTION = 20;
const LEAST_NUMBER = 40;

/** The scale at which a number is as large as one gets in a tile or alone: 300 px type. */
export const STAT_MOST = 300 / STAT_NUMBER_FONT;

/** The number as it is written when it has counted up. */
export const statText = (content: StatContent): string => formatStat(content, content.value);

/** Natural height of a stat: with a caption it is taller. */
export const statHeight = ({ label }: Pick<StatContent, 'label'>): number => (label ? STAT_HEIGHT.captioned : STAT_HEIGHT.plain);

/** Width from the letters of the wider of its number and caption, the number at its final value. */
export function measureStat(content: StatContent): StatMeasure {
  const number = lineEms(statText(content)) * STAT_NUMBER_FONT * NUMBER_SLACK;
  const caption = lineEms(content.label) * STAT_CAPTION_FONT * CAPTION_SLACK;
  const width = Math.ceil(Math.max(number, caption) + 2 * SIDE);
  const min = content.label ? LEAST_CAPTION / STAT_CAPTION_FONT : LEAST_NUMBER / STAT_NUMBER_FONT;
  return { size: { width, height: statHeight(content) }, min, most: STAT_MOST };
}
