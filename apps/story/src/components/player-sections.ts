import type { FixtureId } from './demo-stories';
import { FRAME_AREA_IDS, FRAME_AREA_STORIES } from './frame-area-demos';

export interface PlayerGroup {
  title?: string;
  items: FixtureId[];
}

/** The player's list of demos, by section and group. No React: the key-frame gallery reads it too. */
export const PLAYER_SECTIONS: Array<{ title: string; groups: PlayerGroup[] }> = [
  {
    title: 'Storylines',
    groups: [{ items: ['beyond-slides', 'gold-warehouse', 'quarterly-review', 'verbs-demo', 'camera-moves'] }],
  },
  {
    title: 'Use cases',
    groups: [
      { title: 'Whole stories', items: ['c01-media-library', 'c02-departments-org'] },
      { title: 'Arrange', items: ['kl2-06-columns-now-next-later', 'kl2-13-grid-quadrants', 'kl2-17-leftovers-logo-corner'] },
      { title: 'Move', items: ['kl3-04-zoom-sidebar-biology', 'kl3-10-back-saas-whole', 'kl3-06-move-on-keep-goal'] },
      { title: 'Numbers and emphasis', items: ['c05-quarterly-kpis', 'kl4-05-workstream-status-risk', 'kl4-11-keep-pro-bright'] },
      { title: 'Steps and time', items: ['c03-onboarding-steps', 'kl5-02-timeline-history', 'kl5-16-cycle-feedback'] },
      { title: 'Structure', items: ['kl5-04-tree-org-chart', 'kl5-08-compare-old-new', 'kl5-10-sides-pricing-engine', 'kl5-14-bullets-agenda'] },
      { title: 'Voice', items: ['uc-voice-001', 'uc-voice-002', 'uc-voice-003', 'uc-voice-005', 'uc-voice-006', 'uc-voice-007'] },
    ],
  },
  {
    title: 'Frame areas',
    groups: FRAME_AREA_IDS.map((id) => {
      const { label, old } = FRAME_AREA_STORIES[id];
      return { title: label, items: [id, ...(old ? [old] : [])] };
    }),
  },
  {
    title: 'Motion verbs',
    groups: [
      { title: 'Build up', items: ['verb-grow', 'verb-count', 'verb-connect', 'verb-boxes', 'verb-place'] },
      { title: 'Change the picture', items: ['verb-explain', 'verb-focus', 'verb-decompose', 'verb-regroup'] },
      { title: 'Camera', items: ['verb-zoom', 'verb-travel', 'kl3-10-back-saas-whole'] },
      { title: 'Maps', items: ['verb-highlight', 'verb-mark', 'verb-zoom-region', 'verb-open', 'verb-swap', 'verb-raise', 'verb-corner'] },
      { title: 'Free scenes: fill, stagger', items: ['boxes-fill', 'boxes-open', 'boxes-kanban'] },
    ],
  },
  {
    title: 'Growing boxes',
    groups: [{ items: ['boxes-fill', 'boxes-fill-bare', 'boxes-grow', 'boxes-open', 'boxes-kanban', 'boxes-share'] }],
  },
  {
    title: 'Camera',
    groups: [{ items: ['pan-strip', 'zoom-view', 'follow-route'] }],
  },
  {
    title: 'Paths',
    groups: [{ items: ['draw-link', 'flow-link', 'branch', 'lanes'] }],
  },
  {
    title: 'Growth',
    groups: [{ items: ['row-growth', 'column-zoom'] }],
  },
  {
    title: 'Stories',
    groups: [
      { title: 'Cards', items: ['four-cards', 'slide-on', 'gather', 'two-scenes'] },
      { title: 'Topics', items: ['shrink-rail', 'shrink-rail-next', 'shrink-rail-swap', 'shrink-rail-swap-next'] },
      { title: 'Chapters', items: ['chapters', 'chapters-rail', 'points'] },
    ],
  },
];
