import type { CSSProperties } from 'react';
import { mixColors, type Element, type ElementFrameState, type ElementLook, type Project, type StateLook, type ToneRole } from '@visual-flow/story-core';
import { elementColor, toneColor } from './theme';

/** Shadows of `look.shadow`. */
const SHADOWS: Record<NonNullable<ElementLook['shadow']>, string> = {
  none: 'none',
  soft: '0 4px 12px rgba(0, 0, 0, 0.16), 0 18px 40px rgba(0, 0, 0, 0.22)',
  strong: '0 6px 16px rgba(0, 0, 0, 0.3), 0 32px 80px rgba(0, 0, 0, 0.45)',
};

/**
 * What an element's own look changes on its paper (corners, shadow, edge, colour), over what its
 * kind and surface give. Only the fields the look sets; an empty object when it sets none.
 */
export function paperLook(project: Project, look: ElementLook | undefined, color: string): CSSProperties {
  if (!look) return {};
  const tint = (tone: ToneRole | undefined): string => (tone ? toneColor(project, tone) : color);
  const style: CSSProperties = {};
  if (look.corners !== undefined) style.borderRadius = look.corners;
  if (look.shadow) style.boxShadow = SHADOWS[look.shadow];
  if (look.border) {
    style.border = look.border.width > 0 ? `${look.border.width}px solid ${tint(look.border.tone)}` : 'none';
    style.boxSizing = 'border-box';
  }
  if (look.fill) {
    const share = Math.round((look.fill.strength ?? 1) * 100);
    style.background = `color-mix(in srgb, ${tint(look.fill.tone)} ${share}%, transparent)`;
  }
  return style;
}

/** The element as a still draws it (TT P5): its tone and its look with the still's look laid over them; the same element for null or undefined. Fields the still's look leaves out (and `surface`, `weight`, `lineWidth`) stay the element's. */
export function inLook(element: Element, look: StateLook | null | undefined): Element {
  if (!look) return element;
  const { variant: _variant, tone, ...fields } = look;
  return { ...element, ...(tone === undefined ? {} : { tone }), look: { ...element.look, ...fields } };
}

const HEX = /^#[0-9a-f]{6}$/i;

/** A colour part-way from one to another, `share` 0 is `from`: two `#rrggbb` colours mixed in sRGB (`mixColors`), anything else as CSS `color-mix(in srgb, <from> <(1 - share) × 100, rounded>%, <to>)`. */
export function mixCss(from: string, to: string, share: number): string {
  if (HEX.test(from) && HEX.test(to)) return mixColors(from, to, share);
  return `color-mix(in srgb, ${from} ${Math.round((1 - share) * 100)}%, ${to})`;
}

type FrameLook = Pick<ElementFrameState, 'look' | 'lookMove'>;

/** The colour of an element at one instant: `elementColor` in the frame's look, mixed (`mixCss`) with its colour in the look being left during a move. */
export function colorAt(project: Project, element: Element, frame: FrameLook, index: number): string {
  const color = elementColor(project, inLook(element, frame.look), index);
  if (!frame.lookMove) return color;
  return mixCss(elementColor(project, inLook(element, frame.lookMove.from), index), color, frame.lookMove.share);
}

/** What an element's kind draws on its paper without a look: what a move blends from or to at an end whose look sets no edge, corners or fill. */
export interface KindPaper {
  /** Its own edge (a group's, an outline's); null for none. */
  edge: { width: number; color: string } | null;
  /** Its corner radius; null when it is no number (a circle's `50%`). */
  corners: number | null;
  /** Its paper as one CSS colour; null when it is not one colour (the raised paper's gradient). */
  background: string | null;
}

/** One end of a move between looks: the element in that look and its colour. */
interface LookEnd {
  look: ElementLook;
  color: string;
}

const between = (a: number, b: number, share: number): number => a + (b - a) * share;
const edgeStyle = (width: number, color: string): CSSProperties => ({ border: width > 0 ? `${width}px solid ${color}` : 'none', boxSizing: 'border-box' });
const fillStyle = (color: string, strength: number): CSSProperties => ({ background: `color-mix(in srgb, ${color} ${Math.round(strength * 100)}%, transparent)` });

/** A field only one end sets: that end's style on its half of the move (`A` before 0.5, `B` from 0.5), nothing on the other. */
const onItsHalf = (isA: boolean, share: number, style: CSSProperties): CSSProperties => ((isA ? share < 0.5 : share >= 0.5) ? style : {});

function blendedCorners(a: ElementLook, b: ElementLook, share: number, kind: KindPaper): CSSProperties {
  if (a.corners === undefined && b.corners === undefined) return {};
  const from = a.corners ?? kind.corners;
  const to = b.corners ?? kind.corners;
  if (from !== null && to !== null) return { borderRadius: between(from, to, share) };
  return onItsHalf(a.corners !== undefined, share, { borderRadius: a.corners ?? b.corners });
}

function blendedShadow(a: ElementLook, b: ElementLook, share: number): CSSProperties {
  if (a.shadow === undefined && b.shadow === undefined) return {};
  if (a.shadow !== undefined && b.shadow !== undefined) return { boxShadow: SHADOWS[share < 0.5 ? a.shadow : b.shadow] };
  const shadow = a.shadow ?? b.shadow;
  return shadow === undefined ? {} : onItsHalf(a.shadow !== undefined, share, { boxShadow: SHADOWS[shadow] });
}

function blendedBorder(project: Project, a: LookEnd, b: LookEnd, share: number, kind: KindPaper): CSSProperties {
  const edgeOf = (end: LookEnd): { width: number; color: string } | null =>
    end.look.border ? { width: end.look.border.width, color: end.look.border.tone ? toneColor(project, end.look.border.tone) : end.color } : null;
  const from = edgeOf(a);
  const to = edgeOf(b);
  if (from === null && to === null) return {};
  const setting = from ?? to;
  const other = kind.edge ?? { width: 0, color: setting?.color ?? '' };
  const start = from ?? other;
  const end = to ?? other;
  return edgeStyle(between(start.width, end.width, share), mixCss(start.color, end.color, share));
}

function blendedFill(project: Project, a: LookEnd, b: LookEnd, share: number, kind: KindPaper): CSSProperties {
  const fillOf = (end: LookEnd): { color: string; strength: number } | null =>
    end.look.fill ? { color: end.look.fill.tone ? toneColor(project, end.look.fill.tone) : end.color, strength: end.look.fill.strength ?? 1 } : null;
  const from = fillOf(a);
  const to = fillOf(b);
  if (from === null && to === null) return {};
  if (from === null || to === null) {
    const setting = (from ?? to) as { color: string; strength: number };
    if (kind.background === null) return onItsHalf(from !== null, share, fillStyle(setting.color, setting.strength));
    const plain = { color: kind.background, strength: 1 };
    const start = from ?? plain;
    const end = to ?? plain;
    return fillStyle(mixCss(start.color, end.color, share), between(start.strength, end.strength, share));
  }
  return fillStyle(mixCss(from.color, to.color, share), between(from.strength, to.strength, share));
}

/**
 * What the look changes on an element's paper at one instant (TT P5). In a still: `paperLook` of `inLook(element, frame.look)`.
 * During a move between two looks: edge widths, fill strengths and corners in between, colours mixed, a shadow switched half-way.
 * Only the fields a look at either end sets; `{}` when neither sets any.
 */
export function paperLookAt(project: Project, element: Element, frame: FrameLook, index: number, kind: KindPaper): CSSProperties {
  const shown = inLook(element, frame.look);
  if (!frame.lookMove) return paperLook(project, shown.look, elementColor(project, shown, index));
  const left = inLook(element, frame.lookMove.from);
  const a: LookEnd = { look: left.look ?? {}, color: elementColor(project, left, index) };
  const b: LookEnd = { look: shown.look ?? {}, color: elementColor(project, shown, index) };
  const { share } = frame.lookMove;
  return {
    ...blendedCorners(a.look, b.look, share, kind),
    ...blendedShadow(a.look, b.look, share),
    ...blendedBorder(project, a, b, share, kind),
    ...blendedFill(project, a, b, share, kind),
  };
}
