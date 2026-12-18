import { describe, expect, it } from 'vitest';
import { WORST_SHOWN, markdownReport, relativeError, summarizeWidths, summarizeWraps } from '../measure-report';
import type { FontReport, WidthResult } from '../measure-report';

const result = (dom: number, canvas: number, label = 'c'): WidthResult => ({ label, variant: 'title', isAsDrawn: true, dom, canvas });

describe('relativeError', () => {
  it('is the relative gap', () => {
    expect(relativeError({ dom: 100, canvas: 101 })).toBeCloseTo(0.01, 12);
    expect(relativeError({ dom: 0, canvas: 0 })).toBe(0);
    expect(relativeError({ dom: 0, canvas: 1 })).toBe(Infinity);
  });
});

describe('summarizeWidths', () => {
  it('counts, takes the max and the mean, and sorts the worst', () => {
    const summary = summarizeWidths([result(100, 100, 'a'), result(100, 99, 'b'), result(100, 102, 'c'), result(200, 200, 'd'), result(100, 100.5, 'e')]);
    expect(summary.count).toBe(5);
    expect(summary.maxError).toBeCloseTo(0.02, 12);
    expect(summary.meanError).toBeCloseTo((0 + 0.01 + 0.02 + 0 + 0.005) / 5, 12);
    expect(summary.worst.map(({ label }) => label).slice(0, 3)).toEqual(['c', 'b', 'e']);
  });

  it('counts only errors strictly above the limit as over, and shows at most WORST_SHOWN', () => {
    expect(summarizeWidths([result(1000, 1010)]).over).toBe(0);
    expect(summarizeWidths([result(1000000, 1010001)]).over).toBe(1);
    expect(summarizeWidths(Array.from({ length: 20 }, (_, i) => result(100, 100 + i))).worst).toHaveLength(WORST_SHOWN);
  });

  it('reports the signed minimum and counts a canvas narrower than the DOM by over 1 px', () => {
    const summary = summarizeWidths([result(100, 100.5), result(100, 98.5), result(100, 99.5), result(100, 103)]);
    expect(summary.minSigned).toBeCloseTo(-1.5, 12);
    expect(summary.narrower).toBe(1);
    expect(summarizeWidths([result(100, 101)]).minSigned).toBe(1);
  });

  it('is all zero for no results', () => {
    expect(summarizeWidths([])).toEqual({ count: 0, maxError: 0, meanError: 0, over: 0, minSigned: 0, narrower: 0, worst: [] });
  });
});

describe('summarizeWraps', () => {
  it('ignores white space and empty lines, and finds a different break', () => {
    const same = { label: 'a', width: 240, dom: ['a  b', ''], canvas: ['a b'] };
    const different = { label: 'b', width: 240, dom: ['a b', 'c'], canvas: ['a', 'b c'] };
    expect(summarizeWraps([same, different])).toEqual({ count: 2, mismatches: [different] });
  });
});

describe('markdownReport', () => {
  const none = summarizeWidths([]);
  const report = (font: 'inter' | 'lora', error: number): FontReport => {
    const summary = summarizeWidths([result(1000, 1000 * (1 + error), 'case | one')]);
    return {
      font,
      backend: 'offscreen',
      all: summary,
      asDrawn: summary,
      variants: [{ variant: 'title', summary }],
      wraps: { count: 3, mismatches: [] },
      stats: none,
      statParts: [{ part: 'stat-number', summary: none }, { part: 'stat-label', summary: none }],
      canvasMs: 12.34,
    };
  };

  it('writes a summary row per report, a heading, the variant table and none for no wrap mismatch', () => {
    const text = markdownReport([report('inter', 0.00042), report('lora', 0.5)]);
    const rows = text.split('\n').filter((line) => line.startsWith('| Inter |') || line.startsWith('| Lora |'));
    expect(rows[0]).toContain('| offscreen | 1 | 0.042% | 0.042% | 0.042% | 0 | 0.42 | 0 | 0 | — | — | 12.3 |');
    expect(rows[1]).toContain('| Lora | offscreen | 1 | 50.000%');
    expect(text).toContain('### Inter (offscreen)');
    expect(text).toContain('| Variant | Cases | Max | Mean | Over 1% |');
    expect(text).toContain('| case \\| one | 1000.00 | 1000.42 | 0.042% |');
    expect(text).toContain('Wrap mismatches: none');
    expect(text).toContain('| Stats: max error | Stats: narrower | Canvas ms |');
    expect(text).not.toContain('#### Stats');
  });

  it('writes the stat columns and a Stats table per part with the worst stat cases', () => {
    const number = { ...result(500, 505, 'fa/a · stat-number · "$1"'), variant: 'stat-number' };
    const label = { ...result(200, 197, 'fa/a · stat-label · "revenue"'), variant: 'stat-label' };
    const stats = summarizeWidths([number, label]);
    const text = markdownReport([
      {
        ...report('inter', 0),
        stats,
        statParts: [
          { part: 'stat-number', summary: summarizeWidths([number]) },
          { part: 'stat-label', summary: summarizeWidths([label]) },
        ],
      },
    ]);
    expect(text.split('\n').find((line) => line.startsWith('| Inter |'))).toContain('| 1.500% | 1 | 12.3 |');
    expect(text).toContain('#### Stats');
    expect(text).toContain('| Part | Cases | Max | Mean | Canvas narrower by over 1 px |');
    expect(text).toContain('| stat-number | 1 | 1.000% | 1.000% | 0 |');
    expect(text).toContain('| stat-label | 1 | 1.500% | 1.500% | 1 |');
    expect(text).toContain('| fa/a · stat-label · "revenue" | 200.00 | 197.00 | 1.500% |');
  });
});
