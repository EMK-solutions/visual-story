import { parseProject, type Project, type UseCaseDemoId } from '@visual-flow/story-core';
import agenda from '../../frame-areas/fa-agenda.project.json';
import quarterlyResults from '../../frame-areas/fa-quarterly-results.project.json';
import nowNextLater from '../../frame-areas/fa-now-next-later.project.json';
import fourCorners from '../../frame-areas/fa-four-corners.project.json';
import oldNew from '../../frame-areas/fa-old-new.project.json';
import planningBoard from '../../frame-areas/fa-planning-board.project.json';

/**
 * The reference set of spec v3 (FA P4): stories written by hand with frame areas, compiled by
 * `scripts/frame-areas.ts` into the project files imported here. No React, no Node: the player and
 * the server read it.
 */
export const FRAME_AREA_IDS = ['fa-agenda', 'fa-quarterly-results', 'fa-now-next-later', 'fa-four-corners', 'fa-old-new', 'fa-planning-board'] as const;
export type FrameAreaId = (typeof FRAME_AREA_IDS)[number];

export interface FrameAreaStory {
  /** The story's name in the player and the gallery. */
  label: string;
  /** Its row in the reference set of migration.md. */
  row: number;
  /** Its gallery pattern, relative to `apps/story/gallery/`: the words it speaks and where its `v3-hand` version is listed. */
  gallery: string;
  /** The player's use case with the same words, when there is one. */
  old?: UseCaseDemoId;
}

export const FRAME_AREA_STORIES: Readonly<Record<FrameAreaId, FrameAreaStory>> = {
  'fa-agenda': { label: 'Agenda', row: 1, gallery: 'use-cases/kl5-14-bullets-agenda', old: 'kl5-14-bullets-agenda' },
  'fa-quarterly-results': { label: 'Quarterly results', row: 2, gallery: 'use-cases/c05-quarterly-kpis', old: 'c05-quarterly-kpis' },
  'fa-now-next-later': { label: 'Now, next, later', row: 3, gallery: 'use-cases/kl2-06-columns-now-next-later', old: 'kl2-06-columns-now-next-later' },
  'fa-four-corners': { label: 'Four-corner assessment', row: 4, gallery: 'use-cases/kl2-13-grid-quadrants', old: 'kl2-13-grid-quadrants' },
  'fa-old-new': { label: 'Old way and new way', row: 7, gallery: 'use-cases/kl5-08-compare-old-new', old: 'kl5-08-compare-old-new' },
  'fa-planning-board': { label: 'Monthly planning board', row: 11, gallery: 'business/monthly-planning-board' },
};

export const FRAME_AREA_PROJECTS: Readonly<Record<FrameAreaId, unknown>> = {
  'fa-agenda': agenda,
  'fa-quarterly-results': quarterlyResults,
  'fa-now-next-later': nowNextLater,
  'fa-four-corners': fourCorners,
  'fa-old-new': oldNew,
  'fa-planning-board': planningBoard,
};

/** A v3 story of the reference set, as the player shows it. */
export function frameAreaStory(id: FrameAreaId): Project {
  return parseProject(FRAME_AREA_PROJECTS[id]);
}
