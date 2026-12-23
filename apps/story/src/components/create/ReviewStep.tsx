'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { AnimatedDraftView } from './AnimatedDraftView';
import type { CreateOutcome } from './create-outcome';
import { CompareView } from './CompareView';
import { useLoadedBoard } from './loaded-board';
import type { ReviewActions } from './review-actions';
import { reviewScenes } from './review-scenes';
import { startPlace, type ReviewPlace } from './review-view';
import { ReviewBoard } from './ReviewBoard';
import { ReviewStepBar, type ReviewStepBarInput } from './ReviewStepBar';
import { RunProgress } from './RunProgress';
import { useBaseVersion } from './use-base-version';
import { useCompare } from './use-compare';
import { useStoryboardVersion, type VersionView } from './use-storyboard-version';

export interface ReviewStepProps extends ReviewStepBarInput {
  storyboardId: string;
  /** What the last create run did, shown above the version until hidden (without `actions`; with them, the run's own state is shown). */
  outcome: CreateOutcome | null;
  onHideOutcome: () => void;
}

type Ready = Extract<VersionView, { status: 'ready' }>;

const ANIMATED_LINE = 'Notes and updates are for storyboards. Make a new animated draft in step 3.';

/** A version without a board: an animated draft in its player, or one without pictures. */
function Version({ view, actions }: { view: Ready; actions?: ReviewActions }) {
  const { version, project } = view;
  if (project === null || version.mode !== 'animated') return <p className="text-sm text-slate-600">This version has no pictures.</p>;
  return (
    <div className="mx-auto max-w-5xl space-y-3">
      <AnimatedDraftView project={project} versionId={version.id} />
      {actions && <p className="text-sm text-slate-600">{ANIMATED_LINE}</p>}
    </div>
  );
}

/** The frame and the tab last shown in each version, so that *Compare* and back, or another version and back, loses neither. */
function usePlaces() {
  const places = useRef<ReadonlyMap<string, ReviewPlace>>(new Map());
  const keep = useCallback((versionId: string, place: ReviewPlace) => {
    places.current = new Map([...places.current, [versionId, place]]);
  }, []);
  return { placeOf: (versionId: string) => places.current.get(versionId), keep };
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
export function ReviewStep(props: ReviewStepProps) {
  const { storyboardId, versions, currentVersionId, versionId, outcome, onHideOutcome, actions, updateTabs, script } = props;
  const view = useStoryboardVersion(storyboardId, versionId);
  const board = useLoadedBoard(view);
  const scriptScenes = script?.scenes;
  const format = script?.format;
  const scenes = useMemo(
    () => (board === null ? null : reviewScenes(scriptScenes === undefined || format === undefined ? null : { scenes: scriptScenes, format }, board)),
    [scriptScenes, format, board],
  );
  const base = useBaseVersion(storyboardId, board);
  const shown = versions.find((one) => one.id === versionId) ?? (view.status === 'ready' ? view.version : null);
  const compare = useCompare(versions, shown);
  const { placeOf, keep } = usePlaces();
  const isComparing = board !== null && compare.compareWith !== null;
  return (
    <>
      <ReviewStepBar {...props} shown={shown} board={board} toCreate={scenes?.toCreate ?? []} compare={compare} />
      <RunProgress outcome={outcome} onHideOutcome={onHideOutcome} actions={actions} />
      {board !== null && !isComparing ? (
        // Mounted anew for another version: it starts at that version's first frame, or where `startPlace` says.
        <ReviewBoard
          key={board.version.id}
          board={board}
          entries={scenes?.entries}
          script={script}
          actions={actions}
          start={startPlace(board.version, board.view, placeOf)}
          onPlace={keep}
          updateTabs={updateTabs}
          base={base}
        />
      ) : (
        <div className="relative min-h-0 flex-1 overflow-y-auto">
          {view.status === 'loading' && <p className="text-sm text-slate-600">Loading the version…</p>}
          {view.status === 'failed' && <VersionFailed message={view.message} retry={view.retry} />}
          {board !== null && compare.compareWith !== null && (
            <CompareView storyboardId={storyboardId} versions={versions} currentVersionId={currentVersionId} shown={board} compareWith={compare.compareWith} onCompareWith={compare.choose} />
          )}
          {view.status === 'ready' && !isComparing && <Version view={view} actions={actions} />}
        </div>
      )}
    </>
  );
}
