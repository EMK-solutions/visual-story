import { z } from 'zod';
import type { DrawingTone } from './theme';

/**
 * A picture a model draws itself (ADR-007): a tree of SVG nodes as JSON, never markup.
 * Only the tags and attributes below exist; anything else makes the project invalid.
 * The face draws it with React elements, never as HTML.
 */
export const DRAWING_TAGS = ['g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text'] as const;
export type DrawingTag = (typeof DRAWING_TAGS)[number];

/** Most nodes in one drawing, and how deep groups may nest. */
export const DRAWING_LIMITS = { nodes: 400, depth: 6, pathLength: 20000, text: 200, gradients: 12 } as const;

export interface DrawingNode {
  tag: DrawingTag;
  attrs?: DrawingAttrs;
  /** Children of a `g`. */
  children?: DrawingNode[];
  /** The words of a `text`. */
  text?: string;
}

export interface DrawingAttrs {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rx?: number;
  ry?: number;
  cx?: number;
  cy?: number;
  r?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  d?: string;
  points?: string;
  /** A colour: `#rgb`, `#rrggbb`, `#rrggbbaa`, `none`, `tone:<role>` (a colour of the theme) or `url(#<gradient id>)`. */
  fill?: string;
  stroke?: string;
  opacity?: number;
  fillOpacity?: number;
  strokeOpacity?: number;
  strokeWidth?: number;
  strokeLinecap?: 'butt' | 'round' | 'square';
  strokeLinejoin?: 'miter' | 'round' | 'bevel';
  strokeDasharray?: string;
  transform?: string;
  fontSize?: number;
  fontWeight?: number;
  textAnchor?: 'start' | 'middle' | 'end';
}

export interface DrawingGradientStop {
  /** 0 to 1 along the gradient. */
  offset: number;
  color: string;
  opacity?: number;
}

export interface DrawingGradient {
  id: string;
  kind: 'linear' | 'radial';
  /** Direction of a linear gradient in 0–1 of the shape's box. Omitted: top to bottom. */
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  stops: DrawingGradientStop[];
}

export interface DrawingContent {
  kind: 'drawing';
  /** The drawing's own units: it is drawn in `0 0 width height` and scaled into its box, keeping its shape. */
  width: number;
  height: number;
  parts: DrawingNode[];
  gradients?: DrawingGradient[];
}

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const TONE = /^tone:(primary|accent|neutral|ink|surface|positive|warning|negative|light|dark|stage)$/;
const URL_REF = /^url\(#([a-z][a-z0-9-]{0,31})\)$/i;
const PATH_DATA = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,\s+-]*$/;
const POINTS = /^[0-9eE.,\s+-]*$/;
const DASHES = /^[0-9.,\s]*$/;
const TRANSFORM = /^(\s*(translate|scale|rotate|matrix|skewX|skewY)\([0-9eE.,\s+-]*\)\s*)*$/;

const finite = z.number().finite();
const colour = z.string().refine((value) => value === 'none' || HEX.test(value) || TONE.test(value) || URL_REF.test(value), 'a colour is #hex, none, tone:<role> or url(#<gradient>)');
const share = z.number().min(0).max(1);

const attrs = z
  .object({
    x: finite,
    y: finite,
    width: z.number().min(0),
    height: z.number().min(0),
    rx: z.number().min(0),
    ry: z.number().min(0),
    cx: finite,
    cy: finite,
    r: z.number().min(0),
    x1: finite,
    y1: finite,
    x2: finite,
    y2: finite,
    d: z.string().max(DRAWING_LIMITS.pathLength).regex(PATH_DATA, 'path data has only commands and numbers'),
    points: z.string().max(DRAWING_LIMITS.pathLength).regex(POINTS, 'points are numbers'),
    fill: colour,
    stroke: colour,
    opacity: share,
    fillOpacity: share,
    strokeOpacity: share,
    strokeWidth: z.number().min(0).max(400),
    strokeLinecap: z.enum(['butt', 'round', 'square']),
    strokeLinejoin: z.enum(['miter', 'round', 'bevel']),
    strokeDasharray: z.string().max(100).regex(DASHES, 'dashes are numbers'),
    transform: z.string().max(300).regex(TRANSFORM, 'transform is translate, scale, rotate, matrix or skew'),
    fontSize: z.number().min(1).max(2000),
    fontWeight: z.number().int().min(100).max(900),
    textAnchor: z.enum(['start', 'middle', 'end']),
  })
  .partial()
  .strict();

const node: z.ZodType<DrawingNode> = z.lazy(() =>
  z
    .object({
      tag: z.enum(DRAWING_TAGS),
      attrs: attrs.optional(),
      children: z.array(node).optional(),
      text: z.string().max(DRAWING_LIMITS.text).optional(),
    })
    .strict()
    .refine((part) => part.children === undefined || part.tag === 'g', 'only a g has children')
    .refine((part) => part.text === undefined || part.tag === 'text', 'only a text has words'),
);

const gradient = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9-]{0,31}$/i, 'a gradient id is a short name'),
    kind: z.enum(['linear', 'radial']),
    x1: share.optional(),
    y1: share.optional(),
    x2: share.optional(),
    y2: share.optional(),
    stops: z
      .array(z.object({ offset: share, color: z.string().refine((value) => HEX.test(value) || TONE.test(value), 'a stop colour is #hex or tone:<role>'), opacity: share.optional() }).strict())
      .min(2)
      .max(8),
  })
  .strict();

/** The drawing as it is stored in a project, with its limits and references checked. */
export const drawingContentSchema = z
  .object({
    kind: z.literal('drawing'),
    width: z.number().positive().max(10000),
    height: z.number().positive().max(10000),
    parts: z.array(node).min(1),
    gradients: z.array(gradient).max(DRAWING_LIMITS.gradients).optional(),
  })
  .strict()
  .superRefine((content, context) => {
    for (const issue of drawingIssues(content as DrawingContent)) context.addIssue({ code: 'custom', message: issue });
  });

/** Faults a schema can't see: size of the tree, and links to gradients that don't exist. */
export function drawingIssues(content: DrawingContent): string[] {
  const issues: string[] = [];
  const gradients = new Set((content.gradients ?? []).map((item) => item.id));
  let count = 0;
  const visit = (part: DrawingNode, depth: number): void => {
    count += 1;
    if (depth > DRAWING_LIMITS.depth) issues.push(`groups nest deeper than ${DRAWING_LIMITS.depth}`);
    for (const value of [part.attrs?.fill, part.attrs?.stroke]) {
      const link = value ? URL_REF.exec(value)?.[1] : undefined;
      if (link && !gradients.has(link)) issues.push(`url(#${link}) names no gradient of this drawing`);
    }
    for (const child of part.children ?? []) visit(child, depth + 1);
  };
  for (const part of content.parts) visit(part, 1);
  if (count > DRAWING_LIMITS.nodes) issues.push(`a drawing has at most ${DRAWING_LIMITS.nodes} parts; this one has ${count}`);
  return [...new Set(issues)];
}

/**
 * How far each top-level part has come in when the drawing's `draw` is at `draw`:
 * the parts come in one after another, each over its own share.
 */
export function drawingReveal(partCount: number, draw: number): number[] {
  return Array.from({ length: partCount }, (_, index) => Math.min(1, Math.max(0, draw * partCount - index)));
}

/** A gradient link with the drawing's element id in front, so two drawings on one stage never share an id. */
export function scopedGradientId(elementId: string, gradientId: string): string {
  return `${elementId.replace(/[^a-z0-9-]/gi, '-')}--${gradientId}`;
}

/** Whether a colour links to a gradient, and to which. */
export function gradientLink(value: string): string | null {
  return URL_REF.exec(value)?.[1] ?? null;
}

/** The tone of a `tone:<role>` colour. */
export function toneOfColour(value: string): DrawingTone | null {
  return (TONE.exec(value)?.[1] as DrawingTone | undefined) ?? null;
}
