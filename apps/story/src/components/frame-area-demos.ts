import { parseProject, type Project, type UseCaseDemoId } from '@visual-flow/story-core';
import agenda from '../../frame-areas/fa-agenda.project.json';
import quarterlyResults from '../../frame-areas/fa-quarterly-results.project.json';
import nowNextLater from '../../frame-areas/fa-now-next-later.project.json';
import fourCorners from '../../frame-areas/fa-four-corners.project.json';
import oldNew from '../../frame-areas/fa-old-new.project.json';
import planningBoard from '../../frame-areas/fa-planning-board.project.json';
import foodBankHistory from '../../frame-areas/fa-food-bank-history.project.json';
import orgChart from '../../frame-areas/fa-org-chart.project.json';
import genetics from '../../frame-areas/fa-genetics.project.json';
import launchReview from '../../frame-areas/fa-launch-review.project.json';
import keepGoal from '../../frame-areas/fa-keep-goal.project.json';
import placeRoute from '../../frame-areas/fa-place-route.project.json';

/**
 * The reference set of spec v3 (FA P4, P5): stories written by hand with frame areas, compiled by
 * `scripts/frame-areas.ts` into the project files imported here. No React, no Node: the player and
 * the server read it.
 */
export const FRAME_AREA_IDS = [
  'fa-agenda',
  'fa-quarterly-results',
  'fa-now-next-later',
  'fa-four-corners',
  'fa-old-new',
  'fa-planning-board',
  'fa-food-bank-history',
  'fa-org-chart',
  'fa-genetics',
  'fa-launch-review',
  'fa-keep-goal',
  'fa-place-route',
] as const;
export type FrameAreaId = (typeof FRAME_AREA_IDS)[number];

/** A story id of the reference set. */
export const isFrameAreaId = (id: string): id is FrameAreaId => (FRAME_AREA_IDS as readonly string[]).includes(id);

/** A story that is not a use case: a fixture of the player, shown as a plain button. */
export type OldStoryId = UseCaseDemoId | 'chapters-rail';

interface FrameAreaStoryBase {
  /** The story's name in the player and the gallery. */
  label: string;
  /** Its row in the reference set of migration.md. */
  row: number;
  /** The stories with the same content. The player shows the v1 of each beside it where that v1 is kept (`LAYOUT_V1` in `story-sections.ts`). */
  old?: readonly OldStoryId[];
}

/**
 * Words from a gallery pattern (relative to `apps/story/gallery/`; the pattern also lists the story as its `v3-hand`
 * version), or from a words file of its own, relative to `apps/story/`.
 */
export type FrameAreaStory = FrameAreaStoryBase & ({ gallery: string; words?: never } | { words: string; gallery?: never });

export const FRAME_AREA_STORIES: Readonly<Record<FrameAreaId, FrameAreaStory>> = {
  'fa-agenda': { label: 'Agenda', row: 1, gallery: 'use-cases/kl5-14-bullets-agenda', old: ['kl5-14-bullets-agenda'] },
  'fa-quarterly-results': { label: 'Quarterly results', row: 2, gallery: 'use-cases/c05-quarterly-kpis', old: ['c05-quarterly-kpis'] },
  'fa-now-next-later': { label: 'Now, next, later', row: 3, gallery: 'use-cases/kl2-06-columns-now-next-later', old: ['kl2-06-columns-now-next-later'] },
  'fa-four-corners': { label: 'Four-corner assessment', row: 4, gallery: 'use-cases/kl2-13-grid-quadrants', old: ['kl2-13-grid-quadrants'] },
  'fa-old-new': { label: 'Old way and new way', row: 7, gallery: 'use-cases/kl5-08-compare-old-new', old: ['kl5-08-compare-old-new'] },
  'fa-planning-board': { label: 'Monthly planning board', row: 11, gallery: 'business/monthly-planning-board' },
  'fa-food-bank-history': { label: 'Food bank history', row: 8, gallery: 'use-cases/kl5-02-timeline-history', old: ['kl5-02-timeline-history'] },
  'fa-org-chart': { label: 'Org chart', row: 9, gallery: 'use-cases/kl5-04-tree-org-chart', old: ['kl5-04-tree-org-chart'] },
  'fa-genetics': { label: 'Zoom into Genetics', row: 5, gallery: 'use-cases/kl3-04-zoom-sidebar-biology', old: ['kl3-04-zoom-sidebar-biology'] },
  'fa-launch-review': { label: 'Launch review', row: 10, words: 'frame-areas/fa-launch-review.narration.md', old: ['chapters-rail'] },
  'fa-keep-goal': { label: 'Goal stays visible', row: 6, gallery: 'use-cases/kl3-06-move-on-keep-goal', old: ['kl3-06-move-on-keep-goal', 'kl2-17-leftovers-logo-corner'] },
  'fa-place-route': { label: 'A place with a route', row: 12, gallery: 'cinematic/place-with-route' },
};

export const FRAME_AREA_PROJECTS: Readonly<Record<FrameAreaId, unknown>> = {
  'fa-agenda': agenda,
  'fa-quarterly-results': quarterlyResults,
  'fa-now-next-later': nowNextLater,
  'fa-four-corners': fourCorners,
  'fa-old-new': oldNew,
  'fa-planning-board': planningBoard,
  'fa-food-bank-history': foodBankHistory,
  'fa-org-chart': orgChart,
  'fa-genetics': genetics,
  'fa-launch-review': launchReview,
  'fa-keep-goal': keepGoal,
  'fa-place-route': placeRoute,
};

/** A v3 story of the reference set, as the player shows it. */
export function frameAreaStory(id: FrameAreaId): Project {
  return parseProject(FRAME_AREA_PROJECTS[id]);
}
