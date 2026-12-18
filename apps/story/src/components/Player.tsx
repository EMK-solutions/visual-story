'use client';

import { useMemo, useState } from 'react';
import { USE_CASE_DEMO_IDS, useCaseSpec, type UseCaseDemoId } from '@visual-flow/story-core';
import { frameOrigins, type FrameSourceInput } from '@/lib/frame-origins';
import { PanelSection } from './lab/PanelSection';
import { StoryViewer } from './StoryViewer';
import { DEMO_STORIES, type FixtureId } from './demo-stories';
import { UseCaseRow, type StoryVersion } from './UseCaseRow';
import { USE_CASES } from './use-case-versions';
import { useFrameAreaAnswer } from './use-frame-area-answer';
import { useV2Index, useV2Project } from './use-v2';
import { PLAYER_SECTIONS as SECTIONS } from './player-sections';

export function Player() {
  const [current, setCurrent] = useState<{ id: FixtureId; version: StoryVersion }>({ id: 'beyond-slides', version: 'v1' });
  const fixtureId = current.id;
  const { ids: v2Ids, best } = useV2Index();
  const v2 = useV2Project(current.version === 'v2' ? fixtureId : null);
  const v1 = useMemo(() => (current.version === 'v1' ? DEMO_STORIES[fixtureId].build() : null), [fixtureId, current.version]);
  const project = v1 ?? (v2.status === 'ready' ? v2.project : null);
  const answer = useFrameAreaAnswer(current.version === 'v1' ? fixtureId : null);
  const v3Answer = answer.status === 'ready' ? answer.answer : undefined;
  const frames = useMemo(() => {
    if (project === null) return undefined;
    const source: FrameSourceInput | null =
      current.version === 'v2'
        ? v2.status === 'ready' ? { kind: 'mixed', answer: v2.answer } : null
        : v3Answer !== undefined ? { kind: 'v3', answer: v3Answer }
        : isSpecCase(fixtureId) ? { kind: 'spec', spec: useCaseSpec(fixtureId) } : null;
    return { origins: frameOrigins(project, source) };
  }, [project, current.version, v2, fixtureId, v3Answer]);
  const select = (id: FixtureId, version: StoryVersion = 'v1') => setCurrent({ id, version });
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});

  return (
    <main className="flex min-h-screen gap-4 px-4 py-4">
      <nav aria-label="Demos" data-testid="demo-nav" className="sticky top-4 flex max-h-[calc(100vh-4.75rem)] w-56 shrink-0 flex-col gap-2 self-start overflow-y-auto overscroll-contain">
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
                      <UseCaseRow key={id} id={id} hasV2={v2Ids.has(id)} best={best[id]} current={current} onSelect={select} />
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
          <StoryViewer key={`${fixtureId}-${current.version}`} project={project} frames={frames} layoutAnswer={v3Answer} />
        ) : (
          <p className="text-sm text-slate-500">{v2.status === 'failed' ? 'This v2 could not be loaded.' : 'Loading v2…'}</p>
        )}
      </div>
    </main>
  );
}

/** The use cases whose v1 is a stored storyboard spec. */
const isSpecCase = (id: string): id is UseCaseDemoId => (USE_CASE_DEMO_IDS as readonly string[]).includes(id);
