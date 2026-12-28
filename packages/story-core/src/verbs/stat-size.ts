import { ESTIMATE_MEASURING, measureStyle } from '../measure';
import type { Measuring } from '../measure';
import { TEXT_STYLES } from '../text-styles';
import type { SlotContent } from '../types';
import type { Size } from './arrange';
import { splitLines } from './letters';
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

/** Type sizes of the number and its caption, at natural size, and the height of the box without a caption, with one and with one of two lines. Twice as large the number is as large as one gets, which is what a hero takes. `StatFace` has the same proportions. */
export const STAT_NUMBER_FONT = TEXT_STYLES['stat-number'].size;
export const STAT_CAPTION_FONT = TEXT_STYLES['stat-label'].size;
export const STAT_HEIGHT = { plain: 268, captioned: 350, wrapped: 414 } as const;
/** Room beside the words, on each side. */
export const STAT_SIDE = 56;
/** The estimate's rules: bold figures run wider than the letter table says. A real measurer ignores them. */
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
export const statHeight = ({ label, labelLines }: Pick<StatContent, 'label' | 'labelLines'>): number => (labelLines ? STAT_HEIGHT.wrapped : label ? STAT_HEIGHT.captioned : STAT_HEIGHT.plain);

/**
 * Width from the measured words of the wider of its number and caption, the number at its final value, and at least its
 * `width`. The words are measured without room (`{ slack }`); the room beside them is `2 × STAT_SIDE` with every measurer.
 */
export function measureStat(content: StatContent, measuring: Measuring = ESTIMATE_MEASURING): StatMeasure {
  const numberStyle = measureStyle('stat-number', measuring.font, {}, { slack: NUMBER_SLACK });
  const labelStyle = measureStyle('stat-label', measuring.font, {}, { slack: CAPTION_SLACK });
  const captionWidth = (line: string): number => measuring.measurer.lineWidth(line, labelStyle);
  const number = measuring.measurer.lineWidth(statText(content), numberStyle);
  const caption = Math.max(...(content.labelLines ? splitLines(content.label, captionWidth) : [content.label]).map(captionWidth));
  const width = Math.max(content.width ?? 0, Math.ceil(Math.max(number, caption) + 2 * STAT_SIDE));
  const min = content.label ? LEAST_CAPTION / STAT_CAPTION_FONT : LEAST_NUMBER / STAT_NUMBER_FONT;
  return { size: { width, height: statHeight(content) }, min, most: STAT_MOST };
}

/** How a stat that follows its box is drawn in a box: the scale of its natural size, and the lines of its label. */
export interface StatFit {
  scale: number;
  lines: 1 | 2;
}

/** A label of two lines is taken only when it lets the type grow by more than this. */
const TWO_LINES_GAIN = 1.08;

/**
 * The scale at which a stat fits its box both ways, so that neither its number nor its label is cut
 * at the sides of a narrow box. A label of one line that would be small goes on two lines when the box
 * has the height for them; `labelLines: 2` always has two. Without a width, the height alone sets the scale.
 */
export function statFit(content: StatContent, width: number | undefined, height: number, measuring: Measuring = ESTIMATE_MEASURING): StatFit {
  const fit = (shape: StatContent): number => Math.min(height / statHeight(shape), width === undefined ? Infinity : width / measureStat(shape, measuring).size.width);
  if (content.labelLines) return { scale: fit(content), lines: 2 };
  const one = fit(content);
  if (!content.label || width === undefined) return { scale: one, lines: 1 };
  const two = fit({ ...content, labelLines: 2 });
  return two > one * TWO_LINES_GAIN ? { scale: two, lines: 2 } : { scale: one, lines: 1 };
}

/** Space between the number and its label, at natural size. */
export const STAT_GAP = 18;

/** Where one of the two texts of a stat stands: from the top of its box, in the units of the box, with its type size. */
export interface StatLine {
  y: number;
  height: number;
  font: number;
  /** Of its widest line, without the room beside it: may be wider than the box after an edit by hand. */
  width: number;
  /** The words as they break. */
  lines: string[];
}

/** The sizes an author gave the two texts by hand, as shares of what the box gives (TE). Omitted: 1. */
export interface StatShares {
  number?: number | undefined;
  label?: number | undefined;
}

/**
 * The number and the label of a stat that follows its box, as `StatFace` stacks them about the middle. A share changes one
 * text only; the other keeps its size and makes room. A label made too wide for the box goes on two lines.
 */
export function statLines(content: StatContent, width: number, height: number, measuring: Measuring = ESTIMATE_MEASURING, shares: StatShares = {}): { number: StatLine; label: StatLine | null } {
  const { scale, lines: rows } = statFit(content, width, height, measuring);
  const row = (kind: 'stat-number' | 'stat-label', words: string, slack: number, share = 1): Omit<StatLine, 'y'> => {
    const { size, lineHeight } = TEXT_STYLES[kind];
    const font = size * scale * share;
    const style = measureStyle(kind, measuring.font, {}, { slack });
    const widthOf = (line: string): number => (measuring.measurer.lineWidth(line, style) * font) / size;
    const isLabel = kind === 'stat-label';
    const lines = isLabel && (rows === 2 || (share > 1 && widthOf(words) > width)) ? splitLines(words, widthOf) : [words];
    return { height: font * lineHeight * (isLabel ? Math.max(rows, lines.length) : 1), font, width: Math.max(...lines.map(widthOf)), lines };
  };
  const number = row('stat-number', statText(content), NUMBER_SLACK, shares.number);
  const label = row('stat-label', content.label, CAPTION_SLACK, shares.label);
  const hasLabel = content.label !== '';
  const gap = STAT_GAP * scale;
  const top = (height - number.height - (hasLabel || rows === 2 ? gap + label.height : 0)) / 2;
  return { number: { ...number, y: top }, label: hasLabel ? { ...label, y: top + number.height + gap } : null };
}
