'use client';

import { useState } from 'react';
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
  verbsDemoStory,
  cameraMovesStory,
  zoomViewStory,
  type Project,
} from '@visual-flow/story-core';
import { PanelSection } from './lab/PanelSection';
import { StoryViewer } from './StoryViewer';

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
  | 'camera-moves';

const FIXTURES: Record<FixtureId, { label: string; project: Project }> = {
  'beyond-slides': { label: 'Beyond slides', project: beyondSlidesStory() },
  'quarterly-review': { label: 'Quarterly review (script)', project: quarterlyReviewStory() },
  'verbs-demo': { label: 'Motion verbs', project: verbsDemoStory() },
  'camera-moves': { label: 'Camera moves', project: cameraMovesStory() },
  'pan-strip': { label: 'Pan the strip', project: panStripStory() },
  'zoom-view': { label: 'Zoom the view', project: zoomViewStory() },
  'follow-route': { label: 'Follow the route', project: followRouteStory() },
  'draw-link': { label: 'Draw the link', project: drawLinkStory() },
  'flow-link': { label: 'Flow', project: flowLinkStory() },
  branch: { label: 'Branch', project: branchStory() },
  lanes: { label: 'Lanes', project: lanesStory() },
  'four-cards': { label: 'Four cards', project: fourCardsStory() },
  'slide-on': { label: 'Slide on', project: slideOnStory() },
  'shrink-rail': { label: 'Topics', project: shrinkRailStory() },
  'shrink-rail-next': { label: 'Topic details', project: shrinkRailNextStory() },
  'shrink-rail-swap': { label: 'Topics (swap)', project: shrinkRailSwapStory() },
  'shrink-rail-swap-next': { label: 'Topic details (swap)', project: shrinkRailSwapNextStory() },
  chapters: { label: 'Chapters', project: chaptersStory() },
  'chapters-rail': { label: 'Launch review', project: chaptersRailStory() },
  points: { label: 'Points', project: pointsStory() },
  gather: { label: 'Gather', project: gatherStory() },
  'two-scenes': { label: 'Two scenes', project: twoSceneStory() },
  'row-growth': { label: 'Row growth', project: rowGrowthStory() },
  'column-zoom': { label: 'Column zoom', project: columnZoomStory() },
};

const SECTIONS: Array<{ title: string; groups: Array<{ title?: string; items: FixtureId[] }> }> = [
  {
    title: 'Storylines',
    groups: [{ items: ['beyond-slides', 'quarterly-review', 'verbs-demo', 'camera-moves'] }],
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
        <StoryViewer key={fixtureId} project={FIXTURES[fixtureId].project} />
      </div>
    </main>
  );
}
