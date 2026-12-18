// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FONT_CATALOGUE, fontStack, measureStyle } from '@visual-flow/story-core';
import { createCanvasMeasurer, type TextWidthFn } from '../canvas-measurer';
import { TABULAR_PROBE_CHARS, TABULAR_PROBE_SIZE, domGlyphWidths, readTabularWidths, tabularFontKey, tabularTextWidth, tabularWeights } from '../tabular-widths';

/** Lora-like at 100 px: proportional digits 40 to 64 wide, every tabular digit 65, the space 26 → 60 under tabular-nums. */
const PROPORTIONAL: Record<string, number> = { '0': 64, '1': 41, '2': 53, '3': 56, '4': 55, '5': 54, '6': 58, '7': 47, '8': 57, '9': 58, ',': 25, ' ': 26 };
const TABULAR: Record<string, number> = { ...Object.fromEntries(Array.from('0123456789', (digit) => [digit, 65])), ',': 32.5, ' ': 60 };

/** Stubs the box of every span: its text drawn with tabular-nums (the table above at `TABULAR_PROBE_SIZE`; other characters 50). */
function stubSpanWidths(): void {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const width = Array.from(this.textContent ?? '').reduce((sum, char) => sum + (TABULAR[char] ?? 50), 0);
    return { width, height: TABULAR_PROBE_SIZE, x: 0, y: 0, top: 0, left: 0, right: width, bottom: TABULAR_PROBE_SIZE, toJSON: () => ({}) } as DOMRect;
  });
}

/** The canvas draws proportional glyphs at the style's size. */
const canvasWidth: TextWidthFn = (font, text) => {
  const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 0);
  return Array.from(text).reduce((sum, char) => sum + ((PROPORTIONAL[char] ?? 50) * size) / TABULAR_PROBE_SIZE, 0);
};

afterEach(() => vi.restoreAllMocks());

describe('tabularWeights', () => {
  it('lists the drawn weights of the tabular kinds', () => {
    expect(tabularWeights('inter')).toEqual([750]);
    expect(tabularWeights('lora')).toEqual([700]);
  });
});

describe('readTabularWidths', () => {
  it('reads every probe character once, in ems', () => {
    stubSpanWidths();
    const reads: number[] = [];
    const dom = domGlyphWidths();
    const table = readTabularWidths('lora', (probes) => {
      reads.push(probes.length);
      return dom?.(probes) ?? null;
    });
    expect(reads).toEqual([Array.from(TABULAR_PROBE_CHARS).length]);
    const row = table?.get(tabularFontKey({ font: 'lora', weight: 700 }));
    expect(row?.get('1')).toBeCloseTo(0.65, 9);
    expect(row?.get(' ')).toBeCloseTo(0.6, 9);
    expect(row?.get('$')).toBeCloseTo(0.5, 9);
    expect(row?.has('p')).toBe(false);
    expect(document.body.children).toHaveLength(0);
  });

  it('is null without a document, and where the page has no layout (every width 0)', () => {
    expect(readTabularWidths('inter', null)).toBeNull();
    expect(readTabularWidths('inter', domGlyphWidths())).toBeNull();
    expect(domGlyphWidths(null)).toBeNull();
  });

  it('sums the tabular glyphs, measures the runs between them, and is null for a font the table does not hold', () => {
    const table = new Map([[tabularFontKey({ font: 'inter', weight: 750 }), new Map([['1', 0.2]])]]);
    const at = { font: 'inter', weight: 750, size: 100 } as const;
    const runs: string[] = [];
    const run = (text: string): number => {
      runs.push(text);
      return text.length * 7;
    };
    expect(tabularTextWidth('1,11 px', at, table, run)).toBeCloseTo(3 * 20 + 7 + 21, 9);
    expect(runs).toEqual([',', ' px']);
    expect(tabularTextWidth('1', { ...at, weight: 400 }, table, run)).toBeNull();
    expect(tabularTextWidth('1', at, undefined, run)).toBeNull();
    expect(tabularFontKey({ font: 'inter', weight: 750 })).toBe(`750 ${fontStack(FONT_CATALOGUE.inter)}`);
  });
});

describe('the canvas measurer with the page widths', () => {
  const style = measureStyle('stat-number', 'lora', {}, { slack: 1 });

  it('measures a tabular digit wider than every proportional digit at its tabular width', () => {
    stubSpanWidths();
    const measurer = createCanvasMeasurer({ textWidth: canvasWidth, tabular: readTabularWidths('lora', domGlyphWidths()) });
    const drawn = (4 * 65 + 32.5) * (style.size / TABULAR_PROBE_SIZE);
    expect(measurer.wordsWidth('8,080', style)).toBeCloseTo(drawn, 6);
    const widestDigit = createCanvasMeasurer({ textWidth: canvasWidth }).wordsWidth('8,080', style);
    expect(widestDigit).toBeLessThan(drawn);
  });

  it('falls back to the widest proportional digit without a document', () => {
    const measurer = createCanvasMeasurer({ textWidth: canvasWidth, tabular: readTabularWidths('lora', domGlyphWidths(null)) });
    expect(measurer.wordsWidth('101', style)).toBeCloseTo((3 * 64 * style.size) / TABULAR_PROBE_SIZE, 6);
  });
});
