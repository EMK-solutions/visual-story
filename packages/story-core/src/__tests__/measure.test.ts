import { describe, expect, it } from 'vitest';
import { ESTIMATE_MEASURING, STATEMENT_PADDING, estimateMeasurer, measureStyle, measuredSize, measuredWidth, measuringFor, textWidth, wrapText, type MeasureStyle, type TextMeasurer } from '../measure';
import { perCharMeasurer } from './measurer-helpers';
import { textFont, twoLineBox, type TextKind } from '../text-styles';
import * as children from '../verbs/children';
import { textSize } from '../verbs/children';
import { lineEms } from '../verbs/letters';

const STRINGS: readonly string[] = [
  '',
  ' ',
  'a',
  'Revenue',
  'Quarterly review',
  'Q3 2026',
  'MMMM WWWW',
  'iiii llll',
  '+24%',
  '48,000 ÷ 52 weeks ≈',
  'Support requests answered over the year',
  'North Rhine-Westphalia',
  'Квартальный обзор',
  'Ελληνικά',
  'emoji 🚀 here',
  'tabs\tand  double  spaces',
  'The quick brown fox jumps over the lazy dog while the team reviews every number of the quarter, one line after the next',
  'Weekend cleanup',
  'Ground floor',
  'A title long enough for two lines',
  'Supercalifragilistic',
  'well-known fact',
  '3-4 weeks',
  'Net margin (EBITDA)',
  'iPhone 15 Pro Max',
  'ALL CAPITALS HERE',
  'x',
  'W',
  'Sales by country, 2025',
  'Q1: 12 · Q2: 18 · Q3: 24',
  'Café & bar',
  '100%',
  'Step 1 of 3',
  'Hello, world!',
  "Don't stop now",
  'one two three four five six',
  'Mixed CASE and 1234 digits',
  'a.b.c;d:e',
  'Warehouse',
  'Margin',
];
const HEIGHTS: readonly number[] = [1, 33.3, 55, 66, 80, 110, 140, 1000];
const BOX_KINDS: readonly TextKind[] = ['statement', 'title', 'caption'];
const KINDS: readonly TextKind[] = [...BOX_KINDS, 'body'];

const titleStyle = (box: number): MeasureStyle => measureStyle('title', 'inter', { box }, 'letters');
const bodyStyle = measureStyle('body', 'inter', {}, 'letters');
const byLength = (line: string): number => line.length;

describe('the estimate primitives', () => {
  it('give the numbers computed before the move', () => {
    expect(textWidth('Quarterly review', 110)).toBe(557);
    expect(textWidth('Revenue', 80)).toBe(196);
    expect(textWidth('', 110)).toBe(44);
    expect(textSize('Quarterly review', 110)).toEqual({ width: 557, height: 110 });
    expect(textSize('A title long enough for two lines', 110, 2)).toEqual({ width: 653, height: 165 });
    expect(textSize('MMMM WWWW', 1000)).toEqual({ width: 4673, height: 1000 });
    expect(textSize('Supercalifragilistic', 110, 2)).toEqual({ width: 685, height: 165 });
    expect(lineEms('Weekend cleanup')).toBe(8.629999999999999);
    expect(lineEms('Ground floor')).toBe(6.099999999999999);
    expect(textFont(66)).toBe(34.32);
    expect(textFont(165, 2)).toBe(57.199999999999996);
  });

  it('keeps textWidth reachable from the verbs', () => {
    expect(children.textWidth).toBe(textWidth);
  });
});

describe('the estimate measurer gives the old numbers exactly', () => {
  it('measures one line as textWidth does', () => {
    STRINGS.forEach((s) => HEIGHTS.forEach((h) => KINDS.forEach((kind) => expect(measuredWidth(ESTIMATE_MEASURING, s, kind, h)).toBe(textWidth(s, h)))));
  });

  it('sizes one or two lines as textSize does', () => {
    STRINGS.forEach((s) =>
      HEIGHTS.forEach((h) => KINDS.forEach((kind) => ([1, 2] as const).forEach((lines) => expect(measuredSize(ESTIMATE_MEASURING, s, kind, h, lines)).toEqual(textSize(s, h, lines))))),
    );
  });

  it('multiplies the letter table, the font and the slack in the old order', () => {
    STRINGS.forEach((s) =>
      HEIGHTS.forEach((h) =>
        BOX_KINDS.forEach((kind) =>
          [1, 0.94, 1.08].forEach((slack) => expect(estimateMeasurer.lineWidth(s, measureStyle(kind, 'inter', { box: h }, { slack }))).toBe(lineEms(s) * textFont(h) * slack)),
        ),
      ),
    );
  });

  it("measures a lane's title as the still checks did", () => {
    STRINGS.forEach((s) => expect(estimateMeasurer.lineWidth(s, measureStyle('lane', 'inter', {}, { slack: 1 })) * 1.5).toBe(lineEms(s) * 40 * 1.5));
  });

  it('ignores the font and the weight', () => {
    const fonts = [{ measurer: estimateMeasurer, font: 'lora' as const }, { measurer: estimateMeasurer, font: 'jetbrains-mono' as const }];
    STRINGS.forEach((s) =>
      HEIGHTS.forEach((h) =>
        KINDS.forEach((kind) =>
          fonts.forEach((measuring) => {
            expect(measuredWidth(measuring, s, kind, h, 'bold')).toBe(textWidth(s, h));
            expect(measuredSize(measuring, s, kind, h, 2, 'bold')).toEqual(textSize(s, h, 2));
          }),
        ),
      ),
    );
    STRINGS.forEach((s) =>
      HEIGHTS.forEach((h) =>
        BOX_KINDS.forEach((kind) =>
          fonts.forEach(({ font }) => expect(estimateMeasurer.lineWidth(s, measureStyle(kind, font, { box: h, look: 'bold' }, { slack: 1.08 }))).toBe(lineEms(s) * textFont(h) * 1.08)),
        ),
      ),
    );
  });
});

describe('measureStyle', () => {
  it('resolves a title in a box', () => {
    const style = measureStyle('title', 'inter', { box: 110 }, 'letters');
    expect(style.size).toBe(textFont(110));
    expect(style.size).toBeCloseTo(textFont(165, 2), 10);
    expect(style).toMatchObject({ kind: 'title', font: 'inter', weight: 700, lineHeight: 1.15, letterSpacing: 0, box: 110, estimate: 'letters' });
  });

  it('keeps the fixed size of a body and a lane', () => {
    expect(measureStyle('body', 'inter', { box: 110 }, 'glyphs')).toMatchObject({ size: 30, box: 110 });
    expect(measureStyle('body', 'inter', { box: 500 }, 'glyphs').size).toBe(30);
    expect(measureStyle('body', 'inter', {}, 'glyphs').box).toBe(30 * 1.35);
    expect(measureStyle('lane', 'inter', {}, { slack: 1 }).size).toBe(40);
  });

  it('draws the weight the font has', () => {
    expect(measureStyle('title', 'inter', { box: 110, look: 'bold' }, 'glyphs').weight).toBe(750);
    expect(measureStyle('title', 'lora', { box: 110, look: 'bold' }, 'glyphs').weight).toBe(700);
  });

  it('resolves the number of a stat at its fixed size, with tabular digits and no room', () => {
    const style = measureStyle('stat-number', 'inter', {}, { slack: 1.1 });
    expect(style).toMatchObject({ kind: 'stat-number', size: 150, box: 150, numerals: 'tabular', room: 0 });
    expect(measureStyle('stat-number', 'lora', {}, { slack: 1.1 }).weight).toBe(700);
  });

  it('copies proportional digits from the rows of the texts', () => {
    expect(measureStyle('title', 'inter', { box: 110 }, 'letters').numerals).toBe('proportional');
  });

  it('keeps the estimate rule and the font as given', () => {
    const style = measureStyle('caption', 'jetbrains-mono', { box: 80 }, { slack: 0.94 });
    expect(style.estimate).toEqual({ slack: 0.94 });
    expect(style.font).toBe('jetbrains-mono');
  });

  it('weighs a font outside the catalogue as Inter, and does not throw', () => {
    const unknown = JSON.parse('"Comic Sans"') as Parameters<typeof measureStyle>[1];
    const style = measureStyle('title', unknown, { box: 110, look: 'bold' }, 'glyphs');
    expect(style.font).toBe('inter');
    expect(style.weight).toBe(measureStyle('title', 'inter', { box: 110, look: 'bold' }, 'glyphs').weight);
    expect(estimateMeasurer.lineWidth('Quarterly review', style)).toBe(textWidth('Quarterly review', 110));
  });
});

describe('measureStyle room', () => {
  it('is the estimate padding under glyphs and letters, 0 under slack', () => {
    expect(measureStyle('title', 'inter', { box: 110 }, 'glyphs').room).toBe(STATEMENT_PADDING * 110);
    expect(measureStyle('title', 'inter', { box: 110 }, 'letters').room).toBe(STATEMENT_PADDING * 110);
    expect(measureStyle('title', 'inter', { box: 110 }, { slack: 1 }).room).toBe(0);
    expect(measureStyle('title', 'inter', { box: 110 }, { slack: 1.08, font: 'box' }).room).toBe(0);
    expect(measureStyle('body', 'inter', {}, 'glyphs').room).toBe(STATEMENT_PADDING * (30 * 1.35));
    expect(measureStyle('lane', 'inter', {}, { slack: 1 }).room).toBe(0);
  });

  it('is ignored by the estimate', () => {
    const rules = ['glyphs', 'letters', { slack: 1 }] as const;
    rules.forEach((rule) =>
      [55, 110].forEach((h) =>
        STRINGS.forEach((s) => {
          const style = measureStyle('title', 'inter', { box: h }, rule);
          expect(estimateMeasurer.lineWidth(s, { ...style, room: 999 })).toBe(estimateMeasurer.lineWidth(s, style));
        }),
      ),
    );
  });
});

describe('the estimate rule { fixed }', () => {
  it('gives the fixed width for any text', () => {
    STRINGS.forEach((s) => expect(estimateMeasurer.lineWidth(s, measureStyle('title', 'inter', { box: 64 }, { fixed: 560 }))).toBe(560));
  });

  it('has the room of a statement for a real measurer', () => {
    expect(measureStyle('title', 'inter', { box: 64 }, { fixed: 560 }).room).toBe(STATEMENT_PADDING * 64);
  });

  it('keeps the fixed width over two lines', () => {
    expect(measuredSize(ESTIMATE_MEASURING, 'a b c d', 'title', 64, 2, undefined, { fixed: 560 })).toEqual({ width: 560, height: 96 });
  });
});

describe('measuringFor', () => {
  it("takes the project's font, Inter when there is none or it is unknown", () => {
    expect(measuringFor(undefined)).toEqual({ measurer: estimateMeasurer, font: 'inter' });
    expect(measuringFor({ palette: {}, font: 'lora' }).font).toBe('lora');
    expect(measuringFor({ palette: {}, font: 'Comic Sans' }).font).toBe('inter');
  });

  it('keeps a measurer passed in', () => {
    const other: TextMeasurer = { ...estimateMeasurer, id: 'other' };
    expect(measuringFor(undefined, other).measurer).toBe(other);
  });

  it('has the estimate in Inter as the default', () => {
    expect(ESTIMATE_MEASURING).toEqual({ measurer: estimateMeasurer, font: 'inter' });
    expect(estimateMeasurer.id).toBe('estimate');
  });

  it('cannot be changed by a caller', () => {
    expect(Object.isFrozen(ESTIMATE_MEASURING)).toBe(true);
    expect(Object.isFrozen(estimateMeasurer)).toBe(true);
  });
});

describe('wrapText', () => {
  it('breaks greedily after spaces', () => {
    expect(wrapText('aa bb cc', bodyStyle, 5, byLength)).toEqual({ lines: ['aa bb', 'cc'], width: 5, height: 2 * 30 * 1.35, overflows: false });
  });

  it('breaks after a hyphen between two letters, not between digits', () => {
    expect(wrapText('well-known fact', bodyStyle, 5, byLength).lines).toEqual(['well-', 'known', 'fact']);
    expect(wrapText('3-4 5-6', bodyStyle, 3, byLength).lines).toEqual(['3-4', '5-6']);
  });

  it('overflows with a word wider than the line', () => {
    expect(wrapText('abcdefgh', bodyStyle, 3, byLength)).toMatchObject({ lines: ['abcdefgh'], overflows: true });
  });

  it('cuts lines past maxLines', () => {
    expect(wrapText('aa bb cc', bodyStyle, 5, byLength, 1)).toMatchObject({ lines: ['aa bb'], overflows: true });
    expect(wrapText('aa bb cc', bodyStyle, 5, byLength, 0)).toMatchObject({ lines: ['aa bb'], overflows: true });
  });

  it('collapses white space', () => {
    expect(wrapText('  aa \n bb  ', bodyStyle, 10, byLength).lines).toEqual(['aa bb']);
  });

  it('gives nothing for empty text', () => {
    const none = { lines: [], width: 0, height: 0, overflows: false };
    expect(wrapText('', bodyStyle, 10, byLength)).toEqual(none);
    expect(wrapText('   ', bodyStyle, 10, byLength)).toEqual(none);
  });

  it('puts each token on its own line at width 0', () => {
    expect(wrapText('aa bb cc', bodyStyle, 0, byLength)).toMatchObject({ lines: ['aa', 'bb', 'cc'], overflows: true });
  });

  it('wraps with the estimate within the width', () => {
    const style = titleStyle(110);
    const wrapped = estimateMeasurer.wrap('Quarterly review results', style, 600);
    const widths = wrapped.lines.map((line) => estimateMeasurer.lineWidth(line, style));
    expect(wrapped.lines.length).toBeGreaterThan(1);
    widths.forEach((width) => expect(width).toBeLessThanOrEqual(600));
    expect(wrapped.width).toBe(Math.max(...widths));
  });
});

describe('the wrap contract (TM P6.0)', () => {
  const TEXT = 'ab cd';
  const perChar = perCharMeasurer(0.5);

  it('gives the estimate its own lineWidth as the widest line', () => {
    const style = measureStyle('title', 'inter', { box: 100 }, { slack: 1 });
    expect(estimateMeasurer.wrap(TEXT, style, 1000).width).toBe(estimateMeasurer.lineWidth(TEXT, style));
  });

  it('gives a real measurer the words alone as the widest line, without room', () => {
    const style = measureStyle('title', 'inter', { box: 100 }, { fixed: 560 });
    expect(style.size).toBe(52);
    expect(style.room).toBe(40);
    expect(perChar.lineWidth(TEXT, style)).toBe(170);
    expect(perChar.wrap(TEXT, style, 1000).width).toBe(130);
  });

  it('gives both measurers the same lines and height under { slack: 1 }', () => {
    const style = measureStyle('title', 'inter', { box: 100 }, { slack: 1 });
    const estimate = estimateMeasurer.wrap(TEXT, style, 1000);
    const real = perChar.wrap(TEXT, style, 1000);
    expect(estimate.lines).toEqual(['ab cd']);
    expect(real.lines).toEqual(estimate.lines);
    expect(real.height).toBe(estimate.height);
    expect(real.height).toBeCloseTo(1 * 52 * 1.15, 9);
  });
});

describe('measureStyle and measuredSize with a line height (TT P2.2)', () => {
  it('a body keeps its size and box, the style carries the line height', () => {
    expect(measureStyle('body', 'inter', { lineHeight: 'loose' }, { slack: 1 })).toMatchObject({ lineHeight: 2, size: 30, box: 40.5 });
  });

  it('a title keeps size, box and room, and takes the line height', () => {
    const plain = measureStyle('title', 'inter', { box: 80 }, 'letters');
    const loose = measureStyle('title', 'inter', { box: 80, lineHeight: 'tight' }, 'letters');
    expect(loose.size).toBeCloseTo(41.6, 9);
    expect(loose.box).toBe(80);
    expect(loose.room).toBeCloseTo(32, 9);
    expect(loose.lineHeight).toBe(1.25);
    expect([loose.size, loose.box, loose.room]).toEqual([plain.size, plain.box, plain.room]);
    expect(estimateMeasurer.lineWidth('Some words', loose)).toBe(estimateMeasurer.lineWidth('Some words', plain));
  });

  it('the estimate wraps to lines x size x line height', () => {
    const style = measureStyle('body', 'inter', { lineHeight: 'loose' }, { slack: 1 });
    const wrapped = estimateMeasurer.wrap('word '.repeat(40).trim(), style, 300);
    expect(wrapped.height).toBe(wrapped.lines.length * 30 * 2);
  });

  it('measuredSize: same width, taller box for two lines', () => {
    const text = 'Nine days of hiring';
    const plain = measuredSize(ESTIMATE_MEASURING, text, 'title', 80, 2);
    const loose = measuredSize(ESTIMATE_MEASURING, text, 'title', 80, 2, undefined, undefined, 'loose');
    expect(loose.width).toBe(plain.width);
    expect(loose.height).toBeCloseTo(80 * twoLineBox('loose'), 9);
    expect(plain.height).toBe(120);
  });
});
