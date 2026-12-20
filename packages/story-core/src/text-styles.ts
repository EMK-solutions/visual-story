/**
 * One table of the text kinds the player's stage draws: how each gets its font size, weight, line height and padding,
 * and the line-height keywords (`LINE_HEIGHTS`) a text may ask for.
 * The renderer (`apps/story` `SlotFace.tsx`, `LabelGhost.tsx`) and the engine's checks read the same values, so the two
 * cannot drift apart. Pure data; imports types only. Text-and-fonts doc: `story/text-and-fonts.md`.
 */
import type { ElementLook, LineHeightKeyword, SlotContent, TextStyle } from './types';

/** A share of the box height: a statement's font (the player's rule). */
export const STATEMENT_FONT = 0.52;
/** The box of a text of two lines is this much higher than that of one line in the same font. */
export const TWO_LINE_BOX = 1.5;
/** Font size of a text in a box `height` high. Two lines in a fixed box: the larger the line height, the smaller the letters (`twoLineBox`). */
export const textFont = (height: number, lines?: 2, lineHeight?: LineHeightKeyword): number => (height * STATEMENT_FONT) / (lines === 2 ? twoLineBox(lineHeight) : 1);
/** Room for the tails of g, p and y, which the clipped box of a title would cut off. The same above keeps the line in the middle. In ems. */
export const DESCENDERS = 0.12;

export const TEXT_KINDS = ['statement', 'title', 'caption', 'body', 'lane', 'stat-number', 'stat-label'] as const;
export type TextKind = (typeof TEXT_KINDS)[number];
/** The two texts of a stat that follows its box (`sizedBy: 'box'`): its number and its label. */
export type StatTextKind = 'stat-number' | 'stat-label';
export type LookWeight = NonNullable<ElementLook['weight']>;

export interface TextStyleRow {
  /** `'box'`: the size follows the box (`textFont`); a number: fixed, design px. */
  size: 'box' | number;
  /** CSS weight asked for (the font may draw it clamped, `drawnWeight`). */
  weight: number;
  /** Whether `look.weight` replaces `weight` (`LOOK_WEIGHTS`). */
  hasLookWeight: boolean;
  /** Ems; 0 everywhere today. */
  letterSpacing: number;
  /** A multiple of the font size. */
  lineHeight: number;
  /** Ems above and below a one-line text. */
  descenders: number;
  /** Design px from the element's corner to its words (a lane's title). */
  inset: number;
  /** How a text written on one line behaves when it is too wide: cut with "…" (`nowrap`) or wrapped. */
  oneLine: 'nowrap' | 'wrap';
  /** How digits are drawn: `tabular` (CSS `font-variant-numeric: tabular-nums`, every digit as wide) or `proportional`. */
  numerals: 'proportional' | 'tabular';
}

/** The weights `look.weight` asks for, where a kind takes it. */
export const LOOK_WEIGHTS: Readonly<Record<LookWeight, number>> = { regular: 450, bold: 750 };

/** Line height of a text scaled to its box (statement, title, caption). Exported (was private). */
export const BOX_LINE_HEIGHT = 1.15;
/** The multiples of the font size the `lineHeight` keywords stand for. */
export const LINE_HEIGHTS: Readonly<Record<LineHeightKeyword, number>> = { none: 1, tight: 1.25, snug: 1.375, normal: 1.5, relaxed: 1.625, loose: 2 };
/** Whether `value` is one of the six keywords. */
export function isLineHeightKeyword(value: unknown): value is LineHeightKeyword {
  return typeof value === 'string' && Object.hasOwn(LINE_HEIGHTS, value);
}

export const TEXT_STYLES = {
  /** A `text` without `style`: centred, scaled to its box; may wrap. */
  statement: { size: 'box', weight: 650, hasLookWeight: true, letterSpacing: 0, lineHeight: BOX_LINE_HEIGHT, descenders: 0, inset: 0, oneLine: 'wrap', numerals: 'proportional' },
  /** `style: 'title'`: scaled to its box, one line cut with "…". */
  title: { size: 'box', weight: 700, hasLookWeight: true, letterSpacing: 0, lineHeight: BOX_LINE_HEIGHT, descenders: DESCENDERS, inset: 0, oneLine: 'nowrap', numerals: 'proportional' },
  /** `style: 'caption'`: as a title, lighter. */
  caption: { size: 'box', weight: 500, hasLookWeight: true, letterSpacing: 0, lineHeight: BOX_LINE_HEIGHT, descenders: DESCENDERS, inset: 0, oneLine: 'nowrap', numerals: 'proportional' },
  /** `style: 'body'`: running text at a fixed size. */
  body: { size: 30, weight: 400, hasLookWeight: false, letterSpacing: 0, lineHeight: 1.35, descenders: 0, inset: 0, oneLine: 'wrap', numerals: 'proportional' },
  /** A lane's title, in its top left corner. Line height: CSS `normal`, which the face does not set. */
  lane: { size: 40, weight: 650, hasLookWeight: false, letterSpacing: 0, lineHeight: 1.2, descenders: 0, inset: 36, oneLine: 'wrap', numerals: 'proportional' },
  /** The number of a stat at natural size; its type scales with the stat (`statFit`). Tabular digits, so a counting number does not move. */
  'stat-number': { size: 150, weight: 750, hasLookWeight: false, letterSpacing: 0, lineHeight: 1, descenders: 0, inset: 0, oneLine: 'nowrap', numerals: 'tabular' },
  /** The label under a stat's number, at natural size. */
  'stat-label': { size: 56, weight: 600, hasLookWeight: false, letterSpacing: 0, lineHeight: 1.15, descenders: 0, inset: 0, oneLine: 'nowrap', numerals: 'proportional' },
} as const satisfies Readonly<Record<TextKind, TextStyleRow>>;

/** Every `TextStyle`, so a new style must be added here (the record is exhaustive). */
const STYLE_KINDS: Readonly<Record<TextStyle, true>> = { title: true, caption: true, body: true };
const isStyleKind = (value: unknown): value is TextStyle => typeof value === 'string' && Object.hasOwn(STYLE_KINDS, value);

/** The kind of a text content: its `style`, else `statement`. Total: a style the validation would refuse (a model's `'heading'`, `''`) is a statement, so measuring it does not throw before validation reports it. */
export function textKindOf(content: Pick<Extract<SlotContent, { kind: 'text' }>, 'style'>): 'statement' | TextStyle {
  const style: unknown = content.style;
  return isStyleKind(style) ? style : 'statement';
}

/** The weight the stage asks for: `LOOK_WEIGHTS[look]` where the kind takes `look.weight` and one is given, else the row's. */
export function textWeight(kind: TextKind, look?: LookWeight): number {
  const row: TextStyleRow = TEXT_STYLES[kind];
  return row.hasLookWeight && look ? LOOK_WEIGHTS[look] : row.weight;
}

/** The line height a text of `kind` is drawn with: its keyword's multiple, else its row's (the legacy rule). Total: a value the validation refuses gives the row's. */
export function lineHeightOf(kind: TextKind, keyword?: LineHeightKeyword): number {
  return isLineHeightKeyword(keyword) ? LINE_HEIGHTS[keyword] : TEXT_STYLES[kind].lineHeight;
}

/** The keyword of a text content, or undefined (no keyword, an unknown value, or not a text). */
export function textLineHeight(content: SlotContent): LineHeightKeyword | undefined {
  return content.kind === 'text' && isLineHeightKeyword(content.lineHeight) ? content.lineHeight : undefined;
}

/** How much higher than its one-line box a two-line box is at the same font: exactly `TWO_LINE_BOX` with no keyword (or an unknown one), else `TWO_LINE_BOX × LINE_HEIGHTS[keyword] / BOX_LINE_HEIGHT`. */
export function twoLineBox(keyword?: LineHeightKeyword): number {
  return isLineHeightKeyword(keyword) ? (TWO_LINE_BOX * LINE_HEIGHTS[keyword]) / BOX_LINE_HEIGHT : TWO_LINE_BOX;
}

/** The box height a text without `lineHeight` would need for the letters this one has in a box `height` high: what the readable-size checks compare. */
export function readableHeight(content: SlotContent, height: number): number {
  const keyword = textLineHeight(content);
  return content.kind === 'text' && content.lines === 2 && keyword ? (height * TWO_LINE_BOX) / twoLineBox(keyword) : height;
}

/** The box height whose `readableHeight` is `readable`: the inverse of `readableHeight` (a floor on the letters, taken as a box). */
export function boxForReadable(content: SlotContent, readable: number): number {
  const keyword = textLineHeight(content);
  return content.kind === 'text' && content.lines === 2 && keyword ? (readable * twoLineBox(keyword)) / TWO_LINE_BOX : readable;
}
