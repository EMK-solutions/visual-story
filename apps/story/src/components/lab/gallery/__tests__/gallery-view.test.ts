import { describe, expect, it } from 'vitest';
import { chosenPattern, countParts, formatShare, groupPatterns, markOf, summarizeMarks } from '../gallery-view';
import { COUNTS, LIST } from './fixtures';

describe('gallery-view', () => {
  it('finds a mark and summarises one dot per version with the best flagged', () => {
    expect(markOf(LIST.marks, 'GAL-AAA-01', 'a')?.verdict).toBe('good');
    expect(markOf(LIST.marks, 'GAL-AAA-01', 'b')).toBeUndefined();
    const summary = summarizeMarks(LIST.patterns[0]!, LIST.marks);
    expect(summary.best).toBe('a');
    expect(summary.dots.map((dot) => [dot.verdict, dot.isBest])).toEqual([['good', true], [null, false]]);
  });

  it('groups patterns in order of first appearance', () => {
    const groups = groupPatterns(LIST.patterns);
    expect(groups.map((entry) => [entry.group, entry.patterns.length])).toEqual([['Counting', 2], ['Maps', 1]]);
  });

  it('formats shares', () => {
    expect(formatShare(0.456)).toBe('46%');
    expect(formatShare(null)).toBe('–');
  });

  it('lists the counts', () => {
    const parts = countParts(COUNTS);
    expect(parts).toContain('3 key stills');
    expect(parts).toContain('camera –');
    expect(parts).toContain('leads 2/3');
  });

  it('chooses the asked pattern, else the first', () => {
    expect(chosenPattern(LIST.patterns, 'GAL-CCC-01')?.id).toBe('GAL-CCC-01');
    expect(chosenPattern(LIST.patterns, 'nope')?.id).toBe('GAL-AAA-01');
    expect(chosenPattern([], null)).toBeNull();
  });
});
