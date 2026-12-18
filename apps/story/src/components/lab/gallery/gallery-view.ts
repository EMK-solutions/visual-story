import type { GalleryCounts, GalleryPatternSummary, Mark, MarksFile, Verdict } from '@/lib/gallery-types';
import { SECTIONS, type SectionInfo } from '@/lib/sections';

export const VERDICT_LABEL: Record<Verdict, string> = { good: 'Good', fix: 'Fix', bad: 'Bad' };

/** Tailwind colour of a verdict's dot or button; grey for none. */
export const VERDICT_COLOUR: Record<Verdict | 'none', string> = {
  good: 'bg-emerald-600',
  fix: 'bg-amber-500',
  bad: 'bg-red-600',
  none: 'bg-slate-300',
};

export function markOf(marks: MarksFile, patternId: string, versionId: string): Mark | undefined {
  return marks.marks.find((mark) => mark.patternId === patternId && mark.versionId === versionId);
}

export interface PatternMarkSummary {
  dots: { versionId: string; label: string; verdict: Verdict | null; isBest: boolean }[];
  best: string | null;
}

/** One dot per version, in order, and the best version's id. */
export function summarizeMarks(pattern: GalleryPatternSummary, marks: MarksFile): PatternMarkSummary {
  const best = marks.best[pattern.id] ?? null;
  return {
    best,
    dots: pattern.versions.map((version) => ({
      versionId: version.id,
      label: version.label,
      verdict: markOf(marks, pattern.id, version.id)?.verdict ?? null,
      isBest: best === version.id,
    })),
  };
}

/** Patterns by `group`, in the order the groups first appear. */
export function groupPatterns(patterns: readonly GalleryPatternSummary[]): { group: string; patterns: GalleryPatternSummary[] }[] {
  const groups: { group: string; patterns: GalleryPatternSummary[] }[] = [];
  for (const pattern of patterns) {
    const found = groups.find((entry) => entry.group === pattern.group);
    if (found) found.patterns.push(pattern);
    else groups.push({ group: pattern.group, patterns: [pattern] });
  }
  return groups;
}

export interface GallerySection {
  section: SectionInfo;
  groups: { group: string; patterns: GalleryPatternSummary[] }[];
  count: number;
}

/** Patterns by section, in the order of SECTIONS (the parked one last); in a section, by group in the order the groups first appear. Sections without patterns are left out. */
export function sectionPatterns(patterns: readonly GalleryPatternSummary[]): GallerySection[] {
  return SECTIONS.flatMap((section) => {
    const inSection = patterns.filter((pattern) => pattern.section === section.id);
    return inSection.length > 0 ? [{ section, groups: groupPatterns(inSection), count: inSection.length }] : [];
  });
}

/** What a section says beside its title: the chosen pattern's title when it is closed and holds it; else `parked · <count>` for the parked section; else the count. */
export function sectionMeta(entry: GallerySection, isOpen: boolean, chosenId: string | null): string {
  if (!isOpen && chosenId !== null) {
    const held = entry.groups.flatMap((group) => group.patterns).find((pattern) => pattern.id === chosenId);
    if (held) return held.title;
  }
  return entry.section.parked ? `parked · ${entry.count}` : `${entry.count}`;
}

/** A share 0 to 1 as a whole percent; a dash when there is none. */
export function formatShare(share: number | null): string {
  return share === null ? '–' : `${Math.round(share * 100)}%`;
}

/** The counts line of a version as labelled parts. */
export function countParts(counts: GalleryCounts): string[] {
  return [
    `${counts.keyStills} key stills`,
    `${Math.round(counts.seconds)} s`,
    `carry or transform ${formatShare(counts.carryOrTransform)}`,
    `camera ${formatShare(counts.camera)}`,
    `replace ${formatShare(counts.replace)}`,
    `leads ${counts.leads}/${counts.keyStills}`,
    `median fill ${formatShare(counts.medianFill)}`,
    `picture faults ${counts.pictureFaults}`,
    `motion faults ${counts.motionFaults}`,
  ];
}

/** The pattern to show: the one asked for, else the first. */
export function chosenPattern(patterns: readonly GalleryPatternSummary[], patternId: string | null): GalleryPatternSummary | null {
  return patterns.find((pattern) => pattern.id === patternId) ?? patterns[0] ?? null;
}
