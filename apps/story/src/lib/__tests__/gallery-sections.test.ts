import { describe, expect, it } from 'vitest';
import { GALLERY_GROUP_SECTIONS, isPresetVersion, patternSection, versionSection } from '../gallery-sections';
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

describe('versionSection', () => {
  it('puts a version built from layout presets in Static-slide presets', () => {
    for (const pattern of [{ group: 'Lists' }, { group: 'Business', section: 'from-scenes' as const }]) {
      expect(versionSection(pattern, { id: 'a', file: 'a.spec.md' })).toBe('static-presets');
      expect(versionSection(pattern, { id: 'v3-sol', file: 'v3-sol-gpt-6.2-sol.project.json' })).toBe('static-presets');
      expect(versionSection(pattern, { id: 'v3-hand' })).toBe('static-presets');
    }
  });

  it("gives other versions their pattern's section", () => {
    const versions = [
      { id: 'c', file: 'c.project.json' },
      { id: 'b', file: 'b.script.json' },
      { id: 'l0-by-content-scenes', file: 'l0-by-content-scenes.project.json' },
    ];
    for (const version of versions) {
      expect(versionSection({ group: 'Business', section: 'from-scenes' }, version)).toBe('from-scenes');
      expect(versionSection({ group: 'Lists' }, version)).toBe('patterns');
      expect(versionSection({ group: 'Puzzles' }, version)).toBe('patterns');
    }
  });

  it('reads v3 only as a prefix', () => {
    expect(versionSection({ group: 'Cinematic' }, { id: 'v3', file: 'v3.project.json' })).toBe('combined');
    expect(versionSection({ group: 'Cinematic' }, { id: 'v30-x', file: 'x.project.json' })).toBe('combined');
    expect(isPresetVersion({ id: 'a', file: 'a.spec.md.bak' })).toBe(false);
  });
});
