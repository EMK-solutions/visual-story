'use client';

import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import type { StoryboardSettings, StoryboardVersion } from '@/lib/storyboard-doc';
import { AnimatedDraftView } from './AnimatedDraftView';
import { ApplyNewLook } from './ApplyNewLook';
import type { CreateOutcome } from './create-outcome';
import { CompareView } from './CompareView';
import { useLoadedBoard, type LoadedBoard } from './loaded-board';
import { newLookOffer } from './new-look';
import type { ReviewActions } from './review-actions';
import { reviewScenes, type ReviewScript } from './review-scenes';
import { startPlace, type ReviewPlace } from './review-view';
import { ReviewBoard } from './ReviewBoard';
import { ReviewTopBar } from './ReviewTopBar';
import { RunProgress } from './RunProgress';
import { compareCandidates, defaultCompareWith } from './storyboard-compare';
import { useBaseVersion } from './use-base-version';
import type { NewLook } from './use-new-look';
import { isRunning } from './use-create-run';
import { useStoryboardVersion, type VersionView } from './use-storyboard-version';
import type { UpdateTabs } from './use-update-tabs';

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
  /** Which versions have the *Update* tab open; absent: none, and no way to open one. */
  updateTabs?: UpdateTabs;
  /** The script as it is now; absent: the version stands alone. */
  script?: ReviewScript;
  /** *Apply new look* in the version menu, with the settings now; shown with `actions` only. */
  look?: { settings: StoryboardSettings; newLook: NewLook };
  /** The studio's name, steps and save state, first in the top bar. */
  head: ReactNode;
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
export function ReviewStep({ storyboardId, versions, currentVersionId, versionId, onView, outcome, onHideOutcome, actions, updateTabs, script, look, head }: ReviewStepProps) {
  const view = useStoryboardVersion(storyboardId, versionId);
  const board = useLoadedBoard(view);
  const scriptScenes = script?.scenes ?? null;
  const scenes = useMemo(() => (board === null ? null : reviewScenes(scriptScenes, board)), [scriptScenes, board]);
  const settings = look?.settings ?? null;
  const offer = useMemo(() => (settings === null || board === null ? null : newLookOffer(settings, board)), [settings, board]);
  const toCreate = scenes?.toCreate ?? [];
  const base = useBaseVersion(storyboardId, board);
  const shown = versions.find((one) => one.id === versionId) ?? (view.status === 'ready' ? view.version : null);
  const compare = useCompare(versions, shown);
  const { placeOf, keep } = usePlaces();
  const selectVersion = (id: string) => {
    compare.choose(null);
    onView(id);
  };
  const isComparing = board !== null && compare.compareWith !== null;
  const showUpdate =
    updateTabs &&
    ((id: string) => {
      compare.choose(null);
      updateTabs.open(id);
    });
  return (
    <>
      <ReviewTopBar
        head={head}
        versions={versions}
        currentVersionId={currentVersionId}
        shown={shown}
        board={board}
        compare={{ isOn: isComparing, canCompare: compare.canCompare, onToggle: compare.toggle }}
        onView={selectVersion}
        actions={actions}
        newLook={look && actions && <ApplyNewLook offer={offer} newLook={look.newLook} shownId={versionId} isOff={isRunning(actions.run)} />}
        toCreate={script && toCreate.length > 0 ? { count: toCreate.length, onCreate: () => script.onCreate(toCreate) } : undefined}
        onShowUpdate={showUpdate}
      />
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
