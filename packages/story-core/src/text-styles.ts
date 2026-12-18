/**
 * One table of the text kinds the player's stage draws: how each gets its font size, weight, line height and padding.
 * The renderer (`apps/story` `SlotFace.tsx`, `LabelGhost.tsx`) and the engine's checks read the same values, so the two
 * cannot drift apart. Pure data; imports types only. Text-and-fonts doc: `story/text-and-fonts.md`.
 */
import type { ElementLook, SlotContent, TextStyle } from './types';

/** A share of the box height: a statement's font (the player's rule). */
export const STATEMENT_FONT = 0.52;
/** The box of a text of two lines is this much higher than that of one line in the same font. */
export const TWO_LINE_BOX = 1.5;
/** Font size of a text in a box `height` high. */
export const textFont = (height: number, lines?: 2): number => (height * STATEMENT_FONT) / (lines === 2 ? TWO_LINE_BOX : 1);
/** Room for the tails of g, p and y, which the clipped box of a title would cut off. The same above keeps the line in the middle. In ems. */
export const DESCENDERS = 0.12;

export const TEXT_KINDS = ['statement', 'title', 'caption', 'body', 'lane'] as const;
export type TextKind = (typeof TEXT_KINDS)[number];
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
}

/** The weights `look.weight` asks for, where a kind takes it. */
export const LOOK_WEIGHTS: Readonly<Record<LookWeight, number>> = { regular: 450, bold: 750 };

/** Line height of a text scaled to its box (statement, title, caption). */
const BOX_LINE_HEIGHT = 1.15;

export const TEXT_STYLES = {
  /** A `text` without `style`: centred, scaled to its box; may wrap. */
  statement: { size: 'box', weight: 650, hasLookWeight: true, letterSpacing: 0, lineHeight: BOX_LINE_HEIGHT, descenders: 0, inset: 0, oneLine: 'wrap' },
  /** `style: 'title'`: scaled to its box, one line cut with "…". */
  title: { size: 'box', weight: 700, hasLookWeight: true, letterSpacing: 0, lineHeight: BOX_LINE_HEIGHT, descenders: DESCENDERS, inset: 0, oneLine: 'nowrap' },
  /** `style: 'caption'`: as a title, lighter. */
  caption: { size: 'box', weight: 500, hasLookWeight: true, letterSpacing: 0, lineHeight: BOX_LINE_HEIGHT, descenders: DESCENDERS, inset: 0, oneLine: 'nowrap' },
  /** `style: 'body'`: running text at a fixed size. */
  body: { size: 30, weight: 400, hasLookWeight: false, letterSpacing: 0, lineHeight: 1.35, descenders: 0, inset: 0, oneLine: 'wrap' },
  /** A lane's title, in its top left corner. Line height: CSS `normal`, which the face does not set. */
  lane: { size: 40, weight: 650, hasLookWeight: false, letterSpacing: 0, lineHeight: 1.2, descenders: 0, inset: 36, oneLine: 'wrap' },
} as const satisfies Readonly<Record<TextKind, TextStyleRow>>;

/** Every `TextStyle`, so a new style must be added here (the record is exhaustive). */
const STYLE_KINDS: Readonly<Record<TextStyle, true>> = { title: true, caption: true, body: true };
const isStyleKind = (value: unknown): value is TextStyle => typeof value === 'string' && Object.hasOwn(STYLE_KINDS, value);

/** The kind of a text content: its `style`, else `statement`. Total: a style the validation would refuse (a model's `'heading'`, `''`) is a statement, so measuring it does not throw before validation reports it. */
export function textKindOf(content: Pick<Extract<SlotContent, { kind: 'text' }>, 'style'>): Exclude<TextKind, 'lane'> {
  const style: unknown = content.style;
  return isStyleKind(style) ? style : 'statement';
}

/** The weight the stage asks for: `LOOK_WEIGHTS[look]` where the kind takes `look.weight` and one is given, else the row's. */
export function textWeight(kind: TextKind, look?: LookWeight): number {
  const row: TextStyleRow = TEXT_STYLES[kind];
  return row.hasLookWeight && look ? LOOK_WEIGHTS[look] : row.weight;
}
