'use client';

import { useState, type ReactNode } from 'react';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { AnimatedDraftView } from './AnimatedDraftView';
import { boardReview } from './board-review';
import type { CreateOutcome } from './create-outcome';
import { BoardControls } from './BoardControls';
import { CompareView } from './CompareView';
import { useLoadedBoard, type LoadedBoard } from './loaded-board';
import type { ReviewActions } from './review-actions';
import { ReviewTopBar } from './ReviewTopBar';
import { RunProgress } from './RunProgress';
import { StoryboardBoard } from './StoryboardBoard';
import { compareCandidates, defaultCompareWith } from './storyboard-compare';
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
  /** The studio's name, steps and save state, first in the top bar. */
  head: ReactNode;
}

type Ready = Extract<VersionView, { status: 'ready' }>;

const ANIMATED_LINE = 'Notes and updates are for storyboards. Make a new animated draft in step 3.';

interface VersionProps {
  view: Ready;
  board: LoadedBoard | null;
  layout: BoardLayout;
  isPlaying: boolean;
  onLayout: (layout: BoardLayout) => void;
  onPlaying: (isPlaying: boolean) => void;
  actions?: ReviewActions;
}

function Version({ view, board, layout, isPlaying, onLayout, onPlaying, actions }: VersionProps) {
  const { version, project } = view;
  if (project !== null && version.mode === 'animated') {
    return (
      <div className="mx-auto max-w-5xl space-y-3">
        <AnimatedDraftView project={project} versionId={version.id} />
        {actions && <p className="text-sm text-slate-600">{ANIMATED_LINE}</p>}
      </div>
    );
  }
  if (board === null) return <p className="text-sm text-slate-600">This version has no pictures.</p>;
  const review = actions ? boardReview(actions, version.id) : undefined;
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <BoardControls layout={layout} onLayout={onLayout} isPlaying={isPlaying} onPlaying={onPlaying} compare={null} />
      </div>
      <StoryboardBoard version={version} project={board.project} answer={board.answer} layout={layout} isPlaying={isPlaying} review={review} />
    </div>
  );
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

/** Step 4: the top bar, the run, then a kept version by its mode; a storyboard can be compared with another one (read-only). */
export function ReviewStep({ storyboardId, versions, currentVersionId, versionId, onView, outcome, onHideOutcome, actions, head }: ReviewStepProps) {
  const view = useStoryboardVersion(storyboardId, versionId);
  const board = useLoadedBoard(view);
  const [layout, setLayout] = useState<BoardLayout>('sheet');
  const [isPlaying, setPlaying] = useState(false);
  const shown = versions.find((one) => one.id === versionId) ?? (view.status === 'ready' ? view.version : null);
  const compare = useCompare(versions, shown);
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
    <>
      <ReviewTopBar
        head={head}
        versions={versions}
        currentVersionId={currentVersionId}
        shown={shown}
        board={board}
        compare={{ isOn: isComparing, canCompare: compare.canCompare, onToggle: toggleCompare }}
        onView={selectVersion}
        actions={actions}
      />
      <RunProgress outcome={outcome} onHideOutcome={onHideOutcome} actions={actions} />
      <div className="relative min-h-0 flex-1 overflow-y-auto">
        {view.status === 'loading' && <p className="text-sm text-slate-600">Loading the version…</p>}
        {view.status === 'failed' && <VersionFailed message={view.message} retry={view.retry} />}
        {board !== null && compare.compareWith !== null && (
          <CompareView storyboardId={storyboardId} versions={versions} currentVersionId={currentVersionId} shown={board} compareWith={compare.compareWith} onCompareWith={compare.choose} />
        )}
        {view.status === 'ready' && !isComparing && (
          <Version view={view} board={board} layout={layout} isPlaying={isPlaying} onLayout={setLayout} onPlaying={setPlaying} actions={actions} />
        )}
      </div>
    </>
  );
}
