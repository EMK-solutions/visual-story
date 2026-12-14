'use client';

import { useMemo, useState } from 'react';
import {
  beyondSlidesStory,
  branchStory,
  chaptersRailStory,
  chaptersStory,
  columnZoomStory,
  drawLinkStory,
  flowLinkStory,
  followRouteStory,
  fourCardsStory,
  gatherStory,
  lanesStory,
  panStripStory,
  pointsStory,
  quarterlyReviewStory,
  rowGrowthStory,
  shrinkRailNextStory,
  shrinkRailStory,
  shrinkRailSwapNextStory,
  shrinkRailSwapStory,
  slideOnStory,
  twoSceneStory,
  useCaseStory,
  verbsDemoStory,
  cameraMovesStory,
  zoomViewStory,
  type Project,
  type UseCaseDemoId,
} from '@visual-flow/story-core';
import { PanelSection } from './lab/PanelSection';
import { StoryViewer } from './StoryViewer';
import { voiceDemo } from './voice-demos';

type FixtureId =
  | 'beyond-slides'
  | 'pan-strip'
  | 'zoom-view'
  | 'follow-route'
  | 'draw-link'
  | 'flow-link'
  | 'branch'
  | 'lanes'
  | 'four-cards'
  | 'slide-on'
  | 'shrink-rail'
  | 'shrink-rail-next'
  | 'shrink-rail-swap'
  | 'shrink-rail-swap-next'
  | 'chapters'
  | 'chapters-rail'
  | 'points'
  | 'gather'
  | 'two-scenes'
  | 'row-growth'
  | 'column-zoom'
  | 'quarterly-review'
  | 'verbs-demo'
  | 'camera-moves'
  | 'uc-voice-001'
  | 'uc-voice-002'
  | 'uc-voice-003'
  | 'uc-voice-005'
  | 'uc-voice-006'
  | 'uc-voice-007'
  | UseCaseDemoId;

/** A story is built when it is opened, so the panel stays quick with many of them. */
const FIXTURES: Record<FixtureId, { label: string; build: () => Project }> = {
  'beyond-slides': { label: 'Beyond slides', build: beyondSlidesStory },
  'quarterly-review': { label: 'Quarterly review (script)', build: quarterlyReviewStory },
  'verbs-demo': { label: 'Motion verbs', build: verbsDemoStory },
  'camera-moves': { label: 'Camera moves', build: cameraMovesStory },
  'pan-strip': { label: 'Pan the strip', build: panStripStory },
  'zoom-view': { label: 'Zoom the view', build: zoomViewStory },
  'follow-route': { label: 'Follow the route', build: followRouteStory },
  'draw-link': { label: 'Draw the link', build: drawLinkStory },
  'flow-link': { label: 'Flow', build: flowLinkStory },
  branch: { label: 'Branch', build: branchStory },
  lanes: { label: 'Lanes', build: lanesStory },
  'four-cards': { label: 'Four cards', build: fourCardsStory },
  'slide-on': { label: 'Slide on', build: slideOnStory },
  'shrink-rail': { label: 'Topics', build: shrinkRailStory },
  'shrink-rail-next': { label: 'Topic details', build: shrinkRailNextStory },
  'shrink-rail-swap': { label: 'Topics (swap)', build: shrinkRailSwapStory },
  'shrink-rail-swap-next': { label: 'Topic details (swap)', build: shrinkRailSwapNextStory },
  chapters: { label: 'Chapters', build: chaptersStory },
  'chapters-rail': { label: 'Launch review', build: chaptersRailStory },
  points: { label: 'Points', build: pointsStory },
  gather: { label: 'Gather', build: gatherStory },
  'two-scenes': { label: 'Two scenes', build: twoSceneStory },
  'row-growth': { label: 'Row growth', build: rowGrowthStory },
  'column-zoom': { label: 'Column zoom', build: columnZoomStory },
  'c01-media-library': { label: 'AI Media Library', build: () => useCaseStory('c01-media-library') },
  'c02-departments-org': { label: 'Departments and org chart', build: () => useCaseStory('c02-departments-org') },
  'kl2-06-columns-now-next-later': { label: 'Now, next, later', build: () => useCaseStory('kl2-06-columns-now-next-later') },
  'kl2-13-grid-quadrants': { label: 'Four-corner assessment', build: () => useCaseStory('kl2-13-grid-quadrants') },
  'kl2-17-leftovers-logo-corner': { label: 'Logo in the corner', build: () => useCaseStory('kl2-17-leftovers-logo-corner') },
  'kl3-04-zoom-sidebar-biology': { label: 'Zoom into Genetics', build: () => useCaseStory('kl3-04-zoom-sidebar-biology') },
  'kl3-10-back-saas-whole': { label: 'Platform and back', build: () => useCaseStory('kl3-10-back-saas-whole') },
  'kl3-06-move-on-keep-goal': { label: 'Goal stays visible', build: () => useCaseStory('kl3-06-move-on-keep-goal') },
  'c05-quarterly-kpis': { label: 'Quarterly results', build: () => useCaseStory('c05-quarterly-kpis') },
  'kl4-05-workstream-status-risk': { label: 'Migration status', build: () => useCaseStory('kl4-05-workstream-status-risk') },
  'kl4-11-keep-pro-bright': { label: 'Keep Pro bright', build: () => useCaseStory('kl4-11-keep-pro-bright') },
  'c03-onboarding-steps': { label: 'Onboarding steps', build: () => useCaseStory('c03-onboarding-steps') },
  'kl5-02-timeline-history': { label: 'Food bank history', build: () => useCaseStory('kl5-02-timeline-history') },
  'kl5-16-cycle-feedback': { label: 'Feedback loop', build: () => useCaseStory('kl5-16-cycle-feedback') },
  'kl5-04-tree-org-chart': { label: 'Org chart', build: () => useCaseStory('kl5-04-tree-org-chart') },
  'kl5-08-compare-old-new': { label: 'Old way and new way', build: () => useCaseStory('kl5-08-compare-old-new') },
  'kl5-10-sides-pricing-engine': { label: 'Pricing engine', build: () => useCaseStory('kl5-10-sides-pricing-engine') },
  'kl5-14-bullets-agenda': { label: 'Agenda with sub-points', build: () => useCaseStory('kl5-14-bullets-agenda') },
  'uc-voice-001': { label: 'Follow the voice', build: () => voiceDemo('voice-clean-read') },
  'uc-voice-002': { label: 'Follow the voice, with pauses', build: () => voiceDemo('voice-pauses') },
  'uc-voice-003': { label: 'Items follow their words', build: () => voiceDemo('voice-quick-list') },
  'uc-voice-005': { label: 'Picture stays, speech goes on', build: () => voiceDemo('voice-still-picture', 'uc-voice-005') },
  'uc-voice-006': { label: 'Grows in steps', build: () => voiceDemo('voice-still-picture', 'uc-voice-006') },
  'uc-voice-007': { label: 'Sentence across scenes', build: () => voiceDemo('voice-across-scenes') },
};

const SECTIONS: Array<{ title: string; groups: Array<{ title?: string; items: FixtureId[] }> }> = [
  {
    title: 'Storylines',
    groups: [{ items: ['beyond-slides', 'quarterly-review', 'verbs-demo', 'camera-moves'] }],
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

export function Player() {
  const [fixtureId, setFixtureId] = useState<FixtureId>('beyond-slides');
  const project = useMemo(() => FIXTURES[fixtureId].build(), [fixtureId]);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});

  return (
    <main className="flex min-h-screen gap-4 px-4 py-4">
      <nav aria-label="Demos" data-testid="demo-nav" className="flex w-56 shrink-0 flex-col gap-2 overflow-y-auto">
        <a href="/lab" className="rounded-md bg-white px-2 py-1.5 text-sm font-medium text-slate-900 hover:bg-slate-100">
          Script lab →
        </a>
        {SECTIONS.map((section) => {
          const open = openSections[section.title] ?? false;
          const holdsCurrent = section.groups.some((group) => group.items.includes(fixtureId));
          return (
            <PanelSection
              key={section.title}
              title={section.title}
              meta={!open && holdsCurrent ? FIXTURES[fixtureId].label : undefined}
              open={open}
              onOpenChange={(next) => setOpenSections((current) => ({ ...current, [section.title]: next }))}
            >
              {section.groups.map((group) => (
                <div key={group.title ?? section.title}>
                  {group.title ? <h3 className="px-2 pt-1 text-xs text-slate-500">{group.title}</h3> : null}
                  {group.items.map((id) => (
                    <button
                      key={id}
                      type="button"
                      aria-current={fixtureId === id ? 'true' : undefined}
                      onClick={() => setFixtureId(id)}
                      className={`block w-full rounded-md px-2 py-1 text-left text-sm ${
                        fixtureId === id ? 'bg-slate-900 text-white' : 'text-slate-800 hover:bg-white'
                      }`}
                    >
                      {FIXTURES[id].label}
                    </button>
                  ))}
                </div>
              ))}
            </PanelSection>
          );
        })}
      </nav>
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <header>
          <h1 className="text-lg font-semibold">Visual Story</h1>
        </header>
        <StoryViewer key={fixtureId} project={project} />
      </div>
    </main>
  );
}
