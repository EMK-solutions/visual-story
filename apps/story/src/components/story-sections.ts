import type { FixtureId } from './demo-stories';
import { FRAME_AREA_IDS, FRAME_AREA_STORIES } from './frame-area-demos';

/**
 * The player's list of stories: six sections, their groups, and rows that name the versions they show.
 * No React, no Node: the player and key frames read it (plan: docs/product-modules/story/plans/use-case-groups).
 */

/** v1 is the demo (`DEMO_STORIES[id].build()`); v2 is the mixed-mode file of a use case (`use-cases/v2/<id>.project.json`). */
export type StoryVersion = 'v1' | 'v2';

export type SectionId = 'patterns' | 'combined' | 'maps' | 'from-speech' | 'from-scenes' | 'static-presets';

/** One line of the player's list: a story and the versions this line shows. */
export interface StoryRow {
  id: FixtureId;
  versions: readonly StoryVersion[];
}

export interface StoryGroup {
  /** No title only when the group is the section's only group. */
  title?: string;
  rows: readonly StoryRow[];
}

export interface StorySection {
  id: SectionId;
  title: string;
  /** Kept to compare, gets no new work: drawn last, closed, and says so. */
  parked: boolean;
  groups: readonly StoryGroup[];
}

export interface StoryPlace {
  section: StorySection;
  group: StoryGroup;
}

const V1 = ['v1'] as const;
const V2 = ['v2'] as const;
const BOTH = ['v1', 'v2'] as const;

const rows = (versions: readonly StoryVersion[], ids: readonly FixtureId[]): StoryRow[] => ids.map((id) => ({ id, versions }));

/** The v1 layout stories (spec v2) the author kept on 2026-12-15. Section 6 shows each, beside its Frame areas story where there is one. */
export const LAYOUT_V1: readonly FixtureId[] = [
  'kl2-13-grid-quadrants',
  'kl3-04-zoom-sidebar-biology',
  'c05-quarterly-kpis',
  'kl4-05-workstream-status-risk',
  'c03-onboarding-steps',
  'kl5-02-timeline-history',
  'kl5-04-tree-org-chart',
  'kl5-08-compare-old-new',
  'kl5-10-sides-pricing-engine',
  'kl5-14-bullets-agenda',
];

const PATTERNS: StorySection = {
  id: 'patterns',
  title: 'Patterns',
  parked: false,
  groups: [
    { title: 'Build up', rows: rows(V1, ['verb-grow', 'verb-count', 'verb-place', 'points', 'row-growth']) },
    { title: 'Rearrange', rows: rows(V1, ['verb-regroup', 'verb-decompose', 'four-cards', 'slide-on', 'gather']) },
    { title: 'Look closer', rows: rows(V1, ['verb-explain', 'verb-focus', 'verb-zoom', 'column-zoom', 'shrink-rail', 'shrink-rail-swap']) },
    { title: 'Camera', rows: rows(V1, ['pan-strip', 'zoom-view', 'follow-route', 'verb-travel']) },
    { title: 'Links and paths', rows: rows(V1, ['verb-connect', 'draw-link', 'flow-link', 'branch', 'lanes']) },
    { title: 'Containers', rows: rows(V1, ['verb-boxes', 'boxes-fill', 'boxes-fill-bare', 'boxes-grow', 'boxes-open', 'boxes-kanban', 'boxes-share']) },
  ],
};

const COMBINED: StorySection = {
  id: 'combined',
  title: 'Combined patterns',
  parked: false,
  groups: [
    {
      rows: rows(V1, [
        'beyond-slides',
        'gold-warehouse',
        'quarterly-review',
        'verbs-demo',
        'camera-moves',
        'chapters',
        'chapters-rail',
        'two-scenes',
        'shrink-rail-next',
        'shrink-rail-swap-next',
      ]),
    },
  ],
};

const MAPS: StorySection = {
  id: 'maps',
  title: 'Maps',
  parked: false,
  groups: [
    { title: 'Highlight and colour', rows: rows(V1, ['verb-highlight', 'uc-map-011', 'uc-map-001', 'uc-map-002']) },
    { title: 'Markers and zoom', rows: rows(V1, ['verb-mark', 'verb-zoom-region', 'uc-map-003']) },
    { title: 'Regions and detail', rows: rows(V1, ['verb-open', 'uc-map-007', 'verb-corner', 'uc-map-004', 'verb-swap', 'uc-map-006']) },
    { title: 'Map and numbers side by side', rows: rows(V1, ['uc-map-014', 'uc-map-015', 'uc-map-016']) },
    { title: 'Angled view', rows: rows(V1, ['verb-raise', 'uc-map-009', 'uc-map-010']) },
    { title: 'Photos', rows: rows(V1, ['uc-map-008']) },
  ],
};

const FROM_SPEECH: StorySection = {
  id: 'from-speech',
  title: 'Storyboards from speech',
  parked: false,
  groups: [
    { title: 'Recorded voice', rows: rows(BOTH, ['uc-voice-001', 'uc-voice-002', 'uc-voice-003', 'uc-voice-005', 'uc-voice-006', 'uc-voice-007']) },
    { title: 'Whole stories', rows: rows(V2, ['c01-media-library', 'c02-departments-org']) },
    { title: 'Arrange', rows: rows(V2, ['kl2-06-columns-now-next-later', 'kl2-13-grid-quadrants', 'kl2-17-leftovers-logo-corner']) },
    { title: 'Move', rows: rows(V2, ['kl3-04-zoom-sidebar-biology', 'kl3-10-back-saas-whole', 'kl3-06-move-on-keep-goal']) },
    { title: 'Numbers and emphasis', rows: rows(V2, ['c05-quarterly-kpis', 'kl4-05-workstream-status-risk', 'kl4-11-keep-pro-bright']) },
    { title: 'Steps and time', rows: rows(V2, ['c03-onboarding-steps', 'kl5-02-timeline-history', 'kl5-16-cycle-feedback']) },
    { title: 'Structure', rows: rows(V2, ['kl5-04-tree-org-chart', 'kl5-08-compare-old-new', 'kl5-10-sides-pricing-engine', 'kl5-14-bullets-agenda']) },
  ],
};

const FROM_SCENES: StorySection = {
  id: 'from-scenes',
  title: 'Storyboards from scene descriptions',
  parked: false,
  groups: [{ rows: rows(V1, ['c01-media-library', 'c02-departments-org']) }],
};

/** One group per Frame areas story, with the kept v1 of its old use case; then the other kept layout stories. */
function staticPresetGroups(): StoryGroup[] {
  const withFrameArea = new Set<string>(FRAME_AREA_IDS.flatMap((fa) => FRAME_AREA_STORIES[fa].old ?? []));
  const frameAreaGroups = FRAME_AREA_IDS.map((id) => {
    const { label, old } = FRAME_AREA_STORIES[id];
    return { title: label, rows: rows(V1, [id, ...(old ?? []).filter((one) => LAYOUT_V1.includes(one))]) };
  });
  return [...frameAreaGroups, { title: 'Other layout stories', rows: rows(V1, LAYOUT_V1.filter((id) => !withFrameArea.has(id))) }];
}

const STATIC_PRESETS: StorySection = {
  id: 'static-presets',
  title: 'Static-slide presets',
  parked: true,
  groups: staticPresetGroups(),
};

/** The player's stories in six sections; each version of a story is in exactly one row. Read by the player and key frames. */
export const STORY_SECTIONS: readonly StorySection[] = [PATTERNS, COMBINED, MAPS, FROM_SPEECH, FROM_SCENES, STATIC_PRESETS];

/** Every row in list order, with its place. */
export function listedRows(): Array<{ row: StoryRow; place: StoryPlace }> {
  return STORY_SECTIONS.flatMap((section) => section.groups.flatMap((group) => group.rows.map((row) => ({ row, place: { section, group } }))));
}

/** Where one version of a story is listed, or undefined when it is not. */
export function placeOf(id: FixtureId, version: StoryVersion): StoryPlace | undefined {
  return listedRows().find(({ row }) => row.id === id && row.versions.includes(version))?.place;
}

/** "Section / Group", or the section title for an untitled group. Key frames' `group` value. */
export function placeLabel(place: StoryPlace): string {
  return place.group.title ? `${place.section.title} / ${place.group.title}` : place.section.title;
}

/** The versions of a story listed anywhere, v1 before v2. */
export function listedVersions(id: FixtureId): StoryVersion[] {
  const listed = new Set(listedRows().flatMap(({ row }) => (row.id === id ? row.versions : [])));
  return (['v1', 'v2'] as const).filter((version) => listed.has(version));
}

/** The section has a row that shows this version of this story. */
export function holdsVersion(section: StorySection, id: FixtureId, version: StoryVersion): boolean {
  return section.groups.some((group) => group.rows.some((row) => row.id === id && row.versions.includes(version)));
}
