import { afterEach, describe, expect, it, vi } from 'vitest';
import { FONT_CATALOGUE, fontStack, measureStyle, textFont, textWidth, type MeasureStyle } from '@visual-flow/story-core';
import { tabularFontKey, type TabularWidths } from '../tabular-widths';
import { browserTextWidth, canvasBackend, canvasFont, collapseSpaces, contextTextWidth, createCanvasMeasurer, type TextWidthFn } from '../canvas-measurer';

const PADDING = 0.4;

function fakeWidth(perChar?: number): { fn: TextWidthFn; calls: Array<[string, string]> } {
  const calls: Array<[string, string]> = [];
  const fn: TextWidthFn = (font, text) => {
    calls.push([font, text]);
    const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 0);
    return text.length * (perChar ?? size / 2);
  };
  return { fn, calls };
}

const title = (box = 110, rule: Parameters<typeof measureStyle>[3] = 'glyphs'): MeasureStyle => measureStyle('title', 'inter', { box }, rule);

afterEach(() => vi.unstubAllGlobals());

describe('canvasFont', () => {
  it('writes the CSS font of a style', () => {
    expect(canvasFont(measureStyle('body', 'inter', {}, { slack: 1 }))).toBe(
      "400 30px 'Inter Variable', ui-sans-serif, system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
    );
    expect(canvasFont(title())).toBe(`700 ${textFont(110)}px ${fontStack(FONT_CATALOGUE.inter)}`);
    const lora = canvasFont(measureStyle('title', 'lora', { box: 110, look: 'bold' }, 'glyphs'));
    expect(lora.startsWith('700 ')).toBe(true);
    expect(lora).toContain("'Lora Variable'");
    expect(lora).toContain('Georgia');
  });

  it('draws a font outside the catalogue as Inter', () => {
    const style = { ...title(), font: JSON.parse('"Comic Sans"') as MeasureStyle['font'] };
    expect(canvasFont(style)).toContain("'Inter Variable'");
  });
});

describe('collapseSpaces', () => {
  it('collapses as CSS does and keeps no-break spaces', () => {
    expect(collapseSpaces('  a \t b\n')).toBe('a b');
    expect(collapseSpaces('a\u00a0 b')).toBe('a\u00a0 b');
    expect(collapseSpaces('')).toBe('');
    expect(collapseSpaces(' \n ')).toBe('');
  });
});

describe('wordsWidth', () => {
  it('measures the collapsed text and skips the canvas for nothing', () => {
    const { fn, calls } = fakeWidth();
    const measurer = createCanvasMeasurer({ textWidth: fn });
    measurer.wordsWidth('  Revenue  up ', title());
    expect(calls.map(([, text]) => text)).toEqual(['Revenue up']);
    expect(measurer.wordsWidth('', title())).toBe(0);
    expect(measurer.wordsWidth('   ', title())).toBe(0);
    expect(calls).toHaveLength(1);
  });

  it('gives 0, without measuring or caching, for a size that is negative or not finite', () => {
    const { fn, calls } = fakeWidth();
    const measurer = createCanvasMeasurer({ textWidth: fn });
    for (const size of [-1, NaN, Infinity, -Infinity]) expect(measurer.wordsWidth('Revenue', { ...title(), size })).toBe(0);
    expect(calls).toHaveLength(0);
    expect(measurer.cacheSize).toBe(0);
  });

  it('adds letter spacing by code point', () => {
    const { fn } = fakeWidth();
    const measurer = createCanvasMeasurer({ textWidth: fn });
    const style = title();
    const spaced = { ...style, letterSpacing: 0.05 };
    expect(measurer.wordsWidth('Ж🚀', spaced) - measurer.wordsWidth('Ж🚀', style)).toBeCloseTo(0.05 * style.size * 2, 10);
  });
});

describe('lineWidth', () => {
  it('is the words plus the room, rounded up', () => {
    const measurer = createCanvasMeasurer({ textWidth: fakeWidth().fn });
    const words = measurer.wordsWidth('Quarterly review', title());
    expect(measurer.lineWidth('Quarterly review', title())).toBe(Math.ceil(words + PADDING * 110));
    expect(measurer.lineWidth('Quarterly review', title(110, { slack: 1 }))).toBe(Math.ceil(words));
    expect(measurer.lineWidth('', title())).toBe(44);
    expect(textWidth('', 110)).toBe(44);
    expect(Number.isInteger(measurer.lineWidth('Quarterly review', title()))).toBe(true);
  });

  it('ignores the estimate rule except through room', () => {
    const measurer = createCanvasMeasurer({ textWidth: fakeWidth().fn });
    const words = [title(110, 'glyphs'), title(110, 'letters'), title(110, { slack: 2 })].map((s) => measurer.wordsWidth('Revenue up', s));
    expect(new Set(words).size).toBe(1);
  });
});

describe('wrap', () => {
  const body = measureStyle('body', 'inter', {}, 'glyphs');
  const measurer = createCanvasMeasurer({ textWidth: fakeWidth(10).fn });

  it('breaks on the words alone, without room', () => {
    const wrapped = measurer.wrap('aa bb cc', body, 50);
    expect(wrapped.lines).toEqual(['aa bb', 'cc']);
    expect(wrapped.width).toBe(50);
    expect(wrapped.height).toBe(2 * 30 * 1.35);
    expect(wrapped.overflows).toBe(false);
  });

  it('limits lines and flags a word that does not fit', () => {
    const limited = measurer.wrap('aa bb cc', body, 50, 1);
    expect(limited.lines).toEqual(['aa bb']);
    expect(limited.overflows).toBe(true);
    const long = measurer.wrap('Supercalifragilistic', body, 50);
    expect(long.lines).toHaveLength(1);
    expect(long.overflows).toBe(true);
  });
});

describe('cache', () => {
  it('measures a text and style once', () => {
    const { fn, calls } = fakeWidth();
    const measurer = createCanvasMeasurer({ textWidth: fn });
    measurer.wordsWidth('Revenue', title());
    measurer.wordsWidth('Revenue', title());
    expect(calls).toHaveLength(1);
    measurer.wordsWidth('Revenue', title(80));
    measurer.wordsWidth('Revenue', { ...title(), weight: 400 });
    measurer.wordsWidth('Revenue', measureStyle('title', 'lora', { box: 110 }, 'glyphs'));
    expect(calls).toHaveLength(4);
    expect(measurer.cacheSize).toBe(4);
  });

  it('does not key on letter spacing', () => {
    const { fn, calls } = fakeWidth();
    const measurer = createCanvasMeasurer({ textWidth: fn });
    const a = measurer.wordsWidth('Revenue', title());
    const b = measurer.wordsWidth('Revenue', { ...title(), letterSpacing: 0.1 });
    expect(calls).toHaveLength(1);
    expect(b).not.toBe(a);
  });

  it('drops the oldest entry past maxEntries', () => {
    const { fn, calls } = fakeWidth();
    const measurer = createCanvasMeasurer({ textWidth: fn, maxEntries: 2 });
    ['a', 'b', 'c'].forEach((t) => measurer.wordsWidth(t, title()));
    expect(measurer.cacheSize).toBe(2);
    measurer.wordsWidth('a', title());
    expect(calls).toHaveLength(4);
    measurer.wordsWidth('c', title());
    expect(calls).toHaveLength(4);
  });
});

describe('contextTextWidth', () => {
  it('sets the font only when it changes', () => {
    let sets = 0;
    let font = '';
    const context = {
      get font(): string {
        return font;
      },
      set font(value: string) {
        sets += 1;
        font = value;
      },
      measureText: (text: string) => ({ width: text.length }),
    };
    const width = contextTextWidth(context);
    expect(width('10px a', 'abc')).toBe(3);
    width('10px a', 'abcd');
    expect(sets).toBe(1);
    width('20px a', 'x');
    expect(sets).toBe(2);
  });
});

describe('canvas in node and with stubs', () => {
  const stubOffscreen = (context: unknown): void => {
    vi.stubGlobal('OffscreenCanvas', class { getContext(): unknown { return context; } });
  };

  it('has no canvas in node and throws only when asked', () => {
    expect(canvasBackend()).toBeNull();
    const width = browserTextWidth();
    expect(() => width('10px a', 'abc')).toThrow('No 2D canvas to measure text on');
  });

  it('uses an OffscreenCanvas when there is one', () => {
    stubOffscreen({ font: '', measureText: (text: string) => ({ width: text.length * 2 }) });
    expect(canvasBackend()).toBe('offscreen');
    expect(canvasBackend('element')).toBeNull();
    expect(browserTextWidth()('700 10px x', 'abc')).toBe(6);
  });

  it('throws when the context is null', () => {
    stubOffscreen(null);
    expect(() => browserTextWidth()('700 10px x', 'abc')).toThrow('No 2D canvas to measure text on');
  });

  it('makes no canvas until a text is measured', () => {
    const measurer = createCanvasMeasurer();
    expect(measurer.id).toBe('canvas');
    expect(Object.isFrozen(measurer)).toBe(true);
    expect(measurer.wordsWidth('', title())).toBe(0);
    expect(() => measurer.wordsWidth('abc', title())).toThrow('No 2D canvas');
  });
});

describe('tabular digits', () => {
  /** Per character: '1' is 6 wide, every other character 10; counts the calls per font and text. */
  function digitWidth(): { fn: TextWidthFn; calls: Map<string, number> } {
    const calls = new Map<string, number>();
    const fn: TextWidthFn = (font, text) => {
      const key = `${font}\n${text}`;
      calls.set(key, (calls.get(key) ?? 0) + 1);
      return Array.from(text).reduce((sum, char) => sum + (char === '1' ? 6 : 10), 0);
    };
    return { fn, calls };
  }
  const tabular = measureStyle('stat-number', 'inter', {}, { slack: 1 });
  const proportional = measureStyle('stat-label', 'inter', {}, { slack: 1 });

  it('draws every digit as wide as the widest one, for a tabular style only', () => {
    const measurer = createCanvasMeasurer({ textWidth: digitWidth().fn });
    expect(tabular.numerals).toBe('tabular');
    expect(measurer.wordsWidth('101', tabular)).toBe(30);
    expect(measurer.wordsWidth('1,011', tabular)).toBe(50);
    expect(measurer.wordsWidth('abc', tabular)).toBe(30);
    expect(measurer.wordsWidth('', tabular)).toBe(0);
    expect(measurer.wordsWidth('101', proportional)).toBe(22);
    expect(measurer.wordsWidth('1,011', proportional)).toBe(38);
    expect(measurer.wordsWidth('abc', proportional)).toBe(30);
  });

  it('adds letter spacing on top of the tabular width', () => {
    const measurer = createCanvasMeasurer({ textWidth: digitWidth().fn });
    const spaced: MeasureStyle = { ...tabular, letterSpacing: 0.1 };
    expect(measurer.wordsWidth('101', spaced)).toBeCloseTo(30 + 0.1 * 150 * 3, 9);
  });

  it('measures each digit once per font', () => {
    const { fn, calls } = digitWidth();
    const measurer = createCanvasMeasurer({ textWidth: fn });
    measurer.wordsWidth('101', tabular);
    measurer.wordsWidth('2026', tabular);
    measurer.wordsWidth('9', tabular);
    const font = canvasFont(tabular);
    expect(Array.from('0123456789', (digit) => calls.get(`${font}\n${digit}`))).toEqual(Array.from({ length: 10 }, () => 1));
  });
  describe('with widths read from the page', () => {
    /** Every tabular digit 0.2 em (30 px at 150, wider than every proportional digit), ',' 0.05 em. */
    const table: TabularWidths = new Map([[tabularFontKey(tabular), new Map([...Array.from('0123456789', (digit): [string, number] => [digit, 0.2]), [',', 0.05]])]]);

    it('measures a tabular digit at its tabular width, wider than every proportional digit, and other runs on the canvas', () => {
      const measurer = createCanvasMeasurer({ textWidth: digitWidth().fn, tabular: table });
      expect(measurer.wordsWidth('101', tabular)).toBeCloseTo(90, 9);
      expect(measurer.wordsWidth('1,011', tabular)).toBeCloseTo(4 * 30 + 7.5, 9);
      expect(measurer.wordsWidth('ab1cd', tabular)).toBeCloseTo(20 + 30 + 20, 9);
      expect(measurer.wordsWidth('abc', tabular)).toBe(30);
      expect(measurer.wordsWidth('101', proportional)).toBe(22);
    });

    it('keeps the widest-digit rule for a weight or font the table does not hold, and without a table', () => {
      const measurer = createCanvasMeasurer({ textWidth: digitWidth().fn, tabular: table });
      expect(measurer.wordsWidth('101', { ...tabular, weight: 400 })).toBe(30);
      expect(measurer.wordsWidth('101', { ...tabular, font: 'lora' })).toBe(30);
      expect(createCanvasMeasurer({ textWidth: digitWidth().fn, tabular: null }).wordsWidth('101', tabular)).toBe(30);
    });

    it('caches only canvas widths, so a tabular and a proportional style of one text never share a result', () => {
      const { fn, calls } = digitWidth();
      const measurer = createCanvasMeasurer({ textWidth: fn, tabular: table });
      const sameFont: MeasureStyle = { ...tabular, numerals: 'proportional' };
      expect(measurer.wordsWidth('101', tabular)).toBeCloseTo(90, 9);
      expect(measurer.cacheSize).toBe(0);
      expect(measurer.wordsWidth('101', sameFont)).toBe(22);
      expect(measurer.wordsWidth('101', tabular)).toBeCloseTo(90, 9);
      expect(measurer.cacheSize).toBe(1);
      expect(calls.get(`${canvasFont(tabular)}\n101`)).toBe(1);
      measurer.wordsWidth('8 px', tabular);
      expect(calls.get(`${canvasFont(tabular)}\n px`)).toBe(1);
    });
  });
});

describe('a line height (TT P2.5)', () => {
  it('does not change the width of a line: the CSS font has no line height', () => {
    const measurer = createCanvasMeasurer({ textWidth: fakeWidth().fn });
    const loose = measureStyle('title', 'inter', { box: 80, lineHeight: 'loose' }, 'letters');
    const plain = measureStyle('title', 'inter', { box: 80 }, 'letters');
    expect(measurer.lineWidth('Quarterly review', loose)).toBe(measurer.lineWidth('Quarterly review', plain));
  });

  it('wraps a body into lines of 30 times its line height', () => {
    const measurer = createCanvasMeasurer({ textWidth: fakeWidth(10).fn });
    const loose = measureStyle('body', 'inter', { lineHeight: 'loose' }, 'glyphs');
    expect(measurer.wrap('aa bb cc', loose, 50).height).toBe(2 * 30 * 2);
  });
});
