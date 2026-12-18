import { describe, expect, it } from 'vitest';
import { SECTION_IDS, SECTIONS, sectionInfo, type SectionId } from '../sections';

describe('SECTIONS', () => {
  it('has the six sections in order, only the last parked', () => {
    expect(SECTIONS.map((section) => section.id)).toEqual([...SECTION_IDS]);
    expect([...SECTION_IDS]).toEqual(['patterns', 'combined', 'maps', 'from-speech', 'from-scenes', 'static-presets']);
    expect(SECTIONS.map((section) => section.title)).toEqual([
      'Patterns',
      'Combined patterns',
      'Maps',
      'Storyboards from speech',
      'Storyboards from scene descriptions',
      'Static-slide presets',
    ]);
    expect(SECTIONS.map((section) => section.parked)).toEqual([false, false, false, false, false, true]);
  });

  it('finds a section by id', () => {
    expect(sectionInfo('from-scenes').title).toBe('Storyboards from scene descriptions');
    expect(() => sectionInfo('nowhere' as SectionId)).toThrow('No section "nowhere"');
  });
});
