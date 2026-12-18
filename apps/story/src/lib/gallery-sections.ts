import type { SectionId } from './sections';

/** The section of each gallery group, by the `group` string of `pattern.json` exactly as written. Planned groups of `gallery.md` are in it too. */
export const GALLERY_GROUP_SECTIONS: Readonly<Record<string, SectionId>> = {
  Lists: 'patterns',
  Comparison: 'patterns',
  'Numbers and data': 'patterns',
  'Overview and details': 'patterns',
  Emphasis: 'patterns',
  'Process and flow': 'patterns',
  Structure: 'patterns',
  Timelines: 'patterns',
  Relationships: 'patterns',
  'Openings and navigation': 'patterns',
  Cinematic: 'combined',
  Maps: 'maps',
  Business: 'from-speech',
  'Use cases (mixed mode)': 'from-speech',
  'Use cases L0 (new words)': 'from-speech',
};

/** Where a pattern goes whose group has no section and that names none: a new single-pattern group is the likeliest case. */
export const FALLBACK_SECTION: SectionId = 'patterns';

export interface SectionedPattern {
  group: string;
  section?: SectionId;
}

/** The pattern's own `section`; else its group's (`Object.hasOwn`, so `constructor` is no group); else the fallback, with `known: false`. */
export function patternSection(pattern: SectionedPattern): { section: SectionId; known: boolean } {
  if (pattern.section !== undefined) return { section: pattern.section, known: true };
  if (Object.hasOwn(GALLERY_GROUP_SECTIONS, pattern.group)) {
    const section = GALLERY_GROUP_SECTIONS[pattern.group];
    if (section !== undefined) return { section, known: true };
  }
  return { section: FALLBACK_SECTION, known: false };
}
