'use client';

import { useState } from 'react';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { AnimatedDraftView } from './AnimatedDraftView';
import { CreateProgress } from './CreateProgress';
import type { CreateOutcome } from './create-outcome';
import { BoardControls } from './BoardControls';
import { StoryboardBoard } from './StoryboardBoard';
import { VersionBar } from './VersionBar';
import type { BoardLayout } from './ViewToggle';
import { useStoryboardVersion, type VersionView } from './use-storyboard-version';

export interface ReviewStepProps {
  storyboardId: string;
  versions: readonly StoryboardVersion[];
  currentVersionId: string | null;
  /** The version shown. */
  versionId: string;
  onView: (versionId: string) => void;
  /** What the last create run did, shown above the version until hidden. */
  outcome: CreateOutcome | null;
  onHideOutcome: () => void;
}

type Ready = Extract<VersionView, { status: 'ready' }>;

function Version({ view, layout, isPlaying }: { view: Ready; layout: BoardLayout; isPlaying: boolean }) {
  const { version, project, answer } = view;
  if (project === null) return <p className="text-sm text-slate-600">This version has no pictures.</p>;
  if (version.mode === 'animated') return <AnimatedDraftView project={project} versionId={version.id} />;
  return <StoryboardBoard versionId={version.id} project={project} answer={answer} layout={layout} isPlaying={isPlaying} />;
}

/** Step 4: a kept version, shown by its mode. The version bar stays mounted while a version loads. */
export function ReviewStep({ storyboardId, versions, currentVersionId, versionId, onView, outcome, onHideOutcome }: ReviewStepProps) {
  const view = useStoryboardVersion(storyboardId, versionId);
  const [layout, setLayout] = useState<BoardLayout>('sheet');
  const [isPlaying, setPlaying] = useState(false);
  const shown = versions.find((one) => one.id === versionId) ?? (view.status === 'ready' ? view.version : null);
  const hasBoard = view.status === 'ready' && view.project !== null && view.version.mode !== 'animated';
  const selectVersion = (id: string) => {
    setPlaying(false);
    onView(id);
  };
  return (
    <div className="space-y-4">
      {outcome !== null && <CreateProgress state={{ kind: 'done', mode: outcome.mode, outcome }} sceneTitles={[]} estimateSeconds={null} onHide={onHideOutcome} />}
      {shown !== null && (
        <VersionBar versions={versions} currentVersionId={currentVersionId} version={shown} onView={selectVersion}>
          {hasBoard && <BoardControls layout={layout} onLayout={setLayout} isPlaying={isPlaying} onPlaying={setPlaying} />}
        </VersionBar>
      )}
      {view.status === 'loading' && <p className="text-sm text-slate-600">Loading the version…</p>}
      {view.status === 'failed' && (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-amber-800">
            {view.message}
          </p>
          <button type="button" onClick={view.retry} className="rounded-md border border-slate-300 px-3 py-1 text-sm text-slate-800 hover:bg-slate-50">
            Try again
          </button>
        </div>
      )}
      {view.status === 'ready' && <Version view={view} layout={layout} isPlaying={isPlaying} />}
    </div>
  );
}
