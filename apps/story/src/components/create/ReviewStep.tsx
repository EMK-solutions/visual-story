'use client';

import { useState } from 'react';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { AnimatedDraftView } from './AnimatedDraftView';
import { boardReview } from './board-review';
import { CreateProgress } from './CreateProgress';
import { sceneLabel, type CreateOutcome } from './create-outcome';
import { BoardControls } from './BoardControls';
import type { ReviewActions } from './review-actions';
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
  /** What the last create run did, shown above the version until hidden (without `actions`; with them, the run's own state is shown). */
  outcome: CreateOutcome | null;
  onHideOutcome: () => void;
  /** Notes, approvals and the run; absent: step 4 is view only. */
  actions?: ReviewActions;
}

type Ready = Extract<VersionView, { status: 'ready' }>;

const ANIMATED_LINE = 'Notes and updates are for storyboards. Make a new animated draft in step 3.';

interface VersionProps {
  view: Ready;
  layout: BoardLayout;
  isPlaying: boolean;
  actions?: ReviewActions;
}

function Version({ view, layout, isPlaying, actions }: VersionProps) {
  const { version, project, answer } = view;
  if (project === null) return <p className="text-sm text-slate-600">This version has no pictures.</p>;
  if (version.mode === 'animated') {
    return (
      <div className="space-y-3">
        <AnimatedDraftView project={project} versionId={version.id} />
        {actions && <p className="text-sm text-slate-600">{ANIMATED_LINE}</p>}
      </div>
    );
  }
  const review = actions ? boardReview(actions, version.id) : undefined;
  const update = actions ? { actions, onUpdate: () => void actions.run.update(version.id) } : undefined;
  return <StoryboardBoard version={version} project={project} answer={answer} layout={layout} isPlaying={isPlaying} review={review} update={update} />;
}

/** The run as it goes (create or update) with `actions`; else the last outcome only. */
function RunProgress({ outcome, onHideOutcome, actions }: Pick<ReviewStepProps, 'outcome' | 'onHideOutcome' | 'actions'>) {
  if (actions) {
    const sceneTitles = actions.scenes.map((scene, index) => sceneLabel(index + 1, scene.title));
    return <CreateProgress state={actions.run.state} sceneTitles={sceneTitles} estimateSeconds={null} onHide={actions.run.clear} />;
  }
  if (outcome === null) return null;
  return <CreateProgress state={{ kind: 'done', mode: outcome.mode, outcome }} sceneTitles={[]} estimateSeconds={null} onHide={onHideOutcome} />;
}

/** Step 4: a kept version, shown by its mode. The version bar stays mounted while a version loads. */
export function ReviewStep({ storyboardId, versions, currentVersionId, versionId, onView, outcome, onHideOutcome, actions }: ReviewStepProps) {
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
      <RunProgress outcome={outcome} onHideOutcome={onHideOutcome} actions={actions} />
      {shown !== null && (
        <VersionBar versions={versions} currentVersionId={currentVersionId} version={shown} onView={selectVersion} onRestore={actions ? () => actions.restore(shown.id) : undefined}>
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
      {view.status === 'ready' && <Version view={view} layout={layout} isPlaying={isPlaying} actions={actions} />}
    </div>
  );
}
