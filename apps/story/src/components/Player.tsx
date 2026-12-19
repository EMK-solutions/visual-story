'use client';

import { useMemo, useState } from 'react';
import { USE_CASE_DEMO_IDS, useCaseSpec, type UseCaseDemoId } from '@visual-flow/story-core';
import { frameOrigins, type FrameSourceInput } from '@/lib/frame-origins';
import { StoryNav } from './StoryNav';
import { StoryViewer } from './StoryViewer';
import { DEMO_STORIES, type FixtureId } from './demo-stories';
import { isFrameAreaId } from './frame-area-demos';
import type { StoryVersion } from './story-sections';
import { useFrameAreaAnswer } from './use-frame-area-answer';
import { useV2Index, useV2Project } from './use-v2';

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

  return (
    <main className="flex min-h-screen gap-4 px-4 py-4">
      <StoryNav current={current} v2Ids={v2Ids} best={best} onSelect={select} />
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <header>
          <h1 className="text-lg font-semibold">Visual Story</h1>
        </header>
        {project ? (
          <StoryViewer
            key={`${fixtureId}-${current.version}`}
            project={project}
            frames={frames}
            layoutAnswer={v3Answer}
            editKey={current.version === 'v1' && isFrameAreaId(fixtureId) ? `frame-areas/${fixtureId}` : undefined}
          />
        ) : (
          <p className="text-sm text-slate-500">{v2.status === 'failed' ? 'This v2 could not be loaded.' : 'Loading v2…'}</p>
        )}
      </div>
    </main>
  );
}

/** The use cases whose v1 is a stored storyboard spec. */
const isSpecCase = (id: string): id is UseCaseDemoId => (USE_CASE_DEMO_IDS as readonly string[]).includes(id);
