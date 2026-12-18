import { describe, expect, it } from 'vitest';
import { chosenPattern, countParts, formatShare, groupPatterns, markOf, sectionMeta, sectionPatterns, summarizeMarks } from '../gallery-view';
import { COUNTS, LIST, pattern } from './fixtures';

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

  it('lists patterns by section in section order, then by group in order of first appearance', () => {
    const p = (id: string, group: string, section: Parameters<typeof pattern>[3]) => pattern(id, group, ['a'], section);
    const sections = sectionPatterns([
      p('GAL-X-01', 'Business', 'from-speech'),
      p('GAL-X-02', 'Lists', 'patterns'),
      p('GAL-X-03', 'Frames', 'static-presets'),
      p('GAL-X-04', 'Cinematic', 'combined'),
      p('GAL-X-05', 'Comparison', 'patterns'),
      p('GAL-X-06', 'Lists', 'patterns'),
    ]);
    expect(sections.map((entry) => entry.section.id)).toEqual(['patterns', 'combined', 'from-speech', 'static-presets']);
    expect(sections[0]?.groups.map((entry) => [entry.group, entry.patterns.map((one) => one.id)])).toEqual([
      ['Lists', ['GAL-X-02', 'GAL-X-06']],
      ['Comparison', ['GAL-X-05']],
    ]);
    expect(sections[0]?.count).toBe(3);
    expect(sections[3]?.section.parked).toBe(true);
  });

  it('is empty for no patterns', () => {
    expect(sectionPatterns([])).toEqual([]);
  });

  it('says what a section holds', () => {
    const p = (id: string, group: string, section: Parameters<typeof pattern>[3]) => pattern(id, group, ['a'], section);
    const [first, last] = sectionPatterns([p('GAL-X-01', 'Lists', 'patterns'), p('GAL-X-02', 'Lists', 'patterns'), p('GAL-X-03', 'Comparison', 'patterns'), p('GAL-X-04', 'Frames', 'static-presets')]);
    if (!first || !last) throw new Error('two sections expected');
    expect(sectionMeta(first, false, 'GAL-X-02')).toBe('Title GAL-X-02');
    expect(sectionMeta(first, true, 'GAL-X-02')).toBe('3');
    expect(sectionMeta(first, false, 'GAL-X-04')).toBe('3');
    expect(sectionMeta(last, false, 'GAL-X-02')).toBe('parked · 1');
    expect(sectionMeta(first, false, null)).toBe('3');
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
