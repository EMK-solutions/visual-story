import { describe, expect, it } from 'vitest';
import { STAGE_FONT_WEIGHTS } from '../fonts';
import { DESCENDERS, LOOK_WEIGHTS, STATEMENT_FONT, TEXT_KINDS, TEXT_STYLES, TWO_LINE_BOX, textFont, textKindOf, textWeight, type LookWeight, type TextKind } from '../text-styles';
import * as children from '../verbs/children';

describe('the constants of the text styles', () => {
  it('give the font of a box as before the move', () => {
    expect(textFont(66)).toBe(34.32);
    expect(textFont(165, 2)).toBe(57.199999999999996);
    expect(textFont(110)).toBe(110 * 0.52);
  });

  it('keep their values', () => {
    expect(STATEMENT_FONT).toBe(0.52);
    expect(TWO_LINE_BOX).toBe(1.5);
    expect(DESCENDERS).toBe(0.12);
    expect(LOOK_WEIGHTS).toEqual({ regular: 450, bold: 750 });
  });

  it('are re-exported by verbs/children as the same values', () => {
    expect(children.textFont).toBe(textFont);
    expect(children.STATEMENT_FONT).toBe(STATEMENT_FONT);
    expect(children.TWO_LINE_BOX).toBe(TWO_LINE_BOX);
  });
});

describe('TEXT_STYLES', () => {
  it('has one row per text kind', () => {
    expect([...TEXT_KINDS].sort()).toEqual(Object.keys(TEXT_STYLES).sort());
  });

  it.each([
    ['statement', { size: 'box', weight: 650, hasLookWeight: true, letterSpacing: 0, lineHeight: 1.15, descenders: 0, inset: 0, oneLine: 'wrap', numerals: 'proportional' }],
    ['title', { size: 'box', weight: 700, hasLookWeight: true, letterSpacing: 0, lineHeight: 1.15, descenders: 0.12, inset: 0, oneLine: 'nowrap', numerals: 'proportional' }],
    ['caption', { size: 'box', weight: 500, hasLookWeight: true, letterSpacing: 0, lineHeight: 1.15, descenders: 0.12, inset: 0, oneLine: 'nowrap', numerals: 'proportional' }],
    ['body', { size: 30, weight: 400, hasLookWeight: false, letterSpacing: 0, lineHeight: 1.35, descenders: 0, inset: 0, oneLine: 'wrap', numerals: 'proportional' }],
    ['lane', { size: 40, weight: 650, hasLookWeight: false, letterSpacing: 0, lineHeight: 1.2, descenders: 0, inset: 36, oneLine: 'wrap', numerals: 'proportional' }],
    ['stat-number', { size: 150, weight: 750, hasLookWeight: false, letterSpacing: 0, lineHeight: 1, descenders: 0, inset: 0, oneLine: 'nowrap', numerals: 'tabular' }],
    ['stat-label', { size: 56, weight: 600, hasLookWeight: false, letterSpacing: 0, lineHeight: 1.15, descenders: 0, inset: 0, oneLine: 'nowrap', numerals: 'proportional' }],
  ] as const)('draws %s as the stage does', (kind, row) => {
    expect(TEXT_STYLES[kind]).toEqual(row);
  });
});

describe('textWeight', () => {
  it.each([
    ['title', 700],
    ['caption', 500],
    ['statement', 650],
    ['body', 400],
    ['lane', 650],
  ] as const)('gives %s its own weight without a look', (kind, weight) => {
    expect(textWeight(kind)).toBe(weight);
  });

  it.each(['title', 'caption', 'statement'] as const)('lets the look set the weight of %s', (kind) => {
    expect(textWeight(kind, 'bold')).toBe(750);
    expect(textWeight(kind, 'regular')).toBe(450);
  });

  it('ignores the look of a body and a lane', () => {
    expect(textWeight('body', 'bold')).toBe(400);
    expect(textWeight('body', 'regular')).toBe(400);
    expect(textWeight('lane', 'bold')).toBe(650);
    expect(textWeight('lane', 'regular')).toBe(650);
  });

  it('only gives weights the stage loads', () => {
    const looks: (LookWeight | undefined)[] = [undefined, 'regular', 'bold'];
    const weights = TEXT_KINDS.flatMap((kind: TextKind) => looks.map((look) => textWeight(kind, look)));
    for (const weight of weights) expect(STAGE_FONT_WEIGHTS).toContain(weight);
  });
});

describe('textKindOf', () => {
  it('is the style of the text, else a statement', () => {
    expect(textKindOf({})).toBe('statement');
    expect(textKindOf({ style: 'title' })).toBe('title');
    expect(textKindOf({ style: 'caption' })).toBe('caption');
    expect(textKindOf({ style: 'body' })).toBe('body');
  });

  it('is a statement for a style the validation refuses, never undefined', () => {
    const unchecked = (style: unknown) => JSON.parse(JSON.stringify({ style })) as Parameters<typeof textKindOf>[0];
    expect(textKindOf(unchecked('heading'))).toBe('statement');
    expect(textKindOf(unchecked(''))).toBe('statement');
    expect(textKindOf(unchecked(3))).toBe('statement');
  });

  it('never returns a stat kind', () => {
    const unchecked = (style: unknown) => JSON.parse(JSON.stringify({ style })) as Parameters<typeof textKindOf>[0];
    expect(textKindOf(unchecked('stat-number'))).toBe('statement');
    expect(textKindOf(unchecked('stat-label'))).toBe('statement');
  });
});
