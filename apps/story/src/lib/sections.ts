/** The six sections of every list of stories: the player, the pattern gallery and key frames (plan: docs/product-modules/story/plans/use-case-groups). */
export const SECTION_IDS = ['patterns', 'combined', 'maps', 'from-speech', 'from-scenes', 'static-presets'] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export interface SectionInfo {
  id: SectionId;
  title: string;
  /** Kept to compare, gets no new work: drawn last, closed, and says so. */
  parked: boolean;
}

/** In list order; the parked one is last. */
export const SECTIONS: readonly SectionInfo[] = [
  { id: 'patterns', title: 'Patterns', parked: false },
  { id: 'combined', title: 'Combined patterns', parked: false },
  { id: 'maps', title: 'Maps', parked: false },
  { id: 'from-speech', title: 'Storyboards from speech', parked: false },
  { id: 'from-scenes', title: 'Storyboards from scene descriptions', parked: false },
  { id: 'static-presets', title: 'Static-slide presets', parked: true },
];

/** What a parked section says first. */
export const PARKED_NOTE = 'Parked: kept to compare, gets no new work.';

const BY_ID: ReadonlyMap<SectionId, SectionInfo> = new Map(SECTIONS.map((section) => [section.id, section]));

/** The section of an id; throws `No section "<id>"` for an id that is not one (only possible through a cast). */
export function sectionInfo(id: SectionId): SectionInfo {
  const found = BY_ID.get(id);
  if (!found) throw new Error(`No section "${id}"`);
  return found;
}
