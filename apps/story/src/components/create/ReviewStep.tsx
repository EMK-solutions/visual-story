'use client';

import { useState } from 'react';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { AnimatedDraftView } from './AnimatedDraftView';
import { boardReview } from './board-review';
import { CreateProgress } from './CreateProgress';
import { sceneLabel, type CreateOutcome } from './create-outcome';
import { BoardControls } from './BoardControls';
import { CompareView } from './CompareView';
import type { ReviewActions } from './review-actions';
import { StoryboardBoard } from './StoryboardBoard';
import { compareCandidates, defaultCompareWith } from './storyboard-compare';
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
    return <CreateProgress state={actions.run.state} sceneTitles={sceneTitles} estimateSeconds={null} onHide={actions.run.clear} notes={actions.notes} />;
  }
  if (outcome === null) return null;
  return <CreateProgress state={{ kind: 'done', mode: outcome.mode, outcome }} sceneTitles={[]} estimateSeconds={null} onHide={onHideOutcome} />;
}

/** *Compare* of the shown version: the other version's id while on, null while off; off again once another version is shown. */
function useCompare(versions: readonly StoryboardVersion[], shown: StoryboardVersion | null) {
  const [state, setState] = useState<{ versionId: string; compareWith: string } | null>(null);
  const compareWith = state !== null && shown !== null && state.versionId === shown.id ? state.compareWith : null;
  const choose = (id: string | null) => setState(shown !== null && id !== null ? { versionId: shown.id, compareWith: id } : null);
  return {
    compareWith,
    choose,
    canCompare: shown !== null && compareCandidates(versions, shown.id).length > 0,
    toggle: () => choose(compareWith === null && shown !== null ? defaultCompareWith(versions, shown) : null),
  };
}

/** The progress of the run, then the version bar (it stays mounted while a version loads). */
function ReviewHead({ versions, currentVersionId, shown, onView, outcome, onHideOutcome, actions, children }: Pick<ReviewStepProps, 'versions' | 'currentVersionId' | 'onView' | 'outcome' | 'onHideOutcome' | 'actions'> & { shown: StoryboardVersion | null; children: React.ReactNode }) {
  return (
    <>
      <RunProgress outcome={outcome} onHideOutcome={onHideOutcome} actions={actions} />
      {shown !== null && (
        <VersionBar versions={versions} currentVersionId={currentVersionId} version={shown} onView={onView} onRestore={actions ? () => actions.restore(shown.id) : undefined}>
          {children}
        </VersionBar>
      )}
    </>
  );
}

function VersionFailed({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="space-y-2">
      <p role="alert" className="text-sm text-amber-800">
        {message}
      </p>
      <button type="button" onClick={retry} className="rounded-md border border-slate-300 px-3 py-1 text-sm text-slate-800 hover:bg-slate-50">
        Try again
      </button>
    </div>
  );
}

/** Step 4: a kept version, shown by its mode; a storyboard can be compared with another one (read-only). */
export function ReviewStep({ storyboardId, versions, currentVersionId, versionId, onView, outcome, onHideOutcome, actions }: ReviewStepProps) {
  const view = useStoryboardVersion(storyboardId, versionId);
  const [layout, setLayout] = useState<BoardLayout>('sheet');
  const [isPlaying, setPlaying] = useState(false);
  const shown = versions.find((one) => one.id === versionId) ?? (view.status === 'ready' ? view.version : null);
  const compare = useCompare(versions, shown);
  const board = view.status === 'ready' && view.project !== null && view.version.mode !== 'animated' ? { version: view.version, project: view.project, answer: view.answer } : null;
  const selectVersion = (id: string) => {
    setPlaying(false);
    compare.choose(null);
    onView(id);
  };
  const toggleCompare = () => {
    setPlaying(false);
    compare.toggle();
  };
  const isComparing = board !== null && compare.compareWith !== null;
  return (
    <div className="space-y-4">
      <ReviewHead versions={versions} currentVersionId={currentVersionId} shown={shown} onView={selectVersion} outcome={outcome} onHideOutcome={onHideOutcome} actions={actions}>
        {board !== null && (
          <BoardControls layout={layout} onLayout={setLayout} isPlaying={isPlaying} onPlaying={setPlaying} compare={{ isOn: isComparing, canCompare: compare.canCompare, onToggle: toggleCompare }} />
        )}
      </ReviewHead>
      {view.status === 'loading' && <p className="text-sm text-slate-600">Loading the version…</p>}
      {view.status === 'failed' && <VersionFailed message={view.message} retry={view.retry} />}
      {isComparing && compare.compareWith !== null && (
        <CompareView storyboardId={storyboardId} versions={versions} currentVersionId={currentVersionId} shown={board} compareWith={compare.compareWith} onCompareWith={compare.choose} />
      )}
      {view.status === 'ready' && !isComparing && <Version view={view} layout={layout} isPlaying={isPlaying} actions={actions} />}
    </div>
  );
}
