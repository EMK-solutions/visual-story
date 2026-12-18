import { describe, expect, it } from 'vitest';
import { GALLERY_GROUP_SECTIONS, patternSection } from '../gallery-sections';
import { SECTION_IDS, type SectionId } from '../sections';

describe('patternSection', () => {
  it.each<[string, SectionId]>([
    ['Lists', 'patterns'],
    ['Numbers and data', 'patterns'],
    ['Openings and navigation', 'patterns'],
    ['Cinematic', 'combined'],
    ['Maps', 'maps'],
    ['Business', 'from-speech'],
    ['Use cases (mixed mode)', 'from-speech'],
    ['Use cases L0 (new words)', 'from-speech'],
  ])('takes the section of the group %s', (group, section) => {
    expect(patternSection({ group })).toEqual({ section, known: true });
  });

  it("lets the pattern's own section win", () => {
    expect(patternSection({ group: 'Business', section: 'from-scenes' })).toEqual({ section: 'from-scenes', known: true });
    expect(patternSection({ group: 'Puzzles', section: 'maps' })).toEqual({ section: 'maps', known: true });
  });

  it('puts an unknown group under Patterns and says it is unknown', () => {
    expect(patternSection({ group: 'Puzzles' })).toEqual({ section: 'patterns', known: false });
    expect(patternSection({ group: 'lists' }).known).toBe(false);
    expect(patternSection({ group: 'constructor' })).toEqual({ section: 'patterns', known: false });
    expect(patternSection({ group: '' }).known).toBe(false);
  });

  it('names only the six sections', () => {
    for (const section of Object.values(GALLERY_GROUP_SECTIONS)) expect(SECTION_IDS).toContain(section);
  });
});
