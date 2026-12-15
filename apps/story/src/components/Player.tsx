'use client';

import { useMemo, useState } from 'react';
import { PanelSection } from './lab/PanelSection';
import { StoryViewer } from './StoryViewer';
import { DEMO_STORIES, type FixtureId } from './demo-stories';
import { UseCaseRow, type StoryVersion } from './UseCaseRow';
import { USE_CASES } from './use-case-versions';
import { useV2Ids, useV2Project } from './use-v2';

const SECTIONS: Array<{ title: string; groups: Array<{ title?: string; items: FixtureId[] }> }> = [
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
  const [current, setCurrent] = useState<{ id: FixtureId; version: StoryVersion }>({ id: 'beyond-slides', version: 'v1' });
  const fixtureId = current.id;
  const v2Ids = useV2Ids();
  const v2 = useV2Project(current.version === 'v2' ? fixtureId : null);
  const v1 = useMemo(() => (current.version === 'v1' ? DEMO_STORIES[fixtureId].build() : null), [fixtureId, current.version]);
  const project = v1 ?? (v2.status === 'ready' ? v2.project : null);
  const select = (id: FixtureId, version: StoryVersion = 'v1') => setCurrent({ id, version });
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});

  return (
    <main className="flex min-h-screen gap-4 px-4 py-4">
      <nav aria-label="Demos" data-testid="demo-nav" className="flex w-56 shrink-0 flex-col gap-2 overflow-y-auto">
        <a href="/lab" className="rounded-md bg-white px-2 py-1.5 text-sm font-medium text-slate-900 hover:bg-slate-100">
          Script lab →
        </a>
        <a href="/lab/gallery" className="rounded-md bg-white px-2 py-1.5 text-sm font-medium text-slate-900 hover:bg-slate-100">
          Pattern gallery →
        </a>
        {SECTIONS.map((section) => {
          const open = openSections[section.title] ?? false;
          const holdsCurrent = section.groups.some((group) => group.items.includes(fixtureId));
          return (
            <PanelSection
              key={section.title}
              title={section.title}
              meta={!open && holdsCurrent ? `${DEMO_STORIES[fixtureId].label}${USE_CASES.includes(fixtureId) ? ` ${current.version}` : ''}` : undefined}
              open={open}
              onOpenChange={(next) => setOpenSections((current) => ({ ...current, [section.title]: next }))}
            >
              {section.groups.map((group) => (
                <div key={group.title ?? section.title}>
                  {group.title ? <h3 className="px-2 pt-1 text-xs text-slate-500">{group.title}</h3> : null}
                  {group.items.map((id) =>
                    USE_CASES.includes(id) ? (
                      <UseCaseRow key={id} id={id} hasV2={v2Ids.has(id)} current={current} onSelect={select} />
                    ) : (
                      <button
                        key={id}
                        type="button"
                        aria-current={fixtureId === id ? 'true' : undefined}
                        onClick={() => select(id)}
                        className={`block w-full rounded-md px-2 py-1 text-left text-sm ${
                          fixtureId === id ? 'bg-slate-900 text-white' : 'text-slate-800 hover:bg-white'
                        }`}
                      >
                        {DEMO_STORIES[id].label}
                      </button>
                    ),
                  )}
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
        {project ? (
          <StoryViewer key={`${fixtureId}-${current.version}`} project={project} />
        ) : (
          <p className="text-sm text-slate-500">{v2.status === 'failed' ? 'This v2 could not be loaded.' : 'Loading v2…'}</p>
        )}
      </div>
    </main>
  );
}
