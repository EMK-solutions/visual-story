import type { FixtureId } from './demo-stories';

/**
 * The versions of the player's use cases (plan: docs/product-modules/story/plans/mixed-mode).
 * v1 is the story as it was built before mixed mode; v2 is a mixed-mode draft of the same words,
 * served from `use-cases/v2/` by `/api/use-cases/v2`. Shared by the player and the runners.
 * Which v1 the player shows is in the rows of `story-sections.ts` (`LAYOUT_V1` and the sections).
 */

/** The player's use cases, in its order: each gets a mixed-mode v2. */
export const USE_CASES: readonly FixtureId[] = [
  'c01-media-library',
  'c02-departments-org',
  'kl2-06-columns-now-next-later',
  'kl2-13-grid-quadrants',
  'kl2-17-leftovers-logo-corner',
  'kl3-04-zoom-sidebar-biology',
  'kl3-10-back-saas-whole',
  'kl3-06-move-on-keep-goal',
  'c05-quarterly-kpis',
  'kl4-05-workstream-status-risk',
  'kl4-11-keep-pro-bright',
  'c03-onboarding-steps',
  'kl5-02-timeline-history',
  'kl5-16-cycle-feedback',
  'kl5-04-tree-org-chart',
  'kl5-08-compare-old-new',
  'kl5-10-sides-pricing-engine',
  'kl5-14-bullets-agenda',
  'uc-voice-001',
  'uc-voice-002',
  'uc-voice-003',
  'uc-voice-005',
  'uc-voice-006',
  'uc-voice-007',
];
