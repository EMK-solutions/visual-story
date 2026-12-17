import { parseStoryboardSpec } from '../storyboard-spec';
import type { StoryboardSpec } from '../storyboard-spec';
import type { Project } from '../types';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { REPLAY_CASES } from './replay-specs';

/**
 * The tested use cases the player shows as demos: together every layout, the camera moves,
 * and a highlight. All 70 are in `docs/product-modules/story/test-plans/tested-use-cases.md`.
 */
export const USE_CASE_DEMO_IDS = [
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
] as const;

export type UseCaseDemoId = (typeof USE_CASE_DEMO_IDS)[number];

/** The stored storyboard of a tested use case, as its spec: the layouts and items its pictures were made from. */
export function useCaseSpec(id: UseCaseDemoId): StoryboardSpec {
  const found = REPLAY_CASES.find((each) => each.id === id);
  if (!found) throw new Error(`No stored storyboard for the use case "${id}"`);
  const parsed = parseStoryboardSpec(found.spec);
  if (!parsed.ok) throw new Error(`${id}: ${parsed.issues.join('; ')}`);
  return parsed.spec;
}

/** The stored storyboard of a tested use case, compiled into a project. */
export function useCaseStory(id: UseCaseDemoId): Project {
  const compiled = compileStoryboardSpec(useCaseSpec(id), { id });
  if (!compiled.ok) throw new Error(`${id}: ${compiled.issues.join('; ')}`);
  return compiled.project;
}
