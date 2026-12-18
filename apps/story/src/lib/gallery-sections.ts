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

/** Built from layout presets: a storyboard spec v2 (`file` ends in `.spec.md`) or a spec v3 answer (id starts with `v3-`, as `v3AnswerPath` in `lib/server/gallery.ts` reads it). */
export function isPresetVersion(version: { id: string; file?: string }): boolean {
  return (version.file?.endsWith('.spec.md') ?? false) || version.id.startsWith('v3-');
}

/** The section of one version, for key frames: Static-slide presets when it is built from layout presets, else its pattern's. */
export function versionSection(pattern: SectionedPattern, version: { id: string; file?: string }): SectionId {
  return isPresetVersion(version) ? 'static-presets' : patternSection(pattern).section;
}
