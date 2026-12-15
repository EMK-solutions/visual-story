import type { FixtureId } from './demo-stories';

/**
 * The versions of the player's use cases (plan: docs/product-modules/story/plans/mixed-mode).
 * v1 is the story as it was built before mixed mode; v2 is a mixed-mode draft of the same words,
 * served from `use-cases/v2/` by `/api/use-cases/v2`. Shared by the player and the runners.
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

/** The use cases whose v1 stays in the player beside v2 (the author's list of 2026-12-15). */
export const KEPT_V1: readonly FixtureId[] = [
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
  'uc-voice-001',
  'uc-voice-002',
  'uc-voice-003',
  'uc-voice-005',
  'uc-voice-006',
  'uc-voice-007',
];

/** The author's marks on whole stories: the version they marked best. */
export const BEST_VERSION: Partial<Record<FixtureId, 'v1' | 'v2'>> = { 'kl5-02-timeline-history': 'v1' };

export const hasV1 = (id: FixtureId): boolean => KEPT_V1.includes(id);
