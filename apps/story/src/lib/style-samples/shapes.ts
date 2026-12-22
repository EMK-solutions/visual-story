import type { ColourTone, DrawingAttrs, DrawingGradient, DrawingNode, Element, ElementState } from '@visual-flow/story-core';

/** Short makers, so that a sample picture reads as a list of shapes. Fills and strokes are `tone:<role>` or `url(#<gradient>)`, never hex. */

const FRAME = { width: 1920, height: 1080 } as const;

/** A visible box in design pixels of the 1920 × 1080 frame. */
export const at = (x: number, y: number, width: number, height: number): ElementState => ({ x, y, width, height, opacity: 1 });

export const rect = (x: number, y: number, width: number, height: number, fill: string, attrs: DrawingAttrs = {}): DrawingNode => ({
  tag: 'rect',
  attrs: { x, y, width, height, fill, ...attrs },
});

export const circle = (cx: number, cy: number, r: number, fill: string, attrs: DrawingAttrs = {}): DrawingNode => ({ tag: 'circle', attrs: { cx, cy, r, fill, ...attrs } });

export const path = (d: string, fill: string, attrs: DrawingAttrs = {}): DrawingNode => ({ tag: 'path', attrs: { d, fill, ...attrs } });

/** A path with a stroke and no fill, round caps and joins. */
export const line = (d: string, stroke: string, strokeWidth: number, attrs: DrawingAttrs = {}): DrawingNode => ({
  tag: 'path',
  attrs: { d, fill: 'none', stroke, strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round', ...attrs },
});

/** One tone from one opacity to another, top to bottom. */
export function fade(id: string, tone: ColourTone, from: number, to: number): DrawingGradient {
  const color = `tone:${tone}`;
  return {
    id,
    kind: 'linear',
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 1,
    stops: [
      { offset: 0, color, opacity: from },
      { offset: 1, color, opacity: to },
    ],
  };
}

export interface DrawingOptions {
  width?: number;
  height?: number;
  gradients?: DrawingGradient[];
}

/** A drawing in its own units, the whole frame unless told otherwise. */
export function drawing(id: string, parts: DrawingNode[], { width = FRAME.width, height = FRAME.height, gradients }: DrawingOptions = {}): Element {
  return { id, content: { kind: 'drawing', width, height, parts, ...(gradients ? { gradients } : {}) } };
}

export interface WordsOptions {
  align?: 'left' | 'center' | 'right';
  lines?: 2;
  /** `dark`: words on the light card. Omitted: the player picks the ink for the stage. */
  tone?: 'dark';
  /** Words in a colour with a meaning, on the stage only. */
  colour?: ColourTone;
  isBold?: true;
}

export const words = (id: string, text: string, style: 'title' | 'caption', { colour, isBold, ...options }: WordsOptions = {}): Element => ({
  id,
  ...(colour ? { tone: colour } : {}),
  ...(isBold ? { look: { weight: 'bold' as const } } : {}),
  content: { kind: 'text', text, style, ...options },
});

/** The letters of one line are this share of its box's height. */
const LETTER_SHARE = 0.52;
const TWO_LINES = 1.5;

/** The box of words by the size of their letters: `x` and `y` are its left top corner. */
export const lettersAt = (size: number, x: number, y: number, width: number, lines: 1 | 2 = 1): ElementState =>
  at(x, y, width, Math.round((size / LETTER_SHARE) * (lines === 2 ? TWO_LINES : 1)));

/** Words on a coloured label; the player picks a light or dark ink. */
export const label = (id: string, text: string, tone: ColourTone): Element => ({ id, tone, content: { kind: 'chip', text, sizedBy: 'box' } });

/** An arc of a circle, clockwise from the top; `share` of the whole turn, less than 1. */
export function arc(cx: number, cy: number, r: number, share: number): string {
  const end = [cx + r * Math.sin(share * 2 * Math.PI), cy - r * Math.cos(share * 2 * Math.PI)].map((value) => value.toFixed(1)).join(' ');
  return `M${cx} ${cy - r} A${r} ${r} 0 ${share > 0.5 ? 1 : 0} 1 ${end}`;
}

/** A whole ring: a circle with a stroke and no fill. */
export const ring = (cx: number, cy: number, r: number, stroke: string, strokeWidth: number, attrs: DrawingAttrs = {}): DrawingNode => circle(cx, cy, r, 'none', { stroke, strokeWidth, ...attrs });
