import { describe, expect, it } from 'vitest';
import { mixColors, type Element, type ElementFrameState, type Project, type StateLook } from '@visual-flow/story-core';
import { colorAt, inLook, mixCss, paperLook, paperLookAt, type KindPaper } from '../paper-look';

const project = { theme: { palette: { positive: '#16a34a' } } } as unknown as Project;

describe('paperLook', () => {
  it('sets only what the look gives: corners, shadow, an edge in a tone, a fill at a strength', () => {
    expect(paperLook(project, undefined, '#2563eb')).toEqual({});
    expect(paperLook(project, { surface: 'flat' }, '#2563eb')).toEqual({});
    const style = paperLook(project, { corners: 0, shadow: 'none', border: { width: 6, tone: 'positive' }, fill: { strength: 0.25 } }, '#2563eb');
    expect(style).toMatchObject({ borderRadius: 0, boxShadow: 'none', border: '6px solid #16a34a', boxSizing: 'border-box', background: 'color-mix(in srgb, #2563eb 25%, transparent)' });
  });

  it('draws no edge for a width of 0', () => {
    expect(paperLook(project, { border: { width: 0 } }, '#2563eb').border).toBe('none');
  });
});

const PRIMARY = '#2563eb';
const ACCENT = '#f97316';
const NEUTRAL = '#64748b';
const themed = { theme: { palette: { primary: PRIMARY, accent: ACCENT, neutral: NEUTRAL } } } as unknown as Project;
const CARD: Element = { id: 'card', tone: 'primary', content: { kind: 'group' } };
const ACTIVE: StateLook = { variant: 'active', border: { width: 8, tone: 'accent' }, shadow: 'strong' };
type FrameLook = Pick<ElementFrameState, 'look' | 'lookMove'>;
/** A frame moving from `from` (null: its own look) into `to` (undefined: its own look), `share` of the way. */
const moving = (from: StateLook | null, to: StateLook | undefined, share: number): FrameLook => ({ ...(to ? { look: to } : {}), lookMove: { from, share } });
const KIND: KindPaper = { edge: { width: 3, color: '#ffffff' }, corners: 36, background: '#f8fafc' };
const BARE: KindPaper = { edge: null, corners: null, background: null };

describe('inLook (TT P5.3)', () => {
  const element: Element = { ...CARD, look: { surface: 'flat', weight: 'bold', lineWidth: 4, corners: 10, border: { width: 2 } } };

  it('lays the still look and its tone over the element', () => {
    const shown = inLook(element, { ...ACTIVE, tone: 'accent', fill: { strength: 0.5 } });
    expect(shown.tone).toBe('accent');
    expect(shown.look).toEqual({ surface: 'flat', weight: 'bold', lineWidth: 4, corners: 10, border: { width: 8, tone: 'accent' }, shadow: 'strong', fill: { strength: 0.5 } });
  });

  it('gives the same element without a still look', () => {
    expect(inLook(element, null)).toBe(element);
    expect(inLook(element, undefined)).toBe(element);
  });
});

describe('mixCss', () => {
  it('mixes two hex colours in sRGB', () => {
    expect(mixCss('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mixCss('#000000', '#ffffff', 0)).toBe('#000000');
    expect(mixCss('#000000', '#ffffff', 1)).toBe('#ffffff');
  });

  it('leaves any other colour to CSS', () => {
    expect(mixCss('red', '#ffffff', 0.5)).toBe('color-mix(in srgb, red 50%, #ffffff)');
  });
});

describe('colorAt', () => {
  it('is the element colour in the still look, mixed during a move', () => {
    expect(colorAt(themed, CARD, {}, 0)).toBe(PRIMARY);
    expect(colorAt(themed, CARD, { look: { variant: 'active', tone: 'accent' } }, 0)).toBe(ACCENT);
    expect(colorAt(themed, CARD, moving(null, { variant: 'active', tone: 'accent' }, 0.5), 0)).toBe(mixColors(PRIMARY, ACCENT, 0.5));
  });
});

describe('paperLookAt', () => {
  it('is paperLook of the laid-over look in a still', () => {
    expect(paperLookAt(themed, CARD, { look: ACTIVE }, 0, KIND)).toEqual(paperLook(themed, inLook(CARD, ACTIVE).look, PRIMARY));
    expect(paperLookAt(themed, CARD, {}, 0, KIND)).toEqual({});
  });

  it('sets nothing when neither end sets a field', () => {
    expect(paperLookAt(themed, CARD, moving(null, { variant: 'quiet', tone: 'accent' }, 0.5), 0, KIND)).toEqual({});
  });

  it('blends an edge both ends have', () => {
    const from: StateLook = { variant: 'thin', border: { width: 2, tone: 'primary' } };
    expect(paperLookAt(themed, CARD, moving(from, ACTIVE, 0.5), 0, KIND)).toMatchObject({ border: `5px solid ${mixColors(PRIMARY, ACCENT, 0.5)}`, boxSizing: 'border-box' });
  });

  it('blends an edge one end has from the kind edge, or from none in its colour', () => {
    expect(paperLookAt(themed, CARD, moving(null, ACTIVE, 0.5), 0, KIND).border).toBe(`5.5px solid ${mixColors('#ffffff', ACCENT, 0.5)}`);
    expect(paperLookAt(themed, CARD, moving(null, ACTIVE, 0.5), 0, BARE).border).toBe(`4px solid ${ACCENT}`);
  });

  it('blends a fill both ends have', () => {
    const from: StateLook = { variant: 'done', fill: { tone: 'neutral', strength: 0.2 } };
    const to: StateLook = { variant: 'active', fill: { tone: 'accent', strength: 0.6 } };
    expect(paperLookAt(themed, CARD, moving(from, to, 0.5), 0, KIND).background).toBe(`color-mix(in srgb, ${mixColors(NEUTRAL, ACCENT, 0.5)} 40%, transparent)`);
  });

  it('blends a fill one end has from the kind paper, or switches it half-way', () => {
    const done: StateLook = { variant: 'done', fill: { tone: 'neutral', strength: 0.4 } };
    expect(paperLookAt(themed, CARD, moving(null, done, 0.5), 0, KIND).background).toBe(`color-mix(in srgb, ${mixColors('#f8fafc', NEUTRAL, 0.5)} 70%, transparent)`);
    expect(paperLookAt(themed, CARD, moving(null, done, 0.4), 0, BARE).background).toBeUndefined();
    expect(paperLookAt(themed, CARD, moving(null, done, 0.6), 0, BARE).background).toBe(`color-mix(in srgb, ${NEUTRAL} 40%, transparent)`);
  });

  it('blends corners, or switches them half-way when the kind has none', () => {
    const round: StateLook = { variant: 'round', corners: 30 };
    expect(paperLookAt(themed, CARD, moving({ variant: 'square', corners: 10 }, round, 0.5), 0, KIND).borderRadius).toBe(20);
    expect(paperLookAt(themed, CARD, moving(null, round, 0.5), 0, KIND).borderRadius).toBe(33);
    expect(paperLookAt(themed, CARD, moving(null, round, 0.4), 0, BARE).borderRadius).toBeUndefined();
    expect(paperLookAt(themed, CARD, moving(null, round, 0.6), 0, BARE).borderRadius).toBe(30);
  });

  it('switches the shadow half-way', () => {
    const soft = paperLook(themed, { shadow: 'soft' }, PRIMARY).boxShadow;
    const strong = paperLook(themed, { shadow: 'strong' }, PRIMARY).boxShadow;
    const from: StateLook = { variant: 'calm', shadow: 'soft' };
    expect(paperLookAt(themed, CARD, moving(from, ACTIVE, 0.4), 0, KIND).boxShadow).toBe(soft);
    expect(paperLookAt(themed, CARD, moving(from, ACTIVE, 0.6), 0, KIND).boxShadow).toBe(strong);
    expect(paperLookAt(themed, CARD, moving(null, ACTIVE, 0.4), 0, KIND).boxShadow).toBeUndefined();
  });
});
